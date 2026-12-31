const dns = require('dns').promises;
const net = require('net');
const { createHttpError } = require('../utils/errorHelpers');

const PREVIEW_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;
const FETCH_TIMEOUT_MS = 3000;
const MAX_HTML_BYTES = 512 * 1024;
const MAX_REDIRECTS = 2;

const previewCache = new Map();

const ipv4ToInt = (ip) => {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
};

const isInCidr4 = (ipInt, baseStr, prefixLen) => {
  const baseInt = ipv4ToInt(baseStr);
  if (baseInt === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
};

const PRIVATE_CIDRS_V4 = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // Loopback
  ['169.254.0.0', 16], // Link-local & Cloud Metadata (AWS/GCP/Render)
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4], // Multicast
  ['240.0.0.0', 4], // Reserved
];

const isPrivateOrReservedIp = (rawIp) => {
  const ip = String(rawIp || '')
    .trim()
    .toLowerCase();
  const version = net.isIP(ip);
  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    return PRIVATE_CIDRS_V4.some(([base, prefix]) => isInCidr4(ipInt, base, prefix));
  }
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    // Unwrap IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 or ::ffff:169.254.169.254)
    const v4Mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (v4Mapped) {
      return isPrivateOrReservedIp(v4Mapped[1]);
    }
    const firstHextet = ip.split(':')[0] || '';
    if (/^(fc|fd|fe[89ab]|ff)/i.test(firstHextet)) return true;
    return false;
  }
  return true;
};

const assertPublicHttpUrl = async (rawUrl, { lookupFn = dns.lookup } = {}) => {
  if (!rawUrl || typeof rawUrl !== 'string') {
    throw createHttpError('Thiếu đường dẫn URL hợp lệ', 400);
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 1000) {
    throw createHttpError('Đường dẫn URL quá dài', 400);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw createHttpError('Định dạng URL không hợp lệ', 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw createHttpError('Chỉ hỗ trợ liên kết HTTP/HTTPS', 400);
  }

  if (parsed.username || parsed.password) {
    throw createHttpError('URL không được chứa thông tin xác thực nhúng', 400);
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw createHttpError('Liên kết nội bộ bị chặn vì lý do bảo mật (SSRF)', 400);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw createHttpError('Địa chỉ IP nội bộ bị chặn vì lý do bảo mật (SSRF)', 400);
    }
    return parsed;
  }

  let records;
  try {
    records = await lookupFn(host, { all: true });
  } catch {
    throw createHttpError('Không thể phân giải tên miền của liên kết', 400);
  }

  const list = Array.isArray(records) ? records : records ? [records] : [];
  if (list.length === 0) {
    throw createHttpError('Không tìm thấy bản ghi DNS cho liên kết này', 400);
  }

  for (const rec of list) {
    if (!rec?.address || isPrivateOrReservedIp(rec.address)) {
      throw createHttpError('Liên kết trỏ tới địa chỉ mạng nội bộ bị chặn (SSRF)', 400);
    }
  }

  return parsed;
};

const decodeHtmlEntities = (str = '') =>
  String(str)
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number.parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();

const extractMetaTag = (html, key) => {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const pattern2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["'][^>]*>`,
    'i'
  );
  const match = html.match(pattern1) || html.match(pattern2);
  return match ? decodeHtmlEntities(match[1]) : '';
};

const extractTitleTag = (html) => {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match ? decodeHtmlEntities(match[1]) : '';
};

const readBoundedHtml = async (response) => {
  if (!response.body || typeof response.body.getReader !== 'function') {
    const text = await response.text();
    return text.slice(0, MAX_HTML_BYTES);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let html = '';
  let bytesRead = 0;

  while (bytesRead < MAX_HTML_BYTES) {
    const { value, done } = await reader.read();
    if (done) break;
    if (value) {
      bytesRead += value.byteLength;
      html += decoder.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        break;
      }
    }
  }
  return html;
};

