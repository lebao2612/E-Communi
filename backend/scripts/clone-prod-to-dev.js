/**
 * Safe one-way migration script: clone data from Production DB (read-only) -> Dev DB.
 *
 * Strictly READ-ONLY on sourceDb (default: "ecommunity").
 * Refuses to write into "ecommunity", system DBs, or any DB not suffixed with _dev/_test/_local/_staging.
 *
 * Usage:
 *   node backend/scripts/clone-prod-to-dev.js             # Clone prod -> ecommunity_dev (replaces dev snapshot)
 *   node backend/scripts/clone-prod-to-dev.js --dry-run   # Preview counts without writing anything
 *   node backend/scripts/clone-prod-to-dev.js --keep      # Upsert into dev without clearing existing dev docs
 */
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const args = process.argv.slice(2);
const argSet = new Set(args);
const isDryRun = argSet.has('--dry-run');
const keepExisting = argSet.has('--keep');

const getArgValue = (prefix, fallback) => {
  const found = args.find((a) => a.startsWith(`${prefix}=`));
  return found ? found.slice(prefix.length + 1).trim() : fallback;
};

const extractDbName = (uri) => {
  const match = String(uri || '').match(/\/([^/?]+)(?:\?|$)/);
  return match ? match[1] : '';
};

const MONGO_URI = process.env.MONGO_URI || '';
const sourceDbName = getArgValue('--source', 'ecommunity');
const targetDbName = getArgValue('--target', extractDbName(MONGO_URI) || 'ecommunity_dev');

const FORBIDDEN_TARGET_DBS = new Set([
  'ecommunity',
  'admin',
  'local',
  'config',
  'prod',
  'production',
]);
const ALLOWED_TARGET_SUFFIXES = ['_dev', '_test', '_local', '_staging'];
const SKIP_COLLECTIONS = new Set(['otps']);

const isSafeTargetDb = (name) => {
  const normalized = String(name || '').toLowerCase();
  if (!normalized || FORBIDDEN_TARGET_DBS.has(normalized)) return false;
  return ALLOWED_TARGET_SUFFIXES.some((suffix) => normalized.endsWith(suffix));
};

const sanitizeDocument = (collectionName, doc) => {
  if (collectionName === 'users') {
    return {
      ...doc,
      // Reset active refresh tokens so local dev sessions stay isolated from production sessions
      refreshTokens: [],
    };
  }
  return doc;
};

const syncCollectionIndexes = async (sourceCol, targetCol) => {
  const indexes = await sourceCol.indexes();
  let created = 0;

  for (const idx of indexes) {
    if (idx.name === '_id_') continue;
    const options = { name: idx.name };
    if (idx.unique) options.unique = true;
    if (idx.sparse) options.sparse = true;
    if (typeof idx.expireAfterSeconds === 'number') {
      options.expireAfterSeconds = idx.expireAfterSeconds;
    }
    if (idx.partialFilterExpression) {
      options.partialFilterExpression = idx.partialFilterExpression;
    }
    if (idx.default_language) options.default_language = idx.default_language;
    if (idx.weights) options.weights = idx.weights;

    try {
      await targetCol.createIndex(idx.key, options);
      created += 1;
    } catch (err) {
      console.warn(
        `   ⚠️  Skipped index "${idx.name}" on ${targetCol.collectionName}: ${err.message}`
      );
    }
  }
  return created;
};

const run = async () => {
  const startedAt = Date.now();

  if (!MONGO_URI) {
    console.error('❌ MONGO_URI is not set in backend/.env.');
    process.exit(1);
  }

  if (sourceDbName.toLowerCase() === targetDbName.toLowerCase()) {
    console.error(`❌ Source DB and Target DB cannot be identical ("${sourceDbName}").`);
    process.exit(1);
  }

  if (!isSafeTargetDb(targetDbName)) {
    console.error(`❌ Refusing to write to unsafe target database "${targetDbName}".`);
    console.error('   Target DB must end with one of: _dev, _test, _local, _staging.');
    process.exit(1);
  }

  console.log(`🔄 Prod -> Dev Migration ${isDryRun ? '(DRY RUN — NO WRITES)' : ''}`);
  console.log(`   Source (READ-ONLY): ${sourceDbName}`);
  console.log(`   Target (WRITE)    : ${targetDbName}`);
  console.log(
    `   Mode              : ${keepExisting ? 'upsert (--keep)' : 'clean snapshot replace'}`
  );

  await mongoose.connect(MONGO_URI);
  const client = mongoose.connection.getClient();
  const sourceDb = client.db(sourceDbName);
  const targetDb = client.db(targetDbName);

  const sourceCollections = await sourceDb.listCollections({}, { nameOnly: true }).toArray();
  const collectionNames = sourceCollections
    .map((c) => c.name)
    .filter((name) => !name.startsWith('system.') && !SKIP_COLLECTIONS.has(name))
    .sort();

  if (collectionNames.length === 0) {
    console.warn(`⚠️  No collections found in source DB "${sourceDbName}". Nothing to clone.`);
    await mongoose.disconnect();
    return;
  }

  let totalDocsCloned = 0;
  let totalIndexesSynced = 0;

  for (const name of collectionNames) {
    const sourceCol = sourceDb.collection(name);
    const docs = await sourceCol.find({}).toArray();

    if (isDryRun) {
      console.log(`   [DRY-RUN] ${name.padEnd(16)} : ${docs.length} document(s)`);
      totalDocsCloned += docs.length;
      continue;
    }

    const targetCol = targetDb.collection(name);
    if (!keepExisting) {
      await targetCol.deleteMany({});
    }

    const sanitizedDocs = docs.map((doc) => sanitizeDocument(name, doc));

    if (sanitizedDocs.length > 0) {
      if (keepExisting) {
        const ops = sanitizedDocs.map((doc) => ({
          replaceOne: {
            filter: { _id: doc._id },
            replacement: doc,
            upsert: true,
          },
        }));
        await targetCol.bulkWrite(ops, { ordered: false });
      } else {
        await targetCol.insertMany(sanitizedDocs, { ordered: false });
      }
    }

    const idxCount = await syncCollectionIndexes(sourceCol, targetCol);
    totalDocsCloned += sanitizedDocs.length;
    totalIndexesSynced += idxCount;
    console.log(
      `   ✅ ${name.padEnd(16)} : ${String(sanitizedDocs.length).padStart(4)} doc(s) cloned | ${idxCount} index(es) synced`
    );
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log('');
  if (isDryRun) {
    console.log(
      `📋 Dry-run complete: ${collectionNames.length} collections, ${totalDocsCloned} documents ready to clone (${elapsedSec}s).`
    );
  } else {
    console.log(
      `🎉 Migration complete in ${elapsedSec}s: ${collectionNames.length} collections, ${totalDocsCloned} documents, ${totalIndexesSynced} indexes synced into "${targetDbName}".`
    );
    console.log(
      '   ℹ️  Production DB was accessed strictly READ-ONLY. User refreshTokens were cleared on dev copy.'
    );
  }

  await mongoose.disconnect();
};

run().catch(async (err) => {
  console.error('❌ Migration failed:', err.message);
  try {
    await mongoose.disconnect();
  } catch {
    // ignore disconnect errors
  }
  process.exit(1);
});
