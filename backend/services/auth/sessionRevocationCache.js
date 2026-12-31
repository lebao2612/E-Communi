const REVOKED_SESSION_TTL_MS = 16 * 60 * 1000; // Slightly longer than 15m Access Token lifetime

const revokedSessions = new Map();

const pruneExpiredEntries = (now = Date.now()) => {
  if (revokedSessions.size < 200) return;
  for (const [sid, expiresAt] of revokedSessions.entries()) {
    if (expiresAt <= now) {
      revokedSessions.delete(sid);
    }
  }
};

const markSessionRevoked = (sessionId) => {
  if (!sessionId) return;
  const now = Date.now();
  pruneExpiredEntries(now);
  revokedSessions.set(String(sessionId), now + REVOKED_SESSION_TTL_MS);
};

const markSessionsRevoked = (sessionIds = []) => {
  if (!Array.isArray(sessionIds)) return;
  sessionIds.forEach((sid) => markSessionRevoked(sid));
};

const isSessionRevoked = (sessionId) => {
  if (!sessionId) return false;
  const key = String(sessionId);
  const expiresAt = revokedSessions.get(key);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    revokedSessions.delete(key);
    return false;
  }
  return true;
};

const clearRevokedSessionsCache = () => {
  revokedSessions.clear();
};

module.exports = {
  markSessionRevoked,
  markSessionsRevoked,
  isSessionRevoked,
  clearRevokedSessionsCache,
};
