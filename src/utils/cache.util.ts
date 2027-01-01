import logger from './logger.util';
import { redisClient } from './redis.util';

interface Entry<T> {
  freshUntil: number;
  data: T;
}

interface CacheOptions<T> {
  key: string;
  /** Returns the data and how long it stays fresh. Must throw when upstream fails, so good data is never replaced. */
  load: () => Promise<{ data: T; freshForSeconds: number }>;
}

// Stale data is still served for this long when JioSaavn or LRCLIB is down.
const KEEP_SECONDS = 30 * 24 * 60 * 60;
const RETRY_AFTER_FAILURE_MS = 60_000;

const inFlight = new Map<string, Promise<unknown>>();
const retryAfter = new Map<string, number>();

async function read<T>(key: string): Promise<Entry<T> | null> {
  try {
    const raw = await redisClient().get(key);
    return raw ? (JSON.parse(raw) as Entry<T>) : null;
  } catch (error) {
    logger.warn(`Cache read failed for ${key}: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

function refresh<T>({ key, load }: CacheOptions<T>): Promise<T> {
  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) return running;

  const task = (async () => {
    try {
      const { data, freshForSeconds } = await load();
      const entry: Entry<T> = { freshUntil: Date.now() + freshForSeconds * 1000, data };
      await redisClient()
        .set(key, JSON.stringify(entry), { EX: freshForSeconds + KEEP_SECONDS })
        .catch((error: Error) => logger.warn(`Cache write failed for ${key}: ${error.message}`));
      retryAfter.delete(key);
      return data;
    } catch (error) {
      retryAfter.set(key, Date.now() + RETRY_AFTER_FAILURE_MS);
      throw error;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, task);
  return task;
}

/** Serves cached data at once. Stale data is returned immediately and refreshed in the background. */
export async function cached<T>(options: CacheOptions<T>): Promise<T> {
  const entry = await read<T>(options.key);
  if (!entry) return refresh(options);

  const isStale = Date.now() > entry.freshUntil;
  if (isStale && Date.now() > (retryAfter.get(options.key) ?? 0)) {
    refresh(options).catch((error: Error) => logger.error(`Refresh failed for ${options.key}, serving the last good copy: ${error.message}`));
  }
  return entry.data;
}
