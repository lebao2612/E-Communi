import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const swaggerPath = path.join(rootDir, 'backend', 'swagger-output.json');
const appJsPath = path.join(rootDir, 'backend', 'app.js');

if (!fs.existsSync(swaggerPath)) {
  console.error(
    '❌ backend/swagger-output.json is missing. Run: npm --prefix backend run swagger:generate'
  );
  process.exit(1);
}

let swagger;
try {
  swagger = JSON.parse(fs.readFileSync(swaggerPath, 'utf8'));
} catch (err) {
  console.error(`❌ backend/swagger-output.json is not valid JSON: ${err.message}`);
  process.exit(1);
}

const swaggerPaths = Object.keys(swagger.paths || {});
if (swaggerPaths.length === 0) {
  console.error('❌ backend/swagger-output.json has no documented paths.');
  process.exit(1);
}

const appJs = fs.readFileSync(appJsPath, 'utf8');
const mountedPrefixes = [...appJs.matchAll(/app\.use\(\s*['"](\/api\/[a-z0-9-]+)['"]/g)].map(
  (m) => m[1]
);

const missingPrefixes = mountedPrefixes.filter(
  (prefix) => !swaggerPaths.some((p) => p === prefix || p.startsWith(`${prefix}/`))
);

if (missingPrefixes.length > 0) {
  console.warn(`⚠️ Swagger docs missing route prefix(es): ${missingPrefixes.join(', ')}`);
  console.warn('   Run: npm --prefix backend run swagger:generate');
} else {
  console.log(
    `✅ Swagger spec valid (${swaggerPaths.length} paths covering ${mountedPrefixes.length} API domains).`
  );
}
