# NZ Postcode Integration Setup

This project now uses a static NZ postcode dataset stored in Firestore. Import utilities have been removed to simplify maintenance. If you ever need to refresh the dataset, prepare a vetted CSV and perform a one-off import using the Firestore console or a temporary script outside this repo.

## Data Sources (for future refreshes)

You can get complete NZ postcode data from:
- **New Zealand Post** (official source)
- **Stats NZ** geographic boundary files
- **OpenAddresses NZ** (open data)

If you prepare a replacement CSV, use this exact schema (UTF-8, no header variance):
```csv
postcode,suburb,city
1010,Auckland Central,Auckland
1011,Auckland Central,Auckland
1021,Freemans Bay,Auckland
```

## Firestore Security Rules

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

## Deterministic Storage

Each postcode document now uses a deterministic Firestore document ID:

`<postcode>-<suburb-slug>-<city-slug>` (all lowercase, ASCII, hyphen separated, max 60 chars per slug segment).

When (and if) you re-import via a one-off tool, keep IDs deterministic to avoid duplicates. The legacy behavior of random IDs is discouraged.

## How The Admin UI Uses It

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

## Maintenance

The dataset is static in this deployment. If updates are required later:
- Export a vetted CSV (postcode,suburb,city)
- Use Firestore console import or a temporary script (not kept in repo) to update documents using deterministic IDs

## Troubleshooting

If the postcode selector doesn't work:
1. Check browser console for errors
2. Ensure Firebase is properly initialized
3. Verify the user has admin role
4. Confirm at least one document exists in `postcodes` collection
5. Ensure you imported using `--official` or a vetted CSV snapshot

## Validation & API Behavior

Server endpoints now validate postcodes:
- `/api/boxes` rejects unknown postcodes
- `/api/parcels` and `/api/parcels/email-link` (if a postcode can be derived) reject ones not present in the reference collection

This guarantees future data cleanliness and prevents legacy incorrect suburb mappings from reappearing.
