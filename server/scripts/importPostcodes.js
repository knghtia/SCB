const admin = require('../src/config/firebaseAdmin');
const postcodeService = require('../src/services/postcodeService');
const fs = require('fs');
const csv = require('csv-parser');
const path = require('path');

// Initialize Firebase Admin
require('dotenv').config({ path: path.resolve(__dirname, '..', '..', '.env') });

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
                        city: row.city.toString().trim()
                    };
                    postcodes.push(postcodeData);
                }
            })
            .on('end', async () => {
                try {
                    console.log(`Parsed ${postcodes.length} postcodes from CSV`);
                    const imported = await postcodeService.bulkImportPostcodes(postcodes);
                    console.log(`✅ Successfully imported ${imported} postcodes`);
                    resolve();
                } catch (error) {
                    reject(error);
                }
            })
            .on('error', reject);
    });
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

    console.log('Creating sample postcode data...');
    const imported = await postcodeService.bulkImportPostcodes(samplePostcodes);
    console.log(`✅ Successfully imported ${imported} sample postcodes`);
}

// Main execution
async function main() {
    const csvPath = process.argv[2] || path.join(__dirname, '..', '..', 'data', 'nz_postcodes.csv');
    
    try {
        // Check if postcodes already exist
        const hasExisting = await postcodeService.hasPostcodes();
        if (hasExisting) {
            console.log('Postcodes already exist in database. Use --force to overwrite.');
            if (!process.argv.includes('--force')) {
                return;
            }
        }

        if (fs.existsSync(csvPath)) {
            console.log(`Importing postcodes from: ${csvPath}`);
            await importPostcodesToFirestore(csvPath);
        } else {
            console.log('No CSV file found, creating sample data...');
            await createSampleData();
        }
    } catch (error) {
        console.error('Import failed:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { importPostcodesToFirestore, createSampleData };
