const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');
const https = require('https');

// Initialize Firebase Admin
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });

const serviceAccount = {
    type: "service_account",
    project_id: process.env.PROJECT_ID,
    private_key_id: process.env.PRIVATE_KEY_ID,
    private_key: process.env.PRIVATE_KEY ? process.env.PRIVATE_KEY.replace(/\\n/g, '\n') : undefined,
    client_email: process.env.CLIENT_EMAIL,
    client_id: process.env.CLIENT_ID,
    auth_uri: "https://accounts.google.com/o/oauth2/auth",
    token_uri: "https://oauth2.googleapis.com/token",
    auth_provider_x509_cert_url: "https://www.googleapis.com/oauth2/v1/certs"
};

if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

// Download official NZ postcode data from Stats NZ
async function downloadOfficialNZPostcodes(customUrl) {
    const apiUrl = customUrl || process.env.POSTCODE_WFS_URL || 'https://datafinder.stats.govt.nz/services?request=GetFeature&service=WFS&version=1.0.0&typeName=layer-92210&outputFormat=json&maxFeatures=10000';
    console.log('Downloading official NZ postcode data...');
    console.log('Source URL:', apiUrl);
    console.log('Tip: Provide a new URL with --url <endpoint> or env POSTCODE_WFS_URL if this endpoint is deprecated (Stats NZ Datafinder was retired; newer ArcGIS services may apply).');

    return new Promise((resolve, reject) => {
        https.get(apiUrl, (response) => {
            if (response.statusCode !== 200) {
                const hint = (response.statusCode === 404)
                    ? ' (The legacy Datafinder endpoint may be deprecated. Obtain an updated WFS/ArcGIS REST or supply a curated CSV.)'
                    : '';
                reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}${hint}`));
                return;
            }

            let data = '';
            response.on('data', chunk => data += chunk);
            response.on('end', () => {
                try {
                    console.log('Processing downloaded data...');
                    const jsonData = JSON.parse(data);
                    const postcodes = processStatsNZData(jsonData);
                    console.log(`Processed ${postcodes.length} postcodes from Stats NZ`);
                    resolve(postcodes);
                } catch (error) {
                    console.error('Error parsing data:', error);
                    reject(error);
                }
            });
        }).on('error', (error) => {
            console.error('Download error:', error);
            reject(error);
        });
    });
}

// Process Stats NZ data format
function processStatsNZData(data) {
    if (!data.features || !Array.isArray(data.features)) {
        throw new Error('Invalid data format from Stats NZ');
    }

    const postcodeMap = new Map();

    data.features.forEach(feature => {
        const props = feature.properties;
        if (!props) return;

        const postcode = props.postcode || props.postal_code || props.POSTCODE;
        const suburb = props.suburb_locality || props.suburb || props.SUBURB || props.locality;
        const city = props.territorial_authority || props.city || props.CITY || props.ta_name;

        if (postcode && suburb && city) {
            const key = `${postcode}-${suburb}-${city}`;
            if (!postcodeMap.has(key)) {
                postcodeMap.set(key, {
                    postcode: String(postcode).trim(),
                    suburb: String(suburb).trim(),
                    city: String(city).trim()
                });
            }
        }
    });

    return Array.from(postcodeMap.values());
}

// Manual fallback dataset removed due to inaccuracy. Only authoritative sources
// (official endpoint or supplied CSV) are allowed now.

async function batchImportPostcodes(postcodes) {
    console.log(`Starting import of ${postcodes.length} postcodes (dedupe + deterministic IDs)...`);

    // Build deterministic ids: <postcode>-<suburb-slug>-<city-slug>
    const slug = (s) => s.toString().trim().toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9\s-]/g,'')
        .replace(/\s+/g,'-')
        .replace(/-+/g,'-')
        .slice(0,60);

    let batch = db.batch();
    let ops = 0;
    let imported = 0;
    const seen = new Set();

    for (const raw of postcodes) {
        if (!raw || !raw.postcode || !raw.suburb || !raw.city) continue;
        const pc = String(raw.postcode).trim();
        if (!/^\d{4}$/.test(pc)) continue; // enforce 4-digit
        const sub = String(raw.suburb).trim();
        const city = String(raw.city).trim();
        const id = `${pc}-${slug(sub)}-${slug(city)}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const docRef = db.collection('postcodes').doc(id);
        batch.set(docRef, {
            postcode: pc,
            suburb: sub,
            city: city,
            searchTerms: [pc.toLowerCase(), sub.toLowerCase(), city.toLowerCase()],
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        ops++; imported++;
        if (ops === 500) {
            await batch.commit();
            console.log(`Committed batch – imported so far: ${imported}`);
            batch = db.batch(); ops = 0;
        }
    }
    if (ops) {
        await batch.commit();
    }
    console.log(`✅ Successfully imported/merged ${imported} unique postcode documents.`);
}

// Create sample data if no CSV provided
async function createSampleData() {
    const samplePostcodes = [
        { postcode: '0110', suburb: 'Devonport', city: 'Auckland' },
        { postcode: '0112', suburb: 'Devonport', city: 'Auckland' },
        { postcode: '1010', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1011', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1021', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '6011', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '6012', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '8011', suburb: 'Christchurch Central', city: 'Christchurch' },
        { postcode: '8013', suburb: 'Christchurch Central', city: 'Christchurch' },
        { postcode: '9010', suburb: 'Dunedin Central', city: 'Dunedin' }
    ];

    await batchImportPostcodes(samplePostcodes.map(p => ({
        ...p,
        searchTerms: [
            p.postcode.toLowerCase(),
            p.suburb.toLowerCase(),
            p.city.toLowerCase()
        ],
        createdAt: admin.firestore.FieldValue.serverTimestamp()
    })));
}

// Import from CSV file (optional, only if csv-parser is installed)
async function importFromCSV(csvFilePath) {
    try {
        const csv = require('csv-parser');
        
        if (!fs.existsSync(csvFilePath)) {
            console.error(`CSV file not found: ${csvFilePath}`);
            return false;
        }

        const postcodes = [];
        
        return new Promise((resolve, reject) => {
            fs.createReadStream(csvFilePath)
                .pipe(csv())
                .on('data', (row) => {
                    if (row.postcode && row.suburb && row.city) {
                        const postcodeData = {
                            postcode: row.postcode.toString().trim(),
                            suburb: row.suburb.toString().trim(),
                            city: row.city.toString().trim(),
                            searchTerms: [
                                row.postcode.toString().toLowerCase().trim(),
                                row.suburb.toString().toLowerCase().trim(),
                                row.city.toString().toLowerCase().trim()
                            ],
                            createdAt: admin.firestore.FieldValue.serverTimestamp()
                        };
                        postcodes.push(postcodeData);
                    }
                })
                .on('end', async () => {
                    try {
                        await batchImportPostcodes(postcodes);
                        resolve(true);
                    } catch (error) {
                        reject(error);
                    }
                })
                .on('error', reject);
        });
    } catch (error) {
        console.warn('csv-parser not available, skipping CSV import');
        return false;
    }
}

// Import comprehensive NZ postcode data
async function importComprehensiveData(opts = {}) {
    console.log('Importing NZ postcode dataset (preferring official Stats NZ)...');
    try {
        const officialData = await downloadOfficialNZPostcodes(opts.customUrl);
        console.log(`Downloaded ${officialData.length} official features`);
        const processedData = officialData.map(p => ({ ...p }));
        await batchImportPostcodes(processedData);
        return { source: 'official', count: processedData.length };
    } catch (error) {
        console.warn('Official data download failed:', error.message);
        throw error; // Caller decides fallback
    }
}

// Main execution
async function main() {
    const csvPath = process.argv[2];
    
    try {
        // Clear existing postcodes
        console.log('Clearing existing postcodes...');
        const snapshot = await db.collection('postcodes').get();
        if (!snapshot.empty) {
            const deletePromises = snapshot.docs.map(doc => doc.ref.delete());
            await Promise.all(deletePromises);
            console.log(`Deleted ${snapshot.docs.length} existing postcodes`);
        }

    const forceOfficial = process.argv.includes('--official');
        const urlArgIndex = process.argv.findIndex(a => a === '--url');
        let customUrl = null;
        if (urlArgIndex !== -1 && process.argv[urlArgIndex + 1]) {
            customUrl = process.argv[urlArgIndex + 1];
        }

        if (csvPath && fs.existsSync(csvPath)) {
            console.log(`Importing from CSV: ${csvPath}`);
            const success = await importFromCSV(csvPath);
            if (!success) {
                if (forceOfficial) {
                    console.log('CSV failed; attempting official download...');
                    await importComprehensiveData();
                } else {
                    throw new Error('CSV import failed and no fallback mode selected (use --official)');
                }
            }
        } else if (forceOfficial || !csvPath) {
            console.log('Attempting official Stats NZ postcode import...');
            try {
                await importComprehensiveData({ customUrl });
            } catch (e) {
                console.error('\nOfficial import failed. Suggested next steps:\n' +
                    ' 1. Obtain an authoritative CSV (columns: postcode,suburb,city) and run: node scripts/importPostcodes.js path/to/file.csv\n' +
                    ' 2. OR retry with a new WFS/REST URL: node scripts/importPostcodes.js --official --url <new-endpoint>');
                throw e;
            }
        }
    } catch (error) {
        console.error('Import failed:', error);
        process.exit(1);
    } finally {
        process.exit(0);
    }
}

if (require.main === module) {
    main();
}

module.exports = { importFromCSV, createSampleData, importComprehensiveData };
