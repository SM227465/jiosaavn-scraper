import { Router } from 'express';
import { jioSaavnController } from '../controllers/jiosaavn.controller';
import { homePage, lyrics, requireSongId, similarSongs, topSearches } from '../controllers/listening.controller';

const router: Router = Router();

// GET /api/jiosaavn - Get all scraped data
router.get('/', jioSaavnController.getAll.bind(jioSaavnController));

// GET /api/jiosaavn/new-releases - Get new releases
router.get('/new-releases', jioSaavnController.getNewReleases.bind(jioSaavnController));

// GET /api/jiosaavn/top-charts - Get top charts
router.get('/top-charts', jioSaavnController.getTopCharts.bind(jioSaavnController));

// GET /api/jiosaavn/top-playlists - Get top playlists (IDs for saavn.sumit.co API)
router.get('/top-playlists', jioSaavnController.getTopPlaylists.bind(jioSaavnController));

// GET /api/jiosaavn/top-artists - Get top artists
router.get('/top-artists', jioSaavnController.getTopArtists.bind(jioSaavnController));

// GET /api/jiosaavn/last-scraped - Get last scraping timestamp
router.get('/last-scraped', jioSaavnController.getLastScraped.bind(jioSaavnController));

// GET /api/jiosaavn/homepage?language=hindi - Get homepage data with all modules
router.get('/homepage', homePage);

// GET /api/jiosaavn/top-searches - What people are searching for now
router.get('/top-searches', topSearches);

// GET /api/jiosaavn/songs/:id/lyrics - Lyrics, time-synced when available
router.get('/songs/:id/lyrics', requireSongId, lyrics);

// GET /api/jiosaavn/songs/:id/similar - Songs to play next (IDs for saavn.sumit.co API)
router.get('/songs/:id/similar', requireSongId, similarSongs);

export { router as jioSaavnRouter };
