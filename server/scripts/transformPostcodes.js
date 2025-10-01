#!/usr/bin/env node
/**
 * Transform a raw NZ postcode CSV (various header styles) into canonical format:
 *   postcode,suburb,city
 *
 * Supports:
 *   - Header auto-detection with synonyms
 *   - Selecting city source column (territory OR region) via --city-source
 *   - Auto left‑padding short numeric postcodes to 4 digits (0110) unless disabled
 *   - Stripping " District" or similar suffixes from city names (toggle)
 *   - Duplicate + invalid row suppression
 *
 * Usage:
 *   node scripts/transformPostcodes.js <input.csv> <output.csv> [flags]
 *
 * Flags:
 *   --header-preview          Print detected header mapping and exit success if usable
 *   --city-source=territory    Use the 'territory' (default) column for city
 *   --city-source=region       Use the 'region' column for city
 *   --keep-district-suffix     Do NOT strip trailing ' District' from city values
 *   --no-autopad               Do NOT auto-pad short postcodes; instead skip them
 *
 * Example:
 *   node scripts/transformPostcodes.js raw.csv cleaned.csv --city-source=territory
 */
const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');

if (process.argv.length < 4) {
  console.error('Usage: node scripts/transformPostcodes.js <input.csv> <output.csv> [--header-preview]');
  process.exit(1);
}

const input = process.argv[2];
const output = process.argv[3];
const headerPreview = process.argv.includes('--header-preview');
const keepDistrictSuffix = process.argv.includes('--keep-district-suffix');
const noAutopad = process.argv.includes('--no-autopad');
let citySource = 'territory';
for (const arg of process.argv) {
  if (arg.startsWith('--city-source=')) {
    const val = arg.split('=')[1];
    if (['territory','region'].includes(val)) citySource = val; else {
      console.error('Invalid --city-source value. Use territory|region');
      process.exit(1);
    }
  }
}

if (!fs.existsSync(input)) {
  console.error('Input file not found:', input);
  process.exit(1);
}

/** Synonym maps (case-insensitive) */
const COL_SYNONYMS = {
  postcode: ['postcode','postal_code','postalcode','post_code','pcode','code'],
  suburb: ['suburb','locality','suburb_locality','suburb_local','local_area','town_suburb','place'],
  // We still allow an explicit city column, but we may override later based on citySource flag.
  city: ['city','town_city','town','territorial_authority','territorialauth','ta_name','district','council','territory','region']
};

function normalizeName(name) {
  return name.toLowerCase().replace(/[^a-z0-9_]/g,'');
}

function detectHeaderIndices(headers) {
  const norm = headers.map(normalizeName);
  const result = { postcode: -1, suburb: -1, city: -1 };

  for (const logical of Object.keys(COL_SYNONYMS)) {
    for (const synonym of COL_SYNONYMS[logical]) {
      const idx = norm.indexOf(synonym);
      if (idx !== -1) { result[logical] = idx; break; }
    }
  }
  return result;
}

// We can't get headers directly from csv-parser before streaming rows, so do a quick manual first line read.
const firstLine = fs.readFileSync(input,'utf8').split(/\r?\n/)[0];
const headers = firstLine.split(',');
const indices = detectHeaderIndices(headers);

// If city will be derived from territory/region explicitly, locate those columns too.
const normHeaders = headers.map(h => h.toLowerCase());
const territoryIdx = normHeaders.indexOf('territory');
const regionIdx = normHeaders.indexOf('region');

function chooseCity(rawValues) {
  let val;
  if (citySource === 'territory' && territoryIdx !== -1) {
    val = rawValues[territoryIdx];
  } else if (citySource === 'region' && regionIdx !== -1) {
    val = rawValues[regionIdx];
  } else {
    // fallback: detected city index if present
    val = indices.city !== -1 ? rawValues[indices.city] : undefined;
  }
  if (!val) return '';
  let city = val.toString().trim();
  if (!keepDistrictSuffix) city = city.replace(/\s+District$/i,'');
  return city;
}

if (headerPreview) {
  console.log('Raw headers:', headers);
  console.log('Detected mapping:', indices);
}

if (indices.postcode === -1 || indices.suburb === -1) {
  console.error('Failed to detect required columns. Need at least postcode + suburb (locality).');
  process.exit(1);
}
// city might be derived later even if indices.city === -1; ensure we have a source
if (indices.city === -1 && territoryIdx === -1 && regionIdx === -1) {
  console.error('No usable city source column (city / territory / region) found.');
  process.exit(1);
}

const outStream = fs.createWriteStream(output, { encoding: 'utf8' });
outStream.write('postcode,suburb,city\n');

let total = 0, written = 0, skipped = 0, dupes = 0, padded = 0;
const seen = new Set();

fs.createReadStream(input)
  .pipe(csv())
  .on('data', (row) => {
    total++;
    // Build ordered array using detected headers
    const rawValues = headers.map(h => row[h]);
    let postcodeRaw = (rawValues[indices.postcode] || '').toString().trim();
    // Remove any non-digits inside postcode
    postcodeRaw = postcodeRaw.replace(/[^0-9]/g,'');
    if (!postcodeRaw) { skipped++; return; }
    if (postcodeRaw.length < 4) {
      if (noAutopad) { skipped++; return; }
      postcodeRaw = postcodeRaw.padStart(4,'0');
      padded++;
    }
    if (postcodeRaw.length !== 4) { skipped++; return; }
    const suburb = (rawValues[indices.suburb] || '').toString().trim();
    const city = chooseCity(rawValues);
    if (!suburb || !city) { skipped++; return; }

    const key = `${postcodeRaw}||${suburb.toLowerCase()}||${city.toLowerCase()}`;
    if (seen.has(key)) { dupes++; return; }
    seen.add(key);

    outStream.write(`${postcodeRaw},${suburb.replace(/,/g,' ')},${city.replace(/,/g,' ')}\n`);
    written++;
  })
  .on('end', () => {
    outStream.end();
    console.log('Transformation complete');
    console.log({ totalRowsRead: total, written, skippedInvalidOrMissing: skipped, duplicateSkipped: dupes, paddedShortPostcodes: padded, citySourceUsed: citySource, output });
    console.log('You can now import:');
    console.log(`  node scripts/importPostcodes.js ..${path.sep}..${path.sep}data${path.sep}${path.basename(output)}`);
    console.log('Example verification (PowerShell):');
    console.log('  Select-String -Path ' + output + ' -Pattern "^0110," -SimpleMatch | Select-Object -First 5');
  })
  .on('error', (err) => {
    console.error('Error processing CSV:', err.message);
    process.exit(1);
  });
