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

### Option B: Official Stats NZ Import (Preferred)
Attempts to download the authoritative dataset via the Stats NZ WFS endpoint.

```bash
cd server
node ./scripts/importPostcodes.js --official
```

If the official feed is temporarily unavailable the script will exit with an error. There is no longer any hardcoded manual fallback list (removed due to inaccuracy); provide a vetted CSV instead.

### Option C: CSV File (Authoritative Snapshot)
If you have an official CSV (columns: `postcode,suburb,city`):

```bash
cd server
node ./scripts/importPostcodes.js ./../data/nz_postcodes.csv
```

If parsing fails you can add `--official` as a fallback preference.

### (Removed) Legacy Manual Fallback
The legacy manually-curated (and inaccurate) dataset has been removed. Always use the official service or a vetted CSV snapshot.

## 3. Data Sources

You can get complete NZ postcode data from:
- **New Zealand Post** (official source)
- **Stats NZ** geographic boundary files
- **OpenAddresses NZ** (open data)

The CSV should have this exact schema (UTF-8, no header variance):
```csv
postcode,suburb,city
1010,Auckland Central,Auckland
1011,Auckland Central,Auckland
1021,Freemans Bay,Auckland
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

## 5. Deterministic Storage & Re-import Safety

Each postcode document now uses a deterministic Firestore document ID:

`<postcode>-<suburb-slug>-<city-slug>` (all lowercase, ASCII, hyphen separated, max 60 chars per slug segment).

Re-running an import (official or CSV) will merge/update existing documents instead of creating duplicates. This allows you to periodically refresh the dataset (e.g. quarterly) without first clearing the collection.

The deprecated behavior of generating random document IDs and silently inserting duplicate postcode/suburb/city combinations has been removed.

## 6. How The Admin UI Uses It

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

## 7. One-Time vs Ongoing Maintenance

You can treat postcode loading as either:

1. One-time bootstrap: Run the official import once, keep the collection static. (OK if postcode list changes rarely for your use case.)
2. Scheduled refresh: Add a CI job or manual cron to run `node scripts/importPostcodes.js --official` monthly or quarterly to capture boundary changes or newly introduced delivery zones.

If you choose the one-time approach you MAY delete the import script afterwards, but keeping it:
- Documents provenance of data
- Lets you easily refresh or repair if corruption occurs
- Provides a consistent format contract for any future enrichment (e.g. geo polygons)

Recommended: keep the script in the repo; it is small and low maintenance.

## 8. Troubleshooting

If the postcode selector doesn't work:
1. Check browser console for errors
2. Ensure Firebase is properly initialized
3. Verify the user has admin role
4. Confirm at least one document exists in `postcodes` collection
5. Ensure you imported using `--official` or a vetted CSV snapshot

## 9. Validation & API Changes

Server endpoints now validate postcodes:
- `/api/boxes` rejects unknown postcodes
- `/api/parcels` and `/api/parcels/email-link` (if a postcode can be derived) reject ones not present in the reference collection

This guarantees future data cleanliness and prevents legacy incorrect suburb mappings from reappearing.
