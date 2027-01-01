import type { AddressInfo } from 'node:net';
import type { Request } from 'express';
import { buildHomePage } from '../services/home.service';
import { mapItem } from '../services/mapItem';
import { parseLrc, pickTrack, searchTitle } from '../services/song.service';
import app, { clientKey } from '../server';

const url = 'https://www.jiosaavn.com/x';

describe('mapItem', () => {
  it('names the artists, which JioSaavn keeps outside the subtitle', () => {
    const item = mapItem({ id: '1', title: 'KING', subtitle: '', perma_url: url, image: 'http://c/a-150x150.jpg?b=1', more_info: { artistMap: { primary_artists: [], artists: [{ name: 'A' }, { name: 'B' }, { name: 'A' }] } } });
    expect(item).toMatchObject({ subtitle: 'A, B', image: 'https://c/a-500x500.jpg?b=1' });
  });

  it('separates follower counts from subtitles', () => {
    expect(mapItem({ id: '1', title: 'P', subtitle: '64.5K Followers', perma_url: url, more_info: { artistMap: [] } })).toMatchObject({ subtitle: '', followers: '64.5K Followers' });
  });

  it('drops items that cannot be opened', () => expect(mapItem({ id: '1', title: 'x' })).toBeNull());
});

describe('buildHomePage', () => {
  const raw = (id: string, type: string) => ({ id, title: id, type, perma_url: url });
  const home = buildHomePage({
    modules: {
      city_mod: { source: 'city_mod', title: "What's Hot In Singapore", position: 1 },
      'promo:1': { source: 'promo:1', title: 'Fresh Hits', position: 4 },
      artist_recos: { source: 'artist_recos', title: 'Recommended Artist Stations', position: 3 },
      new_trending: { source: 'new_trending', title: 'Trending Now', position: 2 },
      empty: { source: 'empty', title: 'Empty', position: 5 },
    },
    city_mod: [raw('c', 'playlist')], 'promo:1': [raw('f', 'playlist')], artist_recos: [raw('459320', 'radio_station')], new_trending: [raw('t', 'song')], empty: [],
  });

  it('orders shelves, and leaves out empty ones and the server city', () => {
    expect(home.allModules.map((module) => module.title)).toEqual(['Trending Now', 'Popular artists', 'Fresh Hits']);
  });
  it('fills sections whose keys are opaque', () => expect(home.freshHits).toHaveLength(1));
  it('turns artist stations into artists', () => expect(home.allModules[1]?.items[0]?.type).toBe('artist'));
});

describe('lyrics', () => {
  it('parses timestamps, including repeated ones', () => {
    expect(parseLrc('[ar:Someone]\n[00:09.44] one\n[01:02.5][00:20.00] two\n[00:13.40] ')).toEqual([
      { time: 9.44, text: 'one' }, { time: 13.4, text: '' }, { time: 20, text: 'two' }, { time: 62.5, text: 'two' },
    ]);
  });

  it('prefers synced, then Latin letters, and rejects other versions', () => {
    const plain = { duration: 200, plainLyrics: 'plain' };
    const hindi = { duration: 200, syncedLyrics: '[00:01.00] मुझको' };
    const latin = { duration: 202, syncedLyrics: '[00:01.00] mujhko' };
    expect(pickTrack([plain, hindi, latin], 200)).toBe(latin);
    expect(pickTrack([plain, hindi], 200)).toBe(hindi);
    expect(pickTrack([{ ...latin, duration: 240 }], 200)).toBeUndefined();
  });

  it('strips film credits from titles', () => {
    expect(searchTitle('Satya Hai (From &quot;Golmaal 5&quot;)')).toBe('Satya Hai');
    expect(searchTitle('Daddy Cool - KING Version')).toBe('Daddy Cool');
  });
});

describe('server', () => {
  const request = (ip: string, visitor?: string) => ({ ip, get: () => visitor }) as unknown as Request;
  afterEach(() => vi.unstubAllEnvs());

  it('counts each visitor separately on Render, and ignores the header elsewhere', () => {
    vi.stubEnv('RENDER', 'true');
    expect(clientKey(request('10.0.0.1', '1.1.1.1'))).not.toBe(clientKey(request('10.0.0.1', '2.2.2.2')));
    vi.stubEnv('RENDER', '');
    expect(clientKey(request('10.0.0.1', '1.1.1.1'))).toBe(clientKey(request('10.0.0.1', '2.2.2.2')));
  });

  it('rejects bad input', async () => {
    const server = app.listen(0);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/jiosaavn`;
    const status = async (path: string) => (await fetch(base + path)).status;
    expect(await Promise.all([status('/homepage?language=klingon'), status('/songs/a%20b/lyrics'), status('/songs/x/similar')])).toEqual([400, 400, 400]);
    server.close();
  });
});
