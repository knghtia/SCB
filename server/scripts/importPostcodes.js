const admin = require('firebase-admin');
const fs = require('fs');
const csv = require('csv-parser');
const path = require('path');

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

async function importPostcodesToFirestore(csvFilePath) {
    if (!fs.existsSync(csvFilePath)) {
        console.error(`CSV file not found: ${csvFilePath}`);
        console.log('Please create a CSV file with columns: postcode,suburb,city');
        console.log('Example format:');
        console.log('postcode,suburb,city');
        console.log('0110,Devonport,Auckland');
        console.log('0112,Devonport,Auckland');
        return;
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
                    resolve();
                } catch (error) {
                    reject(error);
                }
            })
            .on('error', reject);
    });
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

// Main execution
async function main() {
    const csvPath = process.argv[2] || path.join(__dirname, '..', '..', 'data', 'nz_postcodes.csv');
    
    try {
        if (fs.existsSync(csvPath)) {
            await importPostcodesToFirestore(csvPath);
        } else {
            console.log('No CSV file provided, creating sample data...');
            await createSampleData();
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

module.exports = { importPostcodesToFirestore, createSampleData };
