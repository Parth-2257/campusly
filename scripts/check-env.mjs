#!/usr/bin/env node
/* global console, process */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const IGNORED_ENV_VARS = new Set(['VITEST', 'CI', 'PATH', 'PWD', 'HOME', 'TZ']);

function walkFiles(dir, extensions, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'test') {
        continue;
      }
      walkFiles(full, extensions, out);
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.spec.ts')) {
        continue;
      }
      out.push(full);
    }
  }
  return out;
}

function extractEnvKeysFromFile(filePath) {
  const keys = new Set();
  if (!fs.existsSync(filePath)) return keys;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([A-Z][A-Z0-9_]*)=/);
    if (match) keys.add(match[1]);
  }
  return keys;
}

function scanCodeEnvVars(dirs, regex) {
  const used = new Map();
  for (const dir of dirs) {
    for (const file of walkFiles(dir, ['.ts', '.tsx', '.js', '.mjs'])) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(regex)) {
        const varName = match[1];
        if (IGNORED_ENV_VARS.has(varName)) continue;
        if (!used.has(varName)) used.set(varName, new Set());
        used.get(varName).add(path.relative(rootDir, file));
      }
    }
  }
  return used;
}

function main() {
  const rootExampleKeys = extractEnvKeysFromFile(path.join(rootDir, '.env.example'));
  const serverExampleKeys = extractEnvKeysFromFile(path.join(rootDir, 'server/.env.example'));
  const clientExampleKeys = extractEnvKeysFromFile(path.join(rootDir, 'client/.env.example'));

  const serverUsed = scanCodeEnvVars(
    [path.join(rootDir, 'server/src'), path.join(rootDir, 'server/prisma')],
    /process\.env\.([A-Z][A-Z0-9_]*)/g,
  );

  // Also include Zod-validated env keys from server/src/config/env.ts
  const envTsPath = path.join(rootDir, 'server/src/config/env.ts');
  if (fs.existsSync(envTsPath)) {
    const envTs = fs.readFileSync(envTsPath, 'utf8');
    const schemaBlock = envTs.match(/const envSchema = z\.object\(\{([\s\S]*?)\n\}\);/);
    if (schemaBlock) {
      for (const match of schemaBlock[1].matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)) {
        const varName = match[1];
        if (IGNORED_ENV_VARS.has(varName)) continue;
        if (!serverUsed.has(varName)) serverUsed.set(varName, new Set());
        serverUsed.get(varName).add('server/src/config/env.ts');
      }
    }
  }

  const clientUsed = scanCodeEnvVars(
    [path.join(rootDir, 'client/src')],
    /import\.meta\.env\.(VITE_[A-Z0-9_]*)/g,
  );

  const missingInRoot = [];
  const missingInServer = [];
  const missingInClient = [];

  for (const [varName, files] of [...serverUsed.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (!rootExampleKeys.has(varName)) {
      missingInRoot.push({ varName, files: [...files] });
    }
    if (!serverExampleKeys.has(varName)) {
      missingInServer.push({ varName, files: [...files] });
    }
  }

  for (const [varName, files] of [...clientUsed.entries()].sort((a, b) =>
    a[0].localeCompare(b[0]),
  )) {
    if (!rootExampleKeys.has(varName)) {
      missingInRoot.push({ varName, files: [...files] });
    }
    if (!clientExampleKeys.has(varName)) {
      missingInClient.push({ varName, files: [...files] });
    }
  }

  const totalMissing = missingInRoot.length + missingInServer.length + missingInClient.length;

  console.log(
    `[env:check] Scanned ${serverUsed.size} server env vars and ${clientUsed.size} client env vars.`,
  );

  if (totalMissing > 0) {
    if (missingInRoot.length > 0) {
      console.error('\nMissing in .env.example:');
      for (const item of missingInRoot) {
        console.error(`  - ${item.varName} (used in: ${item.files.join(', ')})`);
      }
    }
    if (missingInServer.length > 0) {
      console.error('\nMissing in server/.env.example:');
      for (const item of missingInServer) {
        console.error(`  - ${item.varName} (used in: ${item.files.join(', ')})`);
      }
    }
    if (missingInClient.length > 0) {
      console.error('\nMissing in client/.env.example:');
      for (const item of missingInClient) {
        console.error(`  - ${item.varName} (used in: ${item.files.join(', ')})`);
      }
    }
    process.exit(1);
  }

  console.log(
    '[env:check] PASS: All code environment variables are documented in .env.example files.',
  );
}

main();
