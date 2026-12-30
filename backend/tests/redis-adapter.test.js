const { attachRedisAdapter } = require('../config/redisAdapter');
const logger = require('../utils/logger');

describe('Socket.IO Redis Adapter (Task 8.3)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('falls back cleanly to in-memory adapter when REDIS_URL is not configured', async () => {
    const mockIo = { adapter: jest.fn() };
    const createClientFn = jest.fn();

    const result = await attachRedisAdapter(mockIo, {
      redisUrl: '',
      createClientFn,
    });

    expect(result.enabled).toBe(false);
    expect(result.mode).toBe('memory');
    expect(createClientFn).not.toHaveBeenCalled();
    expect(mockIo.adapter).not.toHaveBeenCalled();
    await expect(result.close()).resolves.toBeUndefined();
  });

  test('connects pub/sub clients and attaches Redis adapter when REDIS_URL is valid', async () => {
    const mockIo = { adapter: jest.fn() };
    const subClient = {
      on: jest.fn(),
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn().mockResolvedValue(undefined),
    };
    const pubClient = {
      on: jest.fn(),
      duplicate: jest.fn().mockReturnValue(subClient),
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn().mockResolvedValue(undefined),
    };
    const fakeAdapter = Symbol('redis-adapter');
    const createClientFn = jest.fn().mockReturnValue(pubClient);
    const createAdapterFn = jest.fn().mockReturnValue(fakeAdapter);

    const result = await attachRedisAdapter(mockIo, {
      redisUrl: 'rediss://default:secret@demo.upstash.io:6379',
      createClientFn,
      createAdapterFn,
    });

    expect(result.enabled).toBe(true);
    expect(result.mode).toBe('redis');
    expect(pubClient.connect).toHaveBeenCalledTimes(1);
    expect(subClient.connect).toHaveBeenCalledTimes(1);
    expect(createAdapterFn).toHaveBeenCalledWith(pubClient, subClient);
    expect(mockIo.adapter).toHaveBeenCalledWith(fakeAdapter);

    await result.close();
    expect(pubClient.quit).toHaveBeenCalledTimes(1);
    expect(subClient.quit).toHaveBeenCalledTimes(1);
  });

  test('gracefully falls back to in-memory adapter if Redis connection fails', async () => {
    const mockIo = { adapter: jest.fn() };
    const subClient = {
      on: jest.fn(),
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn().mockResolvedValue(undefined),
    };
    const pubClient = {
      on: jest.fn(),
      duplicate: jest.fn().mockReturnValue(subClient),
      connect: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      quit: jest.fn().mockResolvedValue(undefined),
    };
    const createClientFn = jest.fn().mockReturnValue(pubClient);

    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => {});

    const result = await attachRedisAdapter(mockIo, {
      redisUrl: 'redis://127.0.0.1:6379',
      createClientFn,
    });

    expect(result.enabled).toBe(false);
    expect(result.mode).toBe('memory');
    expect(mockIo.adapter).not.toHaveBeenCalled();
    expect(pubClient.quit).toHaveBeenCalledTimes(1);
    expect(subClient.quit).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalled();
  });
});
