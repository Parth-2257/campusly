#!/usr/bin/env node
/* global console, process */
import fs from 'node:fs';
import path from 'node:path';

const localesRoot = path.resolve('client/src/locales');
const enDir = path.join(localesRoot, 'en');
const hiDir = path.join(localesRoot, 'hi');

function flattenKeys(obj, prefix = '') {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

const enFiles = fs
  .readdirSync(enDir)
  .filter((f) => f.endsWith('.json'))
  .sort();
const hiFiles = fs
  .readdirSync(hiDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

let failed = false;

for (const file of enFiles) {
  if (!hiFiles.includes(file)) {
    console.error(`[i18n] Missing Hindi namespace file: hi/${file}`);
    failed = true;
    continue;
  }
  const enKeys = new Set(flattenKeys(JSON.parse(fs.readFileSync(path.join(enDir, file), 'utf8'))));
  const hiKeys = new Set(flattenKeys(JSON.parse(fs.readFileSync(path.join(hiDir, file), 'utf8'))));

  for (const k of enKeys) {
    if (!hiKeys.has(k)) {
      console.error(`[i18n] Missing key in hi/${file}: ${k}`);
      failed = true;
    }
  }
  for (const k of hiKeys) {
    if (!enKeys.has(k)) {
      console.error(`[i18n] Extra key in hi/${file} (missing in en): ${k}`);
      failed = true;
    }
  }
}

for (const file of hiFiles) {
  if (!enFiles.includes(file)) {
    console.error(`[i18n] Extra Hindi namespace file (missing in en): hi/${file}`);
    failed = true;
  }
}

if (failed) {
  process.exit(1);
}
console.log(`[i18n] OK: ${enFiles.length} namespaces in sync between en and hi.`);
