const mongoose = require('mongoose');
const User = require('../models/User');

const CACHE_TTL_MS = 30 * 1000;
const SUSPENDED_TTL_MS = 15 * 60 * 1000;

// userId -> { suspended: boolean, expiresAt: number }
const suspensionCache = new Map();

const markUserSuspended = (userId) => {
  if (!userId) return;
  suspensionCache.set(String(userId), {
    suspended: true,
    expiresAt: Date.now() + SUSPENDED_TTL_MS,
  });
};

const markUserActive = (userId) => {
  if (!userId) return;
  suspensionCache.set(String(userId), {
    suspended: false,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
};

const clearSuspensionCache = () => {
  suspensionCache.clear();
};

const isUserSuspended = async (userId) => {
  if (!userId) return false;
  const key = String(userId);
  const now = Date.now();
  const cached = suspensionCache.get(key);

  if (cached && cached.expiresAt > now) {
    return cached.suspended;
  }

  // Only query MongoDB when actively connected (safe for disconnected unit tests)
  if (mongoose.connection.readyState !== 1 || !mongoose.Types.ObjectId.isValid(key)) {
    return false;
  }

  try {
    const userDoc = await User.findById(key).select('isSuspended').lean();
    const suspended = Boolean(userDoc?.isSuspended);
    suspensionCache.set(key, {
      suspended,
      expiresAt: now + (suspended ? SUSPENDED_TTL_MS : CACHE_TTL_MS),
    });
    return suspended;
  } catch {
    return false;
  }
};

module.exports = {
  isUserSuspended,
  markUserSuspended,
  markUserActive,
  clearSuspensionCache,
};
