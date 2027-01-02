# ✅ JioSaavn Scraper Setup Complete!

## 🎉 Success! Your JioSaavn scraper is now running!

### What's Working:

✅ **Redis Connection**: Successfully connected to Redis Cloud
✅ **Web Scraper**: Scraping JioSaavn website for:

- 20 New Releases/Trending items (with images)
- 9 Top Charts (with images)
- 20 Top Playlists (with IDs, images, and follower counts)
- 20 Top Artists (with images)

✅ **Cron Job**: Running every 6 hours (00:00, 06:00, 12:00, 18:00)
✅ **REST API**: All endpoints operational
✅ **Data Storage**: All data cached in Redis (no TTL - persists until next update)

### 📡 Available API Endpoints:

All running on `http://localhost:8080`:

```bash
# Get all scraped data
curl http://localhost:8080/api/jiosaavn

# Get new releases/trending
curl http://localhost:8080/api/jiosaavn/new-releases

# Get top charts
curl http://localhost:8080/api/jiosaavn/top-charts

# Get top playlists (with IDs for saavn.sumit.co)
curl http://localhost:8080/api/jiosaavn/top-playlists

# Get top artists
curl http://localhost:8080/api/jiosaavn/top-artists

# Get last scraping timestamp
curl http://localhost:8080/api/jiosaavn/last-scraped

# Home page shelves for a language (default: hindi)
curl "http://localhost:8080/api/jiosaavn/homepage?language=punjabi"

# What people are searching for now
curl http://localhost:8080/api/jiosaavn/top-searches

# Lyrics, with a time for each line, and each word, when available (404 if there are none)
curl http://localhost:8080/api/jiosaavn/songs/aRZbUYD7/lyrics

# Songs to play next (empty list when JioSaavn has none)
curl http://localhost:8080/api/jiosaavn/songs/aRZbUYD7/similar
```

Home languages: hindi, english, punjabi, tamil, telugu, marathi, gujarati, bengali, kannada, bhojpuri, malayalam, urdu, haryanvi, rajasthani, odia, assamese.

### 🗄️ How the newer endpoints stay fast and available

Home, top searches, lyrics and similar songs are fetched on demand and cached in Redis. A stale copy is returned at once and refreshed in the background, and the last good copy is kept for 30 days if JioSaavn or LRCLIB is down. Lyrics come from [LRCLIB](https://lrclib.net) first, then JioSaavn. Word times are only used when LRCLIB has them for the same recording: within 1 second of the song's length, and in step with its other timed lyrics. A line with an empty `text` marks where the singing stops.

On Render, requests are limited per visitor using Cloudflare's `CF-Connecting-IP` header.

### 🔗 Using Playlist IDs with saavn.sumit.co

Example workflow:

1. Get playlist IDs from your API:

```bash
curl http://localhost:8080/api/jiosaavn/top-playlists
```

2. Use the ID with the external API:

```bash
# Example with a real ID from the response
curl https://saavn.sumit.co/api/playlists?id=waNcnezc7nIrZqI-DFN-4Q__
```

### 📊 Sample Responses:

**Playlists:**

```json
{
  "success": true,
  "data": [
    {
      "id": "1219706044",
      "title": "Chartbusters 2024 - Hindi",
      "url": "https://www.jiosaavn.com/featured/chartbusters-2024-hindi/waNcnezc7nIrZqI-DFN-4Q__",
      "image": "https://c.saavncdn.com/editorial/Chartbusters2024Hindi_20241205112745_500x500.jpg",
      "subtitle": "",
      "followers": "36.2K Followers"
    }
  ]
}
```

**Artists:**

```json
{
  "success": true,
  "data": [
    {
      "id": "459320",
      "name": "Arijit Singh",
      "url": "https://www.jiosaavn.com/artist/arijit-singh-songs/LlRWpHzy3Hk_",
      "image": "https://c.saavncdn.com/artists/Arijit_Singh_004_20241118063717_500x500.jpg",
      "fans": ""
    }
  ]
}
```

**New Releases:**

```json
{
  "success": true,
  "data": [
    {
      "id": "69267665",
      "title": "Ek Deewane Ki Deewaniyat",
      "url": "https://www.jiosaavn.com/album/ek-deewane-ki-deewaniyat/S5P6rg88ZDI_",
      "image": "https://c.saavncdn.com/458/Ek-Deewane-Ki-Deewaniyat-Hindi-2025-20251028193335-150x150.jpg",
      "subtitle": ""
    }
  ]
}
```

### ⚙️ Configuration

Your Redis configuration (from .env):

- **Host**: redis-14831.c301.ap-south-1-1.ec2.cloud.redislabs.com
- **Port**: 14831
- **Database**: 0
- **Connection**: ✅ Successful

### 🔄 Cron Schedule

The scraper runs automatically:

- **Schedule**: Every 6 hours
- **Times**: 00:00, 06:00, 12:00, 18:00
- **Initial Run**: Immediately on server startup
- **Cron Expression**: `0 */6 * * *`

### 📁 Project Structure

```
src/
├── controllers/
│   ├── jiosaavn.controller.ts    # Scraped lists
│   └── listening.controller.ts   # Home, top searches, lyrics, similar songs
├── services/
│   ├── home.service.ts           # Home by language, top searches
│   ├── jiosaavn.client.ts        # JioSaavn JSON API
│   ├── jiosaavn.scraper.ts       # Web scraping logic
│   └── song.service.ts           # Lyrics and similar songs
├── routes/
│   └── jiosaavn.routes.ts        # API route definitions
├── jobs/
│   └── jiosaavn.cron.ts          # Cron job scheduler
├── utils/
│   ├── cache.util.ts             # Cache that falls back to the last good copy
│   ├── redis.util.ts             # Redis client
│   └── logger.util.ts            # Logger utility
├── index.ts                       # Express app setup
└── server.ts                      # Server initialization
```

### 🚀 Server Commands

```bash
# Start development server (with auto-reload)
pnpm start:dev

# Build for production
pnpm build

# Start production server
pnpm start:prod

# Run tests
pnpm test
```

### 📝 Notes

- Data is stored in Redis **without TTL** - persists until next successful scrape
- If a cron job fails, old data remains available instead of returning nothing
- Scraper extracts data from `window.__INITIAL_DATA__` embedded JSON
- All images are high-quality URLs from JioSaavn's CDN
- Scraper includes automatic retry logic for failed requests
- All passwords are masked in logs for security
- Deduplication ensures no duplicate items in responses
- Results are limited to top 20 items per category
- Follower counts are included for playlists

### 🛠️ Troubleshooting

If you encounter issues:

1. **Check Redis connection**: Verify your Redis Cloud credentials in `.env`
2. **Check scraper logs**: Look for any error messages in the console
3. **Verify endpoints**: Use `curl` to test API endpoints
4. **Check Redis data**: Use redis-cli or Redis GUI to inspect stored data

### 📚 Documentation

See [JIOSAAVN_SCRAPER_GUIDE.md](JIOSAAVN_SCRAPER_GUIDE.md) for detailed documentation.

---

**Status**: ✅ All systems operational!
**Last Updated**: 2026-01-03
