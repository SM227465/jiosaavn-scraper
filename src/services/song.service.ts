import axios from 'axios';
import { cached } from '../utils/cache.util';
import logger from '../utils/logger.util';
import { callJioSaavn, isLanguage } from './jiosaavn.client';
import { artistNames, mapItem, type ModuleItem, type RawItem } from './mapItem';

const HOUR = 60 * 60;
const DAY = 24 * HOUR;
const SIMILAR_COUNT = 20;
const LRCLIB_URL = 'https://lrclib.net/api/search';
/** Recordings further apart than this are a different version, so their timings would drift. */
const MAX_DURATION_GAP = 4;

export interface LyricLine {
  /** Seconds from the start of the song. */
  time: number;
  text: string;
}

export interface Lyrics {
  lyrics: string;
  /** Null when only plain text is available. */
  synced: LyricLine[] | null;
  copyright: string;
  source: 'LRCLIB' | 'JioSaavn';
}

export interface LrclibTrack {
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const ENTITIES: Record<string, string> = { '&quot;': '"', '&amp;': '&', '&#039;': "'", '&#39;': "'", '&lt;': '<', '&gt;': '>' };
const decode = (text: string) => text.replace(/&(?:quot|amp|#0?39|lt|gt);/g, (entity) => ENTITIES[entity] ?? entity);

/** "Satya Hai (From "Golmaal 5")" -> "Satya Hai" */
export const searchTitle = (title: string) =>
  decode(title).replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '').trim() || decode(title);

export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const row of lrc.split('\n')) {
    const stamps = [...row.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    const text = row.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim();
    for (const [, minutes, seconds] of stamps) lines.push({ time: Number(minutes) * 60 + Number(seconds), text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

// JioSaavn writes Indian lyrics in Latin letters, so the same is preferred here when there is a choice.
const isLatin = (text: string) => !/[\u0600-\u06FF\u0900-\u0DFF]/.test(text);

export function pickTrack(tracks: LrclibTrack[], duration: number): LrclibTrack | undefined {
  const score = (track: LrclibTrack) =>
    (track.syncedLyrics ? 100 : 0) + (isLatin(track.syncedLyrics || track.plainLyrics || '') ? 10 : 0) - Math.abs((track.duration ?? 0) - duration);
  return tracks
    .filter((track) => !track.instrumental && (track.syncedLyrics || track.plainLyrics))
    .filter((track) => Math.abs((track.duration ?? 0) - duration) <= MAX_DURATION_GAP)
    .sort((a, b) => score(b) - score(a))[0];
}

async function searchLrclib(title: string, artist: string): Promise<LrclibTrack[]> {
  const request = () =>
    axios.get<LrclibTrack[]>(LRCLIB_URL, {
      params: { track_name: title, artist_name: artist },
      headers: { 'User-Agent': 'lyrics-proxy/1.0' },
      timeout: 6000,
    });
  // LRCLIB drops the odd request under load, so one retry is worth the wait.
  const { data } = await request().catch(() => request());
  return Array.isArray(data) ? data : [];
}

async function findOnLrclib(title: string, artists: string[], duration: number) {
  // The first credit is often the composer, while LRCLIB files songs under the singer.
  for (const artist of artists.slice(0, 2)) {
    const match = pickTrack(await searchLrclib(title, artist), duration);
    if (match) return match;
  }
  return undefined;
}

async function fetchSong(id: string): Promise<RawItem | null> {
  const { songs } = await callJioSaavn<{ songs?: RawItem[] }>('song.getDetails', { params: { pids: id } });
  return songs?.[0] ?? null;
}

async function loadLyrics(id: string): Promise<{ data: Lyrics | null; freshForSeconds: number }> {
  const song = await fetchSong(id);
  if (!song?.title) return { data: null, freshForSeconds: DAY };

  let lrclibFailed = false;
  const track = await findOnLrclib(searchTitle(song.title), artistNames(song).map(decode), Number(song.more_info?.duration) || 0).catch((error: Error) => {
    logger.warn(`LRCLIB lookup failed for ${id}: ${error.message}`);
    lrclibFailed = true;
    return undefined;
  });

  const synced = track?.syncedLyrics ? parseLrc(track.syncedLyrics) : [];
  if (track && synced.length > 0) {
    const lyrics = track.plainLyrics || synced.map((line) => line.text).join('\n');
    return { data: { lyrics, synced, copyright: '', source: 'LRCLIB' }, freshForSeconds: 30 * DAY };
  }

  // Check again soon if the better source was only unreachable.
  const freshForSeconds = lrclibFailed ? HOUR : 7 * DAY;
  if (song.more_info?.has_lyrics === 'true') {
    const found = await callJioSaavn<{ lyrics?: string; lyrics_copyright?: string }>('lyrics.getLyrics', { params: { lyrics_id: id } });
    if (found.lyrics) {
      const lyrics = decode(found.lyrics.replace(/<br\s*\/?>/gi, '\n'));
      const copyright = decode((found.lyrics_copyright ?? '').replace(/<[^>]+>/g, ' ')).trim();
      return { data: { lyrics, synced: null, copyright, source: 'JioSaavn' }, freshForSeconds };
    }
  }
  if (track?.plainLyrics) return { data: { lyrics: track.plainLyrics, synced: null, copyright: '', source: 'LRCLIB' }, freshForSeconds };
  if (lrclibFailed) throw new Error('Lyrics source is unavailable');
  return { data: null, freshForSeconds: DAY };
}

/** Null when neither source has lyrics for the song. */
export const getLyrics = (id: string) => cached<Lyrics | null>({ key: `jiosaavn:lyrics:${id}`, load: () => loadLyrics(id) });

/** Songs JioSaavn's radio plays after this one. Empty when it has no station for it. */
export const getSimilarSongs = (id: string) =>
  cached<ModuleItem[]>({
    key: `jiosaavn:similar:${id}`,
    load: async () => {
      const language = (await fetchSong(id))?.language;
      const options = { client: 'android', language: isLanguage(language) ? language : undefined } as const;
      const station = await callJioSaavn<{ stationid?: string }>('webradio.createEntityStation', {
        ...options,
        params: { entity_id: JSON.stringify([id]), entity_type: 'queue' },
      });
      if (!station.stationid) return { data: [], freshForSeconds: HOUR };

      const tracks = await callJioSaavn<Record<string, { song?: RawItem } | string>>('webradio.getSong', {
        ...options,
        params: { stationid: station.stationid, k: SIMILAR_COUNT },
      }).catch((error: Error) => {
        if (error.message.includes('No new song found')) return {};
        throw error;
      });
      const songs = Object.values(tracks)
        .map((track) => (typeof track === 'object' && track.song ? mapItem(track.song) : null))
        .filter((song): song is ModuleItem => song !== null && song.id !== id);
      return { data: songs, freshForSeconds: songs.length > 0 ? 6 * HOUR : HOUR };
    },
  });
