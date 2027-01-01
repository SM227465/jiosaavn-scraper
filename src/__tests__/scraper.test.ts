import { JioSaavnScraper } from '../services/jiosaavn.scraper';

const store = new Map<string, string>();
vi.mock('../utils/redis.util', () => ({
  redisClient: () => ({ get: async (key: string) => store.get(key) ?? null, set: async (key: string, value: string) => void store.set(key, value) }),
}));
vi.mock('../utils/logger.util', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const item = { id: 'abc12', title: 'New', url: 'https://example.com' };
const scrape = { newReleases: [item], topCharts: [], topPlaylists: [], topArtists: [], homePage: null, scrapedAt: 'now' };

describe('scrapeAndStore', () => {
  beforeEach(() => store.clear());

  it('keeps stored data when part of a scrape comes back empty', async () => {
    store.set('jiosaavn:topCharts', JSON.stringify([{ ...item, title: 'Good chart' }]));
    store.set('jiosaavn:homePage', JSON.stringify({ allModules: ['good'] }));
    const scraper = new JioSaavnScraper();
    vi.spyOn(scraper, 'scrapeAll').mockResolvedValue(scrape);
    await scraper.scrapeAndStore();

    expect(JSON.parse(store.get('jiosaavn:topCharts')!)[0].title).toBe('Good chart');
    const all = JSON.parse(store.get('jiosaavn:all')!);
    expect(all.homePage).toEqual({ allModules: ['good'] });
    expect(all.newReleases[0].title).toBe('New');
  });

  it('changes nothing when the whole scrape fails', async () => {
    store.set('jiosaavn:lastScraped', 'before');
    const scraper = new JioSaavnScraper();
    vi.spyOn(scraper, 'scrapeAll').mockResolvedValue({ ...scrape, newReleases: [] });
    await expect(scraper.scrapeAndStore()).rejects.toThrow('empty');
    expect(store.get('jiosaavn:lastScraped')).toBe('before');
  });
});
