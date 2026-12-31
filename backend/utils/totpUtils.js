const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buffer) => {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
};

const base32Decode = (raw) => {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/[^A-Z2-7]/g, '');

  let bits = 0;
  let value = 0;
  const bytes = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
};

const generateTotpSecret = () => base32Encode(crypto.randomBytes(20));

/**
 * RFC 6238 / RFC 4226 TOTP generator (HMAC-SHA1, 6 digits, 30-second window)
 */
const generateTotpCode = (secretBase32, timeMs = Date.now(), stepSec = 30, digits = 6) => {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timeMs / 1000 / stepSec);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
};

const verifyTotpCode = (secretBase32, inputCode, { window = 1, timeMs = Date.now() } = {}) => {
  const normalized = String(inputCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized) || !secretBase32) return false;

  const inputBuf = Buffer.from(normalized, 'utf8');
  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = generateTotpCode(secretBase32, timeMs + offset * 30000);
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (candidateBuf.length === inputBuf.length && crypto.timingSafeEqual(candidateBuf, inputBuf)) {
      return true;
    }
  }
  return false;
};

const buildOtpAuthUri = ({ secret, accountName, issuer = 'BChat' }) => {
  const label = encodeURIComponent(`${issuer}:${accountName}`);
  const iss = encodeURIComponent(issuer);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${iss}&algorithm=SHA1&digits=6&period=30`;
};

const deriveAesKey = () => {
  const material =
    process.env.TWO_FACTOR_ENCRYPTION_KEY ||
    process.env.ACCESS_TOKEN_SECRET ||
    'bchat-fallback-2fa-key';
  return crypto.createHash('sha256').update(String(material)).digest();
};

const encryptSecret = (plaintext) => {
  const key = deriveAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
};

const decryptSecret = (encoded) => {
  if (!encoded || typeof encoded !== 'string') return '';
  const parts = encoded.split(':');
  if (parts.length !== 3) return '';
  const [ivHex, tagHex, dataHex] = parts;
  const key = deriveAesKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
};

const generateBackupCodes = (count = 8) => {
  const codes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
};

module.exports = {
  base32Encode,
  base32Decode,
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  buildOtpAuthUri,
  encryptSecret,
  decryptSecret,
  generateBackupCodes,
};
