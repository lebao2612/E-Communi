import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const errors = [];
const warnings = [];

const readText = (relPath) => fs.readFileSync(path.join(rootDir, relPath), 'utf8');

const walkFiles = (dir, extensions, out = []) => {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', 'build', 'coverage', 'uploads', 'tests', '__tests__'].includes(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, extensions, out);
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
};

// 1. Strict Backend Layering: controllers must not import models directly
const controllersDir = path.join(rootDir, 'backend', 'controllers');
for (const file of fs.readdirSync(controllersDir)) {
  if (!file.endsWith('.js')) continue;
  const content = fs.readFileSync(path.join(controllersDir, file), 'utf8');
  if (/require\(['"]\.\.\/models\//.test(content)) {
    errors.push(`Layering violation: backend/controllers/${file} imports ../models/ directly (must go through services/).`);
  }
}

// 2. Render Reverse Proxy invariant in backend/app.js
const appJs = readText('backend/app.js');
if (!/app\.set\(\s*['"]trust proxy['"]\s*,\s*1\s*\)/.test(appJs)) {
  errors.push("Cloud invariant violation: backend/app.js must keep app.set('trust proxy', 1) for Render rate-limiting and secure cookies.");
}

// 3. No native alert() or confirm() in frontend/src (use toastStore / modals instead)
const feFiles = walkFiles(path.join(rootDir, 'frontend', 'src'), ['.ts', '.tsx']);
for (const full of feFiles) {
  const rel = path.relative(rootDir, full).replace(/\\/g, '/');
  if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue;
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
    if (/(?:^|[^\w.])(?:window\.)?(?:alert|confirm)\s*\(/.test(line)) {
      errors.push(`UI invariant violation: ${rel}:${idx + 1} uses native alert()/confirm() instead of toastStore/modal.`);
    }
  });
}

// 4. Axios 401 refresh exclusion must cover all public auth POST endpoints in userRoutes.js
const userRoutes = readText('backend/routes/userRoutes.js');
const axiosTs = readText('frontend/src/api/axios.ts');
const publicAuthPaths = [
  '/login',
  '/register',
  '/google-login',
  '/google-complete',
  '/forgot-password',
  '/verify-otp',
  '/reset-password',
  '/verify-email',
  '/resend-verification-otp',
];
for (const routePath of publicAuthPaths) {
  const routeRegex = new RegExp(`router\\.post\\(\\s*['"]${routePath}['"]`);
  if (routeRegex.test(userRoutes)) {
    const fullEndpoint = `/api/users${routePath}`;
    if (!axiosTs.includes(fullEndpoint)) {
      errors.push(`Auth retry loop risk: ${fullEndpoint} is a public auth route in userRoutes.js but missing from isAuthRoute in frontend/src/api/axios.ts.`);
    }
  }
}

// 5. File-size budgets (prevent God-file growth; existing large files are grandfathered with strict ceilings)
const DEFAULT_MAX_LINES = 600;
const GRANDFATHERED_MAX_LINES = {
  'frontend/src/components/Post/Post.tsx': 1750,
  'backend/services/postService.js': 950,
  'frontend/src/pages/ProfilePage/Profile.tsx': 860,
  'frontend/src/contexts/WebRTCContext.tsx': 830,
  'backend/services/authService.js': 760,
  'frontend/src/scripts/message.ts': 750,
  'frontend/src/pages/MessagePage/Message.tsx': 680,
};

const allSourceFiles = [
  ...walkFiles(path.join(rootDir, 'backend'), ['.js']),
  ...feFiles,
];

for (const full of allSourceFiles) {
  const rel = path.relative(rootDir, full).replace(/\\/g, '/');
  if (rel.endsWith('.test.ts') || rel.endsWith('.test.tsx') || rel.endsWith('.test.js')) continue;
  const lineCount = fs.readFileSync(full, 'utf8').split(/\r?\n/).length;
  const ceiling = GRANDFATHERED_MAX_LINES[rel] ?? DEFAULT_MAX_LINES;
  if (lineCount > ceiling) {
    errors.push(`File-size budget exceeded: ${rel} has ${lineCount} lines (max ${ceiling}). Split into smaller modules.`);
  } else if (GRANDFATHERED_MAX_LINES[rel] && lineCount > DEFAULT_MAX_LINES) {
    warnings.push(`Refactor candidate: ${rel} (${lineCount} lines, grandfathered ceiling ${ceiling}).`);
  }
}

// 6. Git secret tracking hygiene (no tracked .pem or real .env files)
try {
  const tracked = execFileSync('git', ['ls-files'], { cwd: rootDir, encoding: 'utf8' })
    .split(/\r?\n/)
    .filter(Boolean);
  for (const file of tracked) {
    if (file.endsWith('.pem')) {
      errors.push(`Security violation: private key ${file} is tracked in git.`);
    }
    if (/(^|\/)\.env(\.(?!example).*)?$/.test(file)) {
      errors.push(`Security violation: real environment file ${file} is tracked in git.`);
    }
    if (/(^|\/)mcp_config\.json$/.test(file)) {
      errors.push(`Security violation: local MCP config ${file} may contain credentials and must not be tracked in git.`);
    }
  }
} catch {
  warnings.push('Skipped git ls-files security check (git unavailable in current environment).');
}

if (warnings.length > 0) {
  console.log(`⚠️ Architectural warnings (${warnings.length}):`);
  for (const w of warnings) {
    console.log(`  - ${w}`);
  }
}

if (errors.length > 0) {
  console.error(`❌ Architecture invariant check failed (${errors.length} issue(s)):`);
  for (const e of errors) {
    console.error(`  - ${e}`);
  }
  process.exit(1);
}

console.log('✅ All architectural & cloud invariants passed.');
