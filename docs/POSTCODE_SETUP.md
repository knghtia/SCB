# NZ Postcode Integration Setup

This guide explains how to set up the New Zealand postcode functionality for your Smart Courier Box admin panel.

## 1. Install Dependencies

First, install the required CSV parser dependency:

```bash
cd server
npm install csv-parser
```

## 2. Import Postcode Data

### Option A: Import Sample Data (Quick Start)
To get started quickly with some sample NZ postcodes:

```bash
cd server
npm run import-postcodes:sample
```

### Option B: Import Full NZ Postcode Data
1. Get a complete NZ postcode CSV file with columns: `postcode,suburb,city`
2. Place it in the `data/` directory as `nz_postcodes.csv`
3. Run the import:

```bash
cd server
npm run import-postcodes
```

### Option C: Custom CSV File
If your CSV file is in a different location:

```bash
cd server
node ./scripts/importPostcodes.js /path/to/your/postcodes.csv
```

## 3. Data Sources

You can get complete NZ postcode data from:
- **New Zealand Post** (official source)
- **Stats NZ** geographic boundary files
- **OpenAddresses NZ** (open data)

The CSV should have this format:
```csv
postcode,suburb,city
0110,Devonport,Auckland
0112,Devonport,Auckland
1010,Auckland Central,Auckland
```

## 4. Firestore Security Rules

Add these rules to allow admin access to postcodes:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Read-only access to postcodes for authenticated users
    match /postcodes/{document} {
      allow read: if request.auth != null;
      allow write: if false; // Only allow writes through admin functions
    }
  }
}
```

## 5. How It Works

1. **Admin creates SCB**: Starts typing in the postcode field
2. **Auto-complete**: Shows matching postcodes, suburbs, and cities
3. **Selection**: Clicking a result auto-fills postcode, suburb, and city
4. **Validation**: Ensures complete address data before creating the SCB

## Features

- **Fast search**: Searches by postcode, suburb, or city name
- **Auto-complete**: Real-time suggestions as you type
- **Auto-fill**: Automatically fills suburb and city when postcode is selected
- **Admin-only**: Only accessible through the admin panel
- **Efficient**: Uses Firebase composite queries for fast results

## Troubleshooting

If the postcode selector doesn't work:
1. Check browser console for errors
2. Ensure Firebase is properly initialized
3. Verify the user has admin role
4. Check that postcodes were imported successfully