const resolveSafeImageUrl = (rawImage, baseUrl) => {
  if (!rawImage) return '';
  try {
    const resolved = new URL(rawImage, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return '';
    return resolved.toString().slice(0, 1000);
  } catch {
    return '';
  }
};

const parseOpenGraphHtml = (html, finalUrl) => {
  const parsedUrl = new URL(finalUrl);
  const fallbackSite = parsedUrl.hostname.replace(/^www\./, '');

  const title = (
    extractMetaTag(html, 'og:title') ||
    extractMetaTag(html, 'twitter:title') ||
    extractTitleTag(html) ||
    fallbackSite
  ).slice(0, 180);

  const description = (
    extractMetaTag(html, 'og:description') ||
    extractMetaTag(html, 'twitter:description') ||
    extractMetaTag(html, 'description') ||
    ''
  ).slice(0, 320);

  const rawImage =
    extractMetaTag(html, 'og:image') ||
    extractMetaTag(html, 'og:image:secure_url') ||
    extractMetaTag(html, 'twitter:image') ||
    '';

  const siteName = (extractMetaTag(html, 'og:site_name') || fallbackSite).slice(0, 80);

  return {
    url: finalUrl,
    title,
    description,
    image: resolveSafeImageUrl(rawImage, finalUrl),
    siteName,
  };
};

const fetchLinkPreview = async (rawUrl, { lookupFn = dns.lookup, fetchFn = fetch } = {}) => {
  const initialParsed = await assertPublicHttpUrl(rawUrl, { lookupFn });
  const cacheKey = initialParsed.toString();

  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let currentUrl = cacheKey;
  let finalResponse = null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let res;
    try {
      res = await fetchFn(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'BChatLinkPreviewBot/1.0 (+https://ecommunity-frontend.vercel.app)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
        },
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw createHttpError('Quá thời gian tải thông tin xem trước liên kết', 504);
      }
      throw createHttpError('Không thể kết nối tới liên kết này', 502);
    } finally {
      clearTimeout(timer);
    }

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers?.get?.('location');
      if (!location || hop === MAX_REDIRECTS) {
        throw createHttpError('Liên kết chuyển hướng quá nhiều lần', 400);
      }
      const nextUrl = new URL(location, currentUrl).toString();
      const validatedNext = await assertPublicHttpUrl(nextUrl, { lookupFn });
      currentUrl = validatedNext.toString();
      continue;
    }

    finalResponse = res;
    break;
  }

  if (!finalResponse || !finalResponse.ok) {
    throw createHttpError('Trang đích không trả về nội dung hợp lệ', 502);
  }

  const contentType = String(finalResponse.headers?.get?.('content-type') || '').toLowerCase();
  if (
    contentType &&
    !contentType.includes('text/html') &&
    !contentType.includes('application/xhtml')
  ) {
    const host = new URL(currentUrl).hostname.replace(/^www\./, '');
    return {
      url: currentUrl,
      title: host,
      description: '',
      image: '',
      siteName: host,
    };
  }

  const html = await readBoundedHtml(finalResponse);
  const preview = parseOpenGraphHtml(html, currentUrl);

  if (previewCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey) previewCache.delete(oldestKey);
  }
  previewCache.set(cacheKey, {
    data: preview,
    expiresAt: Date.now() + PREVIEW_CACHE_TTL_MS,
  });

  return preview;
};

const sanitizeLinkPreviewInput = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const rawUrl = typeof raw.url === 'string' ? raw.url.trim() : '';
  if (!rawUrl || !/^https?:\/\/.+/i.test(rawUrl)) return null;
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 180) : '';
  const description =
    typeof raw.description === 'string' ? raw.description.trim().slice(0, 320) : '';
  const rawImage = typeof raw.image === 'string' ? raw.image.trim() : '';
  const image = /^https?:\/\/.+/i.test(rawImage) ? rawImage.slice(0, 1000) : '';
  const siteName = typeof raw.siteName === 'string' ? raw.siteName.trim().slice(0, 80) : '';
  if (!title && !description && !image) return null;
  return {
    url: rawUrl.slice(0, 1000),
    title: title || siteName || rawUrl.slice(0, 100),
    description,
    image,
    siteName,
  };
};

const clearLinkPreviewCache = () => {
  previewCache.clear();
};

module.exports = {
  isPrivateOrReservedIp,
  assertPublicHttpUrl,
  parseOpenGraphHtml,
  fetchLinkPreview,
  sanitizeLinkPreviewInput,
  clearLinkPreviewCache,
};
