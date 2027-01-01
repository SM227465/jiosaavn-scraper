import { cached } from '../utils/cache.util';

const store = new Map<string, string>();
const redis = {
  get: vi.fn(async (key: string) => store.get(key) ?? null),
  set: vi.fn(async (key: string, value: string) => void store.set(key, value)),
};
vi.mock('../utils/redis.util', () => ({ redisClient: () => redis }));
vi.mock('../utils/logger.util', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const flush = () => new Promise((resolve) => setTimeout(resolve, 5));
const stale = (data: unknown) => JSON.stringify({ freshUntil: Date.now() - 1000, data });

describe('cached', () => {
  beforeEach(() => store.clear());

  it('loads once, then serves from the cache', async () => {
    const load = vi.fn(async () => ({ data: 'a', freshForSeconds: 60 }));
    expect(await cached({ key: 'once', load })).toBe('a');
    expect(await cached({ key: 'once', load })).toBe('a');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('shares one load between simultaneous requests', async () => {
    const load = vi.fn(async () => { await flush(); return { data: 'a', freshForSeconds: 60 }; });
    expect(await Promise.all([cached({ key: 'shared', load }), cached({ key: 'shared', load })])).toEqual(['a', 'a']);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('serves stale data at once and refreshes behind it', async () => {
    store.set('swr', stale('old'));
    const load = async () => ({ data: 'new', freshForSeconds: 60 });
    expect(await cached({ key: 'swr', load })).toBe('old');
    await flush();
    expect(await cached({ key: 'swr', load })).toBe('new');
  });

  it('keeps the last good copy when a refresh fails, without retrying on every request', async () => {
    store.set('down', stale('good'));
    const load = vi.fn(async () => { throw new Error('upstream down'); });
    expect(await cached({ key: 'down', load })).toBe('good');
    await flush();
    expect(await cached({ key: 'down', load })).toBe('good');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('remembers a null result', async () => {
    const load = vi.fn(async () => ({ data: null, freshForSeconds: 60 }));
    await cached({ key: 'null', load });
    expect(await cached({ key: 'null', load })).toBeNull();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('still answers when Redis is down', async () => {
    redis.get.mockRejectedValueOnce(new Error('closed'));
    redis.set.mockRejectedValueOnce(new Error('closed'));
    expect(await cached({ key: 'noredis', load: async () => ({ data: 'live', freshForSeconds: 60 }) })).toBe('live');
  });
});
