import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const backendDir = path.join(rootDir, 'backend');

const collectJsFiles = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'uploads' || entry.name === 'coverage') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(fullPath, out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(fullPath);
    }
  }
  return out;
};

const files = collectJsFiles(backendDir);
const failures = [];

for (const file of files) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    failures.push({
      file: path.relative(rootDir, file),
      message: err.stderr?.toString().trim() || err.message,
    });
  }
}

if (failures.length > 0) {
  console.error(`❌ Backend syntax check failed (${failures.length}/${files.length} files):`);
  for (const f of failures) {
    console.error(`  - ${f.file}: ${f.message}`);
  }
  process.exit(1);
}

console.log(`✅ Backend syntax valid (${files.length} JS files checked).`);
