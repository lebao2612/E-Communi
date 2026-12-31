const cloudinary = require('../utils/cloudinary');
const logger = require('../utils/logger');

const CLOUDINARY_UPLOAD_REGEX =
  /^https?:\/\/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/upload\/(?:[^/]+\/)*?(?:v\d+\/)?(.+)$/i;

/**
 * Extract Cloudinary { publicId, resourceType } from a Cloudinary secure_url.
 * Returns null for non-Cloudinary URLs (SVG data URIs, external avatars, etc.).
 */
const extractCloudinaryAsset = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || !trimmed.includes('res.cloudinary.com/')) return null;

  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  const match = withoutQuery.match(CLOUDINARY_UPLOAD_REGEX);
  if (!match) return null;

  const resourceType = match[1].toLowerCase();
  let pathAfterUpload = match[2];

  // Strip optional transformation segments before version if a non-version prefix remained
  const versionMatch = pathAfterUpload.match(/(?:^|\/)v\d+\/(.+)$/);
  if (versionMatch) {
    pathAfterUpload = versionMatch[1];
  }

  // Cloudinary raw resources keep file extensions in public_id; image/video omit extensions
  const publicId =
    resourceType === 'raw' ? pathAfterUpload : pathAfterUpload.replace(/\.[a-z0-9]+$/i, '');

  if (!publicId || publicId.includes('..')) return null;

  return { publicId, resourceType };
};

const hasCloudinaryCredentials = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );

/**
 * Best-effort async cleanup for orphan Cloudinary assets (posts, stories, old avatars/covers).
 * Never throws so user-facing delete/update operations never fail on transient CDN issues.
 */
const destroyCloudinaryUrls = async (urls = []) => {
  const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.JEST_WORKER_ID);
  if (isTestEnv || !hasCloudinaryCredentials()) {
    return { attempted: 0, destroyed: 0 };
  }

  const list = Array.isArray(urls) ? urls : [urls];
  const seen = new Set();
  const assets = [];

  for (const url of list) {
    const parsed = extractCloudinaryAsset(url);
    if (!parsed) continue;
    const key = `${parsed.resourceType}:${parsed.publicId}`;
    if (!seen.has(key)) {
      seen.add(key);
      assets.push(parsed);
    }
  }

  if (assets.length === 0) {
    return { attempted: 0, destroyed: 0 };
  }

  let destroyed = 0;
  await Promise.all(
    assets.map(async ({ publicId, resourceType }) => {
      try {
        const res = await cloudinary.uploader.destroy(publicId, {
          resource_type: resourceType,
          invalidate: true,
        });
        if (res?.result === 'ok' || res?.result === 'not found') {
          destroyed += 1;
        }
      } catch (err) {
        logger.warn(
          { publicId, resourceType, err: err.message },
          'Failed to destroy orphan Cloudinary asset'
        );
      }
    })
  );

  return { attempted: assets.length, destroyed };
};

module.exports = {
  extractCloudinaryAsset,
  destroyCloudinaryUrls,
};
