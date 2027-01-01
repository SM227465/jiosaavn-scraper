import { cached } from '../utils/cache.util';
import { callJioSaavn, type Language } from './jiosaavn.client';
import { mapItem, type ModuleItem, type RawItem } from './mapItem';

export interface HomePageModule {
  key: string;
  title: string;
  subtitle?: string;
  items: ModuleItem[];
}

export interface HomePageData {
  trendingNow: ModuleItem[];
  topCharts: ModuleItem[];
  newReleases: ModuleItem[];
  editorialPicks: ModuleItem[];
  trendingPodcasts: ModuleItem[];
  freshHits: ModuleItem[];
  topGenresMoods: ModuleItem[];
  bestOf90s: ModuleItem[];
  newReleasesPop: ModuleItem[];
  allModules: HomePageModule[];
}

interface LaunchData {
  modules?: Record<string, { source?: string; title?: string; subtitle?: string; position?: number }>;
  [source: string]: unknown;
}

const ONE_HOUR = 60 * 60;
const MAX_ITEMS = 20;
// "What's hot in <city>" follows this server's location, not the listener's.
const SKIPPED_MODULES = new Set(['city_mod']);

// Promo modules have opaque keys such as "promo:vx:data:68", so they are matched by title.
const SECTIONS: [Exclude<keyof HomePageData, 'allModules'>, (key: string, title: string) => boolean][] = [
  ['trendingNow', (key) => key === 'new_trending'],
  ['topCharts', (key) => key === 'charts'],
  ['newReleases', (key) => key === 'new_albums'],
  ['editorialPicks', (key) => key === 'top_playlists'],
  ['trendingPodcasts', (_, title) => title.includes('podcast')],
  ['freshHits', (_, title) => title.includes('fresh')],
  ['topGenresMoods', (_, title) => title.includes('genre') || title.includes('mood')],
  ['bestOf90s', (_, title) => title.includes('90')],
  ['newReleasesPop', (_, title) => title.includes('new releases pop')],
];

export function buildHomePage(launch: LaunchData): HomePageData {
  const home: HomePageData = {
    trendingNow: [], topCharts: [], newReleases: [], editorialPicks: [], trendingPodcasts: [],
    freshHits: [], topGenresMoods: [], bestOf90s: [], newReleasesPop: [], allModules: [],
  };

  const modules = Object.entries(launch.modules ?? {}).sort(([, a], [, b]) => (a.position ?? 0) - (b.position ?? 0));
  for (const [name, module] of modules) {
    const key = module.source ?? name;
    const raw = launch[key];
    if (SKIPPED_MODULES.has(key) || !Array.isArray(raw)) continue;

    // Artist stations carry the artist's ID, so they can open the artist's page.
    const isArtists = key === 'artist_recos';
    const items = (raw as RawItem[])
      .map((item) => mapItem(isArtists ? { ...item, type: 'artist', subtitle: '' } : item))
      .filter((item): item is ModuleItem => item !== null)
      .slice(0, MAX_ITEMS);
    if (items.length === 0) continue;

    const title = isArtists ? 'Popular artists' : module.title || key;
    home.allModules.push({ key, title, subtitle: module.subtitle ?? '', items });
    const section = SECTIONS.find(([, matches]) => matches(key, title.toLowerCase()));
    if (section) home[section[0]] = items;
  }
  return home;
}

export async function fetchHomePage(language: Language): Promise<HomePageData> {
  const home = buildHomePage(await callJioSaavn<LaunchData>('webapi.getLaunchData', { language }));
  if (home.allModules.length === 0) throw new Error(`JioSaavn returned an empty home page for ${language}`);
  return home;
}

export const getHomePage = (language: Language) =>
  cached({
    key: `jiosaavn:home:${language}`,
    load: async () => ({ data: await fetchHomePage(language), freshForSeconds: ONE_HOUR }),
  });

export const getTopSearches = () =>
  cached({
    key: 'jiosaavn:topSearches',
    load: async () => {
      const raw = await callJioSaavn<RawItem[]>('content.getTopSearches');
      const items = (Array.isArray(raw) ? raw : []).map(mapItem).filter((item): item is ModuleItem => item !== null);
      if (items.length === 0) throw new Error('JioSaavn returned no top searches');
      return { data: items, freshForSeconds: ONE_HOUR };
    },
  });
