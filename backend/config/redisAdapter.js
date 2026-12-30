const { createClient } = require('redis');
const { createAdapter } = require('@socket.io/redis-adapter');
const logger = require('../utils/logger');

const DEFAULT_CONNECT_TIMEOUT_MS = 5000;

const safeQuitClient = async (client) => {
    if (!client) return;
    try {
        if (typeof client.quit === 'function') {
            await client.quit();
        } else if (typeof client.disconnect === 'function') {
            await client.disconnect();
        }
    } catch {
        try {
            if (typeof client.disconnect === 'function') {
                await client.disconnect();
            }
        } catch {
            // Ignore cleanup errors during shutdown/fallback
        }
    }
};

/**
 * Attach @socket.io/redis-adapter when REDIS_URL is configured.
 * Gracefully falls back to Socket.IO's built-in in-memory adapter when
 * REDIS_URL is unset or Redis is unreachable (safe for local dev & single-instance Render Free).
 */
const attachRedisAdapter = async (
    io,
    {
        redisUrl = process.env.REDIS_URL,
        createClientFn = createClient,
        createAdapterFn = createAdapter,
    } = {}
) => {
    const normalizedUrl = typeof redisUrl === 'string' ? redisUrl.trim() : '';

    if (!normalizedUrl) {
        logger.info('[Socket.IO] REDIS_URL not configured — using default in-memory adapter');
        return {
            enabled: false,
            mode: 'memory',
            close: async () => {},
        };
    }

    let pubClient = null;
    let subClient = null;

    try {
        pubClient = createClientFn({
            url: normalizedUrl,
            socket: {
                connectTimeout: DEFAULT_CONNECT_TIMEOUT_MS,
                reconnectStrategy: (retries) => {
                    if (retries > 10) {
                        return new Error('Redis reconnect limit reached');
                    }
                    return Math.min(retries * 200, 3000);
                },
            },
        });
        subClient = pubClient.duplicate();

        pubClient.on('error', (err) => {
            logger.error({ err: err.message }, '[Socket.IO Redis Pub] Client error');
        });
        subClient.on('error', (err) => {
            logger.error({ err: err.message }, '[Socket.IO Redis Sub] Client error');
        });

        await Promise.all([pubClient.connect(), subClient.connect()]);

        io.adapter(createAdapterFn(pubClient, subClient));
        logger.info('[Socket.IO] Redis Pub/Sub adapter connected and active');

        return {
            enabled: true,
            mode: 'redis',
            close: async () => {
                await Promise.allSettled([safeQuitClient(pubClient), safeQuitClient(subClient)]);
            },
        };
    } catch (err) {
        logger.warn(
            { err: err.message },
            '[Socket.IO] Failed to connect Redis adapter — falling back to in-memory adapter'
        );
        await Promise.allSettled([safeQuitClient(pubClient), safeQuitClient(subClient)]);

        return {
            enabled: false,
            mode: 'memory',
            close: async () => {},
        };
    }
};

module.exports = {
    attachRedisAdapter,
};
