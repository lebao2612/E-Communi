import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const RUNTIME_EXEMPT_KEYS = new Set([
  'NODE_ENV',
  'RENDER',
  'CI',
  'JEST_WORKER_ID',
  'npm_package_version',
]);

const parseEnvExampleKeys = (filePath) => {
  const content = fs.readFileSync(filePath, 'utf8');
  const keys = new Set();
  for (const rawLine of content.split(/\r?\n/)) {
    const match = rawLine.match(/^\s*#?\s*([A-Z][A-Z0-9_]+)\s*=/);
    if (match) keys.add(match[1]);
  }
  return keys;
};

const scanEnvKeys = (dir, extensions, regex, out = new Set()) => {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      ['node_modules', 'dist', 'build', 'tests', '__tests__', 'coverage', 'scripts'].includes(
        entry.name
      )
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanEnvKeys(full, extensions, regex, out);
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      const text = fs.readFileSync(full, 'utf8');
      for (const m of text.matchAll(regex)) {
        out.add(m[1]);
      }
    }
  }
  return out;
};

const errors = [];

// Backend env sync
const beUsed = scanEnvKeys(
  path.join(rootDir, 'backend'),
  ['.js'],
  /process\.env\.([A-Z][A-Z0-9_]+)/g
);
const beExample = parseEnvExampleKeys(path.join(rootDir, 'backend', '.env.example'));
for (const key of [...beUsed].sort()) {
  if (RUNTIME_EXEMPT_KEYS.has(key)) continue;
  if (!beExample.has(key)) {
    errors.push(`Backend env key "${key}" is used in code but missing from backend/.env.example.`);
  }
}

// Frontend env sync
const feUsed = scanEnvKeys(
  path.join(rootDir, 'frontend', 'src'),
  ['.ts', '.tsx'],
  /(?:process\.env|import\.meta\.env)\.([A-Z][A-Z0-9_]+)/g
);
const feViteConfig = fs.readFileSync(path.join(rootDir, 'frontend', 'vite.config.ts'), 'utf8');
for (const m of feViteConfig.matchAll(/\benv\.((?:REACT_APP|VITE)_[A-Z0-9_]+)/g)) {
  feUsed.add(m[1]);
}
const feExample = parseEnvExampleKeys(path.join(rootDir, 'frontend', '.env.example'));
for (const key of [...feUsed].sort()) {
  if (RUNTIME_EXEMPT_KEYS.has(key)) continue;
  if (!feExample.has(key)) {
    errors.push(
      `Frontend env key "${key}" is used in code but missing from frontend/.env.example.`
    );
  }
}

if (errors.length > 0) {
  console.error(`❌ Environment sync check failed (${errors.length} missing key(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `✅ Environment files synchronized (BE: ${beUsed.size} keys, FE: ${feUsed.size} keys).`
);
