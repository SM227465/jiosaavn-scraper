export interface ModuleItem {
  id: string;
  title: string;
  url: string;
  image?: string;
  subtitle?: string;
  type?: string;
  followers?: string;
}

export interface RawItem {
  id?: string;
  title?: string;
  subtitle?: string;
  type?: string;
  image?: string;
  perma_url?: string;
  language?: string;
  count?: number;
  more_info?: {
    follower_count?: string;
    duration?: string;
    album?: string;
    has_lyrics?: string;
    /** JioSaavn sends an empty array instead of an object when there are no artists. */
    artistMap?: { primary_artists?: RawArtist[]; artists?: RawArtist[] } | [];
  };
}

interface RawArtist {
  name?: string;
}

const MAX_ARTISTS = 3;

export function artistNames(item: RawItem): string[] {
  const map = item.more_info?.artistMap;
  if (!map || Array.isArray(map)) return [];
  const artists = map.primary_artists?.length ? map.primary_artists : (map.artists ?? []);
  return [...new Set(artists.map((artist) => artist.name?.trim()).filter((name): name is string => !!name))];
}

export const largeImage = (url?: string) => url?.replace(/^http:/, 'https:').replace(/(50x50|150x150)/, '500x500');

export function mapItem(item: RawItem): ModuleItem | null {
  if (!item.id || !item.title || !item.perma_url) return null;
  const artists = artistNames(item).slice(0, MAX_ARTISTS).join(', ');
  const isFollowerCount = /\b(followers|fans)$/i.test(item.subtitle ?? '');
  return {
    id: item.id,
    title: item.title,
    url: item.perma_url,
    image: largeImage(item.image),
    subtitle: artists || (isFollowerCount ? '' : item.subtitle) || (item.count ? `${item.count} songs` : ''),
    type: item.type,
    followers: isFollowerCount ? item.subtitle : undefined,
  };
}
