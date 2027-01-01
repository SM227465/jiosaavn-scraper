import type { RequestHandler } from 'express';
import { getHomePage, getTopSearches } from '../services/home.service';
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGES } from '../services/jiosaavn.client';
import { getLyrics, getSimilarSongs } from '../services/song.service';
import logger from '../utils/logger.util';

/** Sends the result, or a 502 when JioSaavn fails and there is no cached copy to fall back on. */
const send =
  (load: (...args: Parameters<RequestHandler>) => Promise<unknown>, maxAgeSeconds: number): RequestHandler =>
  async (req, res, next) => {
    try {
      const data = await load(req, res, next);
      if (res.headersSent) return;
      res.set('Cache-Control', `public, max-age=${maxAgeSeconds}`).json({ success: true, data });
    } catch (error) {
      logger.error(`${req.originalUrl} failed: ${error instanceof Error ? error.message : error}`);
      res.status(502).json({ success: false, message: 'The music service is not responding. Try again soon.' });
    }
  };

export const requireSongId: RequestHandler = (req, res, next) => {
  if (/^[\w-]{4,20}$/.test(String(req.params.id))) return next();
  res.status(400).json({ success: false, message: 'Invalid song ID' });
};

export const homePage: RequestHandler = (req, res, next) => {
  const language = req.query.language ?? DEFAULT_LANGUAGE;
  if (!isLanguage(language)) {
    res.status(400).json({ success: false, message: `language must be one of: ${LANGUAGES.join(', ')}` });
    return;
  }
  return send(() => getHomePage(language), 300)(req, res, next);
};

export const topSearches: RequestHandler = send(() => getTopSearches(), 300);

export const similarSongs: RequestHandler = send((req) => getSimilarSongs(String(req.params.id)), 300);

export const lyrics: RequestHandler = send(async (req, res) => {
  const found = await getLyrics(String(req.params.id));
  if (!found) res.status(404).json({ success: false, message: 'No lyrics for this song' });
  return found;
}, 3600);
