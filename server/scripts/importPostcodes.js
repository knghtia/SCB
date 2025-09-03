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
async function downloadOfficialNZPostcodes() {
    console.log('Downloading official NZ postcode data...');
    
    // Using Stats NZ address data API
    const apiUrl = 'https://datafinder.stats.govt.nz/services?request=GetFeature&service=WFS&version=1.0.0&typeName=layer-92210&outputFormat=json&maxFeatures=10000';
    
    return new Promise((resolve, reject) => {
        https.get(apiUrl, (response) => {
            if (response.statusCode !== 200) {
                reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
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

// Fallback to comprehensive manual dataset if API fails
function getComprehensiveNZPostcodes() {
    console.log('Using comprehensive manual NZ postcode dataset...');
    
    return [
        // Auckland Region (0xxx, 1xxx, 2xxx)
        { postcode: '0110', suburb: 'Devonport', city: 'Auckland' },
        { postcode: '0112', suburb: 'Devonport', city: 'Auckland' },
        { postcode: '0113', suburb: 'Ngataringa Bay', city: 'Auckland' },
        { postcode: '0114', suburb: 'Narrow Neck', city: 'Auckland' },
        { postcode: '0115', suburb: 'Bayswater', city: 'Auckland' },
        { postcode: '0116', suburb: 'Belmont', city: 'Auckland' },
        { postcode: '0117', suburb: 'Hauraki', city: 'Auckland' },
        { postcode: '0118', suburb: 'Takapuna', city: 'Auckland' },
        { postcode: '0119', suburb: 'Milford', city: 'Auckland' },
        { postcode: '0121', suburb: 'Castor Bay', city: 'Auckland' },
        { postcode: '0122', suburb: 'Campbells Bay', city: 'Auckland' },
        { postcode: '0123', suburb: 'Mairangi Bay', city: 'Auckland' },
        { postcode: '0124', suburb: 'Rothesay Bay', city: 'Auckland' },
        { postcode: '0125', suburb: 'Murrays Bay', city: 'Auckland' },
        { postcode: '0126', suburb: 'Mairangi Bay', city: 'Auckland' },
        { postcode: '0127', suburb: 'Browns Bay', city: 'Auckland' },
        { postcode: '0128', suburb: 'Long Bay', city: 'Auckland' },
        { postcode: '0129', suburb: 'Torbay', city: 'Auckland' },
        { postcode: '0130', suburb: 'Waiake', city: 'Auckland' },
        { postcode: '0131', suburb: 'Deep Creek', city: 'Auckland' },
        { postcode: '0132', suburb: 'Torbay', city: 'Auckland' },
        { postcode: '0604', suburb: 'Henderson', city: 'Auckland' },
        { postcode: '0610', suburb: 'New Lynn', city: 'Auckland' },
        { postcode: '0612', suburb: 'Avondale', city: 'Auckland' },
        { postcode: '0614', suburb: 'Blockhouse Bay', city: 'Auckland' },
        { postcode: '0622', suburb: 'Albany', city: 'Auckland' },
        { postcode: '0626', suburb: 'Glenfield', city: 'Auckland' },
        { postcode: '0632', suburb: 'Birkenhead', city: 'Auckland' },
        { postcode: '0651', suburb: 'Titirangi', city: 'Auckland' },
        
        // Auckland Central
        { postcode: '1010', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1011', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1020', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1021', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1023', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1030', suburb: 'Auckland Central', city: 'Auckland' },
        { postcode: '1041', suburb: 'Ponsonby', city: 'Auckland' },
        { postcode: '1050', suburb: 'Parnell', city: 'Auckland' },
        { postcode: '1051', suburb: 'Epsom', city: 'Auckland' },
        { postcode: '1052', suburb: 'Epsom', city: 'Auckland' },
        { postcode: '1061', suburb: 'Grafton', city: 'Auckland' },
        { postcode: '1062', suburb: 'Grafton', city: 'Auckland' },
        { postcode: '1071', suburb: 'Mount Eden', city: 'Auckland' },
        { postcode: '1072', suburb: 'Newmarket', city: 'Auckland' },
        
        // South Auckland
        { postcode: '1640', suburb: 'Papatoetoe', city: 'Auckland' },
        { postcode: '1741', suburb: 'Mangere', city: 'Auckland' },
        { postcode: '1743', suburb: 'Mangere East', city: 'Auckland' },
        { postcode: '2016', suburb: 'Otara', city: 'Auckland' },
        { postcode: '2025', suburb: 'Manurewa', city: 'Auckland' },
        { postcode: '2103', suburb: 'Papakura', city: 'Auckland' },
        
        // Wellington Region
        { postcode: '5010', suburb: 'Porirua', city: 'Porirua' },
        { postcode: '5012', suburb: 'Whitby', city: 'Porirua' },
        { postcode: '5022', suburb: 'Paremata', city: 'Porirua' },
        { postcode: '6011', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '6012', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '6013', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '6014', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '6015', suburb: 'Wellington Central', city: 'Wellington' },
        { postcode: '6021', suburb: 'Mount Victoria', city: 'Wellington' },
        { postcode: '6022', suburb: 'Mount Cook', city: 'Wellington' },
        { postcode: '6023', suburb: 'Newtown', city: 'Wellington' },
        { postcode: '6024', suburb: 'Berhampore', city: 'Wellington' },
        { postcode: '6025', suburb: 'Island Bay', city: 'Wellington' },
        { postcode: '6026', suburb: 'Houghton Bay', city: 'Wellington' },
        { postcode: '6035', suburb: 'Kelburn', city: 'Wellington' },
        { postcode: '6037', suburb: 'Karori', city: 'Wellington' },
        { postcode: '6041', suburb: 'Lower Hutt', city: 'Lower Hutt' },
        { postcode: '6042', suburb: 'Petone', city: 'Lower Hutt' },
        { postcode: '6043', suburb: 'Eastbourne', city: 'Lower Hutt' },
        { postcode: '5018', suburb: 'Upper Hutt', city: 'Upper Hutt' },
        
        // Canterbury Region (Christchurch)
        { postcode: '8011', suburb: 'Christchurch Central', city: 'Christchurch' },
        { postcode: '8013', suburb: 'Christchurch Central', city: 'Christchurch' },
        { postcode: '8014', suburb: 'Christchurch Central', city: 'Christchurch' },
        { postcode: '8015', suburb: 'Christchurch Central', city: 'Christchurch' },
        { postcode: '8023', suburb: 'Riccarton', city: 'Christchurch' },
        { postcode: '8024', suburb: 'Upper Riccarton', city: 'Christchurch' },
        { postcode: '8025', suburb: 'Ilam', city: 'Christchurch' },
        { postcode: '8041', suburb: 'Fendalton', city: 'Christchurch' },
        { postcode: '8042', suburb: 'Bryndwr', city: 'Christchurch' },
        { postcode: '8051', suburb: 'Papanui', city: 'Christchurch' },
        { postcode: '8052', suburb: 'Merivale', city: 'Christchurch' },
        { postcode: '8061', suburb: 'Cashmere', city: 'Christchurch' },
        { postcode: '8062', suburb: 'Huntsbury', city: 'Christchurch' },
        { postcode: '8081', suburb: 'Sydenham', city: 'Christchurch' },
        { postcode: '8082', suburb: 'Addington', city: 'Christchurch' },
        { postcode: '8083', suburb: 'Spreydon', city: 'Christchurch' },
        { postcode: '8091', suburb: 'New Brighton', city: 'Christchurch' },
        { postcode: '8092', suburb: 'Bexley', city: 'Christchurch' },
        { postcode: '8093', suburb: 'Aranui', city: 'Christchurch' },
        
        // Otago Region (Dunedin)
        { postcode: '9010', suburb: 'Dunedin Central', city: 'Dunedin' },
        { postcode: '9011', suburb: 'Dunedin Central', city: 'Dunedin' },
        { postcode: '9012', suburb: 'South Dunedin', city: 'Dunedin' },
        { postcode: '9013', suburb: 'Caversham', city: 'Dunedin' },
        { postcode: '9014', suburb: 'Forbury', city: 'Dunedin' },
        { postcode: '9016', suburb: 'Musselburgh', city: 'Dunedin' },
        { postcode: '9017', suburb: 'St Kilda', city: 'Dunedin' },
        { postcode: '9018', suburb: 'St Clair', city: 'Dunedin' },
        { postcode: '9022', suburb: 'Roslyn', city: 'Dunedin' },
        { postcode: '9023', suburb: 'Maori Hill', city: 'Dunedin' },
        { postcode: '9024', suburb: 'Mornington', city: 'Dunedin' },
        
        // Waikato Region (Hamilton)
        { postcode: '3204', suburb: 'Hamilton Central', city: 'Hamilton' },
        { postcode: '3206', suburb: 'Hamilton East', city: 'Hamilton' },
        { postcode: '3210', suburb: 'Hamilton North', city: 'Hamilton' },
        { postcode: '3214', suburb: 'Hillcrest', city: 'Hamilton' },
        { postcode: '3216', suburb: 'Dinsdale', city: 'Hamilton' },
        { postcode: '3218', suburb: 'Te Rapa', city: 'Hamilton' },
        { postcode: '3220', suburb: 'Chartwell', city: 'Hamilton' },
        
        // Bay of Plenty (Tauranga)
        { postcode: '3110', suburb: 'Tauranga Central', city: 'Tauranga' },
        { postcode: '3112', suburb: 'Mount Maunganui', city: 'Tauranga' },
        { postcode: '3116', suburb: 'Papamoa', city: 'Tauranga' },
        { postcode: '3118', suburb: 'Bethlehem', city: 'Tauranga' },
        { postcode: '3119', suburb: 'Welcome Bay', city: 'Tauranga' },
        { postcode: '3121', suburb: 'Otumoetai', city: 'Tauranga' },
        
        // Rotorua
        { postcode: '3010', suburb: 'Rotorua Central', city: 'Rotorua' },
        { postcode: '3015', suburb: 'Rotorua Lakes', city: 'Rotorua' },
        
        // Manawatu (Palmerston North)
        { postcode: '4410', suburb: 'Palmerston North Central', city: 'Palmerston North' },
        { postcode: '4412', suburb: 'Roslyn', city: 'Palmerston North' },
        { postcode: '4414', suburb: 'Takaro', city: 'Palmerston North' },
        { postcode: '4472', suburb: 'Massey', city: 'Palmerston North' },
        
        // Hawke's Bay (Napier/Hastings)
        { postcode: '4110', suburb: 'Napier Central', city: 'Napier' },
        { postcode: '4112', suburb: 'Napier South', city: 'Napier' },
        { postcode: '4114', suburb: 'Maraenui', city: 'Napier' },
        { postcode: '4120', suburb: 'Hastings Central', city: 'Hastings' },
        { postcode: '4122', suburb: 'Flaxmere', city: 'Hastings' },
        { postcode: '4124', suburb: 'Camberley', city: 'Hastings' },
        
        // Taranaki (New Plymouth)
        { postcode: '4310', suburb: 'New Plymouth Central', city: 'New Plymouth' },
        { postcode: '4312', suburb: 'Fitzroy', city: 'New Plymouth' },
        { postcode: '4314', suburb: 'Strandon', city: 'New Plymouth' },
        { postcode: '4316', suburb: 'Vogeltown', city: 'New Plymouth' },
        
        // Nelson/Marlborough
        { postcode: '7010', suburb: 'Nelson Central', city: 'Nelson' },
        { postcode: '7011', suburb: 'Nelson South', city: 'Nelson' },
        { postcode: '7012', suburb: 'Stoke', city: 'Nelson' },
        { postcode: '7201', suburb: 'Blenheim', city: 'Blenheim' },
        
        // West Coast
        { postcode: '7805', suburb: 'Greymouth', city: 'Greymouth' },
        { postcode: '7910', suburb: 'Hokitika', city: 'Hokitika' },
        
        // Southland (Invercargill)
        { postcode: '9810', suburb: 'Invercargill Central', city: 'Invercargill' },
        { postcode: '9812', suburb: 'Newfield', city: 'Invercargill' },
        { postcode: '9814', suburb: 'Georgetown', city: 'Invercargill' },
        { postcode: '9816', suburb: 'Appleby', city: 'Invercargill' },
        
        // Northland (Whangarei)
        { postcode: '0110', suburb: 'Whangarei Central', city: 'Whangarei' },
        { postcode: '0112', suburb: 'Kamo', city: 'Whangarei' },
        { postcode: '0114', suburb: 'Tikipunga', city: 'Whangarei' },
        { postcode: '0116', suburb: 'Otangarei', city: 'Whangarei' },
        
        // Gisborne
        { postcode: '4010', suburb: 'Gisborne Central', city: 'Gisborne' },
        { postcode: '4011', suburb: 'Mangapapa', city: 'Gisborne' },
        
        // More Auckland suburbs
        { postcode: '1025', suburb: 'St Marys Bay', city: 'Auckland' },
        { postcode: '1026', suburb: 'Herne Bay', city: 'Auckland' },
        { postcode: '1060', suburb: 'Grey Lynn', city: 'Auckland' },
        { postcode: '1011', suburb: 'Freemans Bay', city: 'Auckland' },
        { postcode: '1021', suburb: 'Wynyard Quarter', city: 'Auckland' },
        { postcode: '1081', suburb: 'Three Kings', city: 'Auckland' },
        { postcode: '1082', suburb: 'Mount Roskill', city: 'Auckland' },
        { postcode: '1061', suburb: 'Eden Terrace', city: 'Auckland' },
        { postcode: '1024', suburb: 'Kingsland', city: 'Auckland' },
        { postcode: '1025', suburb: 'Morningside', city: 'Auckland' },
        { postcode: '1026', suburb: 'Point Chevalier', city: 'Auckland' },
        { postcode: '1027', suburb: 'Western Springs', city: 'Auckland' },
        { postcode: '1042', suburb: 'Mount Albert', city: 'Auckland' },
        { postcode: '1055', suburb: 'Remuera', city: 'Auckland' },
        { postcode: '1071', suburb: 'Mount Eden', city: 'Auckland' },
        { postcode: '1072', suburb: 'Newmarket', city: 'Auckland' },
        { postcode: '1073', suburb: 'Mount Eden', city: 'Auckland' },
        { postcode: '1051', suburb: 'Epsom', city: 'Auckland' },
        { postcode: '1023', suburb: 'Greenlane', city: 'Auckland' },
        { postcode: '1061', suburb: 'Grafton', city: 'Auckland' },
        { postcode: '1010', suburb: 'Mechanics Bay', city: 'Auckland' },
        { postcode: '1052', suburb: 'One Tree Hill', city: 'Auckland' },
        { postcode: '1061', suburb: 'Grafton', city: 'Auckland' },
        { postcode: '1023', suburb: 'Onehunga', city: 'Auckland' },
        { postcode: '1061', suburb: 'Grafton', city: 'Auckland' },
        { postcode: '1025', suburb: 'Penrose', city: 'Auckland' },
        { postcode: '1061', suburb: 'Ellerslie', city: 'Auckland' },
        { postcode: '1050', suburb: 'Parnell', city: 'Auckland' }
    ];
}

async function batchImportPostcodes(postcodes) {
    console.log(`Starting import of ${postcodes.length} postcodes...`);
    
    const batchSize = 500; // Firestore batch limit
    let imported = 0;
    
    for (let i = 0; i < postcodes.length; i += batchSize) {
        const batch = db.batch();
        const batchData = postcodes.slice(i, i + batchSize);
        
        batchData.forEach((postcode) => {
            const docRef = db.collection('postcodes').doc();
            batch.set(docRef, postcode);
        });
        
        await batch.commit();
        imported += batchData.length;
        console.log(`Imported ${imported}/${postcodes.length} postcodes...`);
    }
    
    console.log(`✅ Successfully imported ${imported} postcodes to Firestore`);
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
async function importComprehensiveData() {
    console.log('Importing comprehensive NZ postcode dataset...');
    
    try {
        // Try to download official data first
        const officialData = await downloadOfficialNZPostcodes();
        console.log(`Downloaded ${officialData.length} official postcodes`);
        
        // Add searchTerms to official data
        const processedData = officialData.map(p => ({
            ...p,
            searchTerms: [
                p.postcode.toLowerCase(),
                p.suburb.toLowerCase(),
                p.city.toLowerCase()
            ],
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        }));
        
        await batchImportPostcodes(processedData);
        return true;
    } catch (error) {
        console.warn('Official data download failed, using comprehensive manual dataset:', error.message);
        
        // Fallback to comprehensive manual data
        const manualData = getComprehensiveNZPostcodes();
        const processedData = manualData.map(p => ({
            ...p,
            searchTerms: [
                p.postcode.toLowerCase(),
                p.suburb.toLowerCase(),
                p.city.toLowerCase()
            ],
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        }));
        
        await batchImportPostcodes(processedData);
        return true;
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

        // Determine import method
        if (csvPath && fs.existsSync(csvPath)) {
            console.log(`Importing from CSV: ${csvPath}`);
            const success = await importFromCSV(csvPath);
            if (!success) {
                console.log('CSV import failed, using comprehensive dataset...');
                const manualData = getComprehensiveNZPostcodes();
                const processedData = manualData.map(p => ({
                    ...p,
                    searchTerms: [
                        p.postcode.toLowerCase(),
                        p.suburb.toLowerCase(),
                        p.city.toLowerCase()
                    ],
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                }));
                await batchImportPostcodes(processedData);
            }
        } else if (process.argv.includes('--official')) {
            console.log('Downloading official NZ postcode data...');
            await importComprehensiveData();
        } else {
            console.log('Using comprehensive NZ postcode dataset...');
            const manualData = getComprehensiveNZPostcodes();
            const processedData = manualData.map(p => ({
                ...p,
                searchTerms: [
                    p.postcode.toLowerCase(),
                    p.suburb.toLowerCase(),
                    p.city.toLowerCase()
                ],
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            }));
            await batchImportPostcodes(processedData);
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
