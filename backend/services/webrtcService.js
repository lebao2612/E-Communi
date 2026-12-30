const twilio = require('twilio');
const logger = require('../utils/logger');

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

const ICE_CACHE_TTL_MS = 15 * 60 * 1000; // 15 phút (Twilio NTS token hợp lệ 24h)
const TWILIO_FETCH_TIMEOUT_MS = 4500;

let cachedIceServers = null;
let cachedAt = 0;
let inFlightFetch = null;

const fetchFromTwilioWithTimeout = async (accountSid, authToken) => {
  const client = twilio(accountSid, authToken);
  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Twilio ICE request timed out')), TWILIO_FETCH_TIMEOUT_MS);
  });

  const token = await Promise.race([client.tokens.create(), timeoutPromise]);
  if (Array.isArray(token?.iceServers) && token.iceServers.length > 0) {
    return token.iceServers;
  }
  return null;
};

const getIceServers = async () => {
  const now = Date.now();
  if (cachedIceServers && now - cachedAt < ICE_CACHE_TTL_MS) {
    return { iceServers: cachedIceServers, source: 'twilio-cache' };
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;

  if (!accountSid || !authToken) {
    return { iceServers: DEFAULT_ICE_SERVERS, source: 'default-stun' };
  }

  try {
    if (!inFlightFetch) {
      inFlightFetch = fetchFromTwilioWithTimeout(accountSid, authToken).finally(() => {
        inFlightFetch = null;
      });
    }

    const iceServers = await inFlightFetch;
    if (iceServers && iceServers.length > 0) {
      cachedIceServers = iceServers;
      cachedAt = Date.now();
      return { iceServers, source: 'twilio' };
    }
  } catch (error) {
    logger.warn(
      { err: error.message },
      '[WebRTC] Twilio ICE unavailable, falling back to default STUN'
    );
  }

  return { iceServers: DEFAULT_ICE_SERVERS, source: 'default-stun' };
};

module.exports = {
  getIceServers,
  DEFAULT_ICE_SERVERS,
};
