const VIETNAMESE_CHAR_CLASSES = {
  a: '[aàáảãạăằắẳẵặâầấẩẫậ]',
  e: '[eèéẻẽẹêềếểễệ]',
  i: '[iìíỉĩị]',
  o: '[oòóỏõọôồốổỗộơờớởỡợ]',
  u: '[uùúủũụưừứửữự]',
  y: '[yỳýỷỹỵ]',
  d: '[dđ]',
};

const escapeRegex = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const removeVietnameseTones = (input) => {
  if (!input) return '';
  return String(input)
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
};

const normalizeSearchText = (input) =>
  removeVietnameseTones(input).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Builds a ReDoS-safe accent-insensitive regex for legacy documents that do not
 * yet have pre-normalized search fields populated.
 */
const buildAccentInsensitiveRegex = (rawQuery, maxLen = 80) => {
  const normalized = normalizeSearchText(rawQuery).slice(0, maxLen);
  if (!normalized) return null;

  const pattern = Array.from(normalized)
    .map((ch) => {
      if (ch === ' ') return '\\s+';
      if (VIETNAMESE_CHAR_CLASSES[ch]) return VIETNAMESE_CHAR_CLASSES[ch];
      return escapeRegex(ch);
    })
    .join('');

  return new RegExp(pattern, 'i');
};

const scoreTextRelevance = (rawField, normalizedQuery) => {
  if (!rawField || !normalizedQuery) return 0;
  const normalizedField = normalizeSearchText(rawField);
  if (!normalizedField) return 0;

  if (normalizedField === normalizedQuery) return 100;
  if (normalizedField.startsWith(normalizedQuery)) return 80;

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const words = normalizedField.split(' ').filter(Boolean);

  if (words.some((w) => w === normalizedQuery || w.startsWith(normalizedQuery))) {
    return 60;
  }

  if (normalizedField.includes(normalizedQuery)) {
    return 45;
  }

  if (tokens.length > 1) {
    const matchedTokens = tokens.filter((token) => normalizedField.includes(token)).length;
    if (matchedTokens === tokens.length) return 35;
    if (matchedTokens > 0) return Math.round((matchedTokens / tokens.length) * 20);
  }

  return 0;
};

module.exports = {
  escapeRegex,
  removeVietnameseTones,
  normalizeSearchText,
  buildAccentInsensitiveRegex,
  scoreTextRelevance,
};
