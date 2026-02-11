import axios from 'axios';

// ========== CONFIG ==========
const API_BASE = '/api';
const TMDB_BASE = 'https://api.themoviedb.org/3';
const TMDB_KEY = import.meta.env.VITE_TMDB_API_KEY || '';
const TMDB_IMG = 'https://image.tmdb.org/t/p';

const api = axios.create({ baseURL: API_BASE, timeout: 30000 });
const tmdb = axios.create({
  baseURL: TMDB_BASE,
  timeout: 15000,
  params: { api_key: TMDB_KEY },
});

// ========== CACHE ==========
// Persistent cache backed by sessionStorage + in-memory for speed
const memCache = new Map();
const CACHE_TTL = 10 * 60 * 1000;       // 10 min default
const MANGA_CACHE_TTL = 30 * 60 * 1000; // 30 min for slow manga fetches

const _ssKey = (k) => `soora_cache:${k}`;

const cachedGet = async (key, fetcher, ttl = CACHE_TTL) => {
  const now = Date.now();

  // 1) In-memory hit
  const mem = memCache.get(key);
  if (mem && now - mem.ts < ttl) return mem.data;

  // 2) sessionStorage hit
  try {
    const raw = sessionStorage.getItem(_ssKey(key));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (now - parsed.ts < ttl) {
        memCache.set(key, parsed);
        return parsed.data;
      }
      sessionStorage.removeItem(_ssKey(key));
    }
  } catch { /* quota exceeded or parse error — ignore */ }

  // 3) Fetch fresh
  const data = await fetcher();
  const entry = { data, ts: now };
  memCache.set(key, entry);
  try { sessionStorage.setItem(_ssKey(key), JSON.stringify(entry)); } catch {}
  return data;
};

// ========== TMDB HELPERS ==========
export const tmdbImg = (path, size = 'w500') =>
  path ? `${TMDB_IMG}/${size}${path}` : null;

export const tmdbBackdrop = (path) =>
  path ? `${TMDB_IMG}/original${path}` : null;

export const hasTMDBKey = () => !!TMDB_KEY;

const normalizeTMDB = (item) => ({
  id: item.id,
  tmdbId: item.id,
  title: item.title || item.name || 'Unknown',
  image: tmdbImg(item.poster_path),
  cover: tmdbBackdrop(item.backdrop_path),
  releaseDate: item.release_date || item.first_air_date || '',
  rating: item.vote_average ? Math.round(item.vote_average * 10) : null,
  type:
    item.media_type === 'tv' || item.number_of_seasons || item.first_air_date
      ? 'TV Series'
      : 'Movie',
  mediaType:
    item.media_type ||
    (item.number_of_seasons || item.first_air_date ? 'tv' : 'movie'),
  overview: item.overview || '',
});

// ========== ANIME (AnimeKai — primary, HiAnime — fallback) ==========
export const searchAnime = (query, page = 1) =>
  cachedGet(`search:anime:${query}:${page}`, () =>
    api.get(`/anime/animekai/${encodeURIComponent(query)}`, { params: { page } })
  );

export const getAnimeInfo = (id) =>
  cachedGet(`anime:info:${id}`, () =>
    api.get('/anime/animekai/info', { params: { id } })
  );

// HiAnime info — used for malID/alID (embed fallback) and richer metadata
export const getHiAnimeInfo = (id) =>
  cachedGet(`hianime:info:${id}`, () =>
    api.get('/anime/hianime/info', { params: { id } })
  );

// Get available servers for an episode
export const getAnimeServers = (episodeId) =>
  api.get(`/anime/animekai/servers/${encodeURIComponent(episodeId)}`);

// Watch with auto-fallback: AnimeKai → HiAnime
export const watchAnimeEpisode = async (episodeId, server, category) => {
  try {
    const res = await api.get(`/anime/animekai/watch/${encodeURIComponent(episodeId)}`, {
      params: { server, category },
    });
    if (res.data?.sources?.length > 0) return res;
    throw new Error('No sources');
  } catch {
    // Fallback: try fetching from HiAnime by searching the anime title
    // episodeId format: "anime-slug-XXXX$ep=N$token=YYY"
    const slugMatch = episodeId.match(/^(.+?)(?:\$|$)/);
    if (!slugMatch) throw new Error('Stream unavailable');

    const slug = slugMatch[1];
    try {
      // Try HiAnime's search to find matching anime
      const searchRes = await api.get(`/anime/hianime/${encodeURIComponent(slug.replace(/-\w{2,5}$/, '').replace(/-/g, ' '))}`);
      const results = searchRes.data?.results || [];
      if (results.length === 0) throw new Error('No fallback');

      // Get info for the first match to find episodes
      const infoRes = await api.get('/anime/hianime/info', { params: { id: results[0].id } });
      const eps = infoRes.data?.episodes || [];

      // Try to match episode number
      const epMatch = episodeId.match(/\$ep=(\d+)/);
      const epNum = epMatch ? parseInt(epMatch[1]) : 1;
      const targetEp = eps.find(e => e.number === epNum) || eps[epNum - 1] || eps[0];

      if (!targetEp) throw new Error('No episode found');

      const watchRes = await api.get(`/anime/hianime/watch/${encodeURIComponent(targetEp.id)}`);
      if (watchRes.data?.sources?.length > 0) {
        watchRes.data._fallback = 'hianime';
        return watchRes;
      }
      throw new Error('HiAnime also failed');
    } catch {
      throw new Error('Stream unavailable on all providers');
    }
  }
};

export const getAnimeRecentEpisodes = (page = 1) =>
  cachedGet(`anime:recent:${page}`, () =>
    api.get('/anime/animekai/recent-episodes', { params: { page } })
  );

export const getAnimeSpotlight = () =>
  cachedGet('anime:spotlight', () => api.get('/anime/animekai/spotlight'));

export const getAnimeNewReleases = (page = 1) =>
  cachedGet(`anime:new:${page}`, () =>
    api.get('/anime/animekai/new-releases', { params: { page } })
  );

export const getAnimeLatestCompleted = (page = 1) =>
  cachedGet(`anime:completed:${page}`, () =>
    api.get('/anime/animekai/latest-completed', { params: { page } })
  );

// ========== MOVIES / TV (TMDB) ==========
export const searchMoviesTMDB = (query, page = 1) =>
  cachedGet(`tmdb:search:${query}:${page}`, async () => {
    const res = await tmdb.get('/search/multi', {
      params: { query, page, include_adult: false },
    });
    return {
      data: {
        results: res.data.results
          .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
          .map(normalizeTMDB),
        totalPages: res.data.total_pages,
      },
    };
  });

export const getMovieDetailsTMDB = (id) =>
  cachedGet(`tmdb:movie:${id}`, async () => {
    const res = await tmdb.get(`/movie/${id}`, {
      params: { append_to_response: 'credits,recommendations,similar,videos' },
    });
    return { data: res.data };
  });

export const getTVDetailsTMDB = (id) =>
  cachedGet(`tmdb:tv:${id}`, async () => {
    const res = await tmdb.get(`/tv/${id}`, {
      params: { append_to_response: 'credits,recommendations,similar,videos' },
    });
    return { data: res.data };
  });

export const getTVSeasonTMDB = (id, season) =>
  cachedGet(`tmdb:tv:${id}:s${season}`, async () => {
    const res = await tmdb.get(`/tv/${id}/season/${season}`);
    return { data: res.data };
  });

export const getTrendingTMDB = (type = 'all', time = 'week') =>
  cachedGet(`tmdb:trending:${type}:${time}`, async () => {
    const res = await tmdb.get(`/trending/${type}/${time}`);
    return {
      data: {
        results: res.data.results
          .filter((r) => r.media_type === 'movie' || r.media_type === 'tv')
          .map(normalizeTMDB),
      },
    };
  });

export const getPopularMovies = (page = 1) =>
  cachedGet(`tmdb:popular:movie:${page}`, async () => {
    const res = await tmdb.get('/movie/popular', { params: { page } });
    return {
      data: {
        results: res.data.results.map((r) =>
          normalizeTMDB({ ...r, media_type: 'movie' })
        ),
      },
    };
  });

export const getPopularTV = (page = 1) =>
  cachedGet(`tmdb:popular:tv:${page}`, async () => {
    const res = await tmdb.get('/tv/popular', { params: { page } });
    return {
      data: {
        results: res.data.results.map((r) =>
          normalizeTMDB({ ...r, media_type: 'tv' })
        ),
      },
    };
  });

// ========== TMDB GENRES & DISCOVER ==========
export const getTMDBGenres = () =>
  cachedGet('tmdb:genres', async () => {
    const [movieRes, tvRes] = await Promise.all([
      tmdb.get('/genre/movie/list'),
      tmdb.get('/genre/tv/list'),
    ]);
    const map = new Map();
    [...movieRes.data.genres, ...tvRes.data.genres].forEach((g) =>
      map.set(g.id, g.name)
    );
    return { data: Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)) };
  });

export const discoverByGenre = (genreId, page = 1, mediaType = 'movie') =>
  cachedGet(`tmdb:discover:${mediaType}:${genreId}:${page}`, async () => {
    const res = await tmdb.get(`/discover/${mediaType}`, {
      params: {
        with_genres: genreId,
        page,
        sort_by: 'popularity.desc',
      },
    });
    return {
      data: {
        results: res.data.results.map((r) =>
          normalizeTMDB({ ...r, media_type: mediaType })
        ),
        totalPages: res.data.total_pages,
      },
    };
  });

// ========== MANGA (MangaPill — primary, MangaHere — fallback) ==========
const normalizeMangaTitle = (title) => {
  if (!title) return 'Unknown';
  if (typeof title !== 'string') {
    return title.english || title.romaji || title.userPreferred || title.native || 'Unknown';
  }
  // MangaPill concatenates two title variants without separator
  // e.g., "Solo Leveling NovelSolo Leveling Official Light Novel"
  const idx = title.search(/[a-z][A-Z]/);
  if (idx !== -1 && idx >= 2 && title.length - idx - 1 >= 4) {
    return title.slice(0, idx + 1);
  }
  return title;
};

// Proxy manga images through our server to add required Referer header
export const mangaImgProxy = (url) => {
  if (!url) return '';
  if (url.includes('readdetectiveconan.com') || url.includes('mangapill')) {
    return `/manga-img?url=${encodeURIComponent(url)}`;
  }
  return url;
};

// Detect if a MangaPill item is actually a novel (not a manga/manhwa)
export const isMangaNovel = (item) => {
  if (!item) return false;
  const id = (item.id || '').toLowerCase();
  const title = (typeof item.title === 'string' ? item.title : '').toLowerCase();
  return id.includes('-novel') || /\bnovel\b/i.test(title) || /\blight novel\b/i.test(title);
};

// Get content type label for a manga item
export const getMangaContentType = (item) => {
  if (isMangaNovel(item)) return 'Novel';
  const title = (typeof item.title === 'string' ? item.title : '').toLowerCase();
  if (title.includes('manhwa') || title.includes('manhua')) return 'Manhwa';
  return 'Manga';
};

export const searchManga = (query, page = 1) =>
  cachedGet(`manga:search:${query}:${page}`, async () => {
    try {
      const res = await api.get(`/manga/mangapill/${encodeURIComponent(query)}`);
      return res;
    } catch {
      return api.get(`/manga/mangahere/${encodeURIComponent(query)}`, { params: { page } });
    }
  }, MANGA_CACHE_TTL);

export const getMangaInfo = (id, provider = 'mangapill') =>
  cachedGet(`manga:info:${provider}:${id}`, () => {
    if (provider === 'mangahere') {
      return api.get('/manga/mangahere/info', { params: { id } });
    }
    return api.get('/manga/mangapill/info', { params: { id } });
  }, MANGA_CACHE_TTL);

export const getMangaChapterPages = (chapterId, provider = 'mangapill') =>
  cachedGet(`manga:read:${provider}:${chapterId}`, () => {
    if (provider === 'mangahere') {
      return api.get('/manga/mangahere/read', { params: { chapterId } });
    }
    return api.get('/manga/mangapill/read', { params: { chapterId } });
  }, MANGA_CACHE_TTL);

// MangaPill doesn't have latestmanga/bygenre, use search with popular terms
export const getPopularManga = () =>
  cachedGet('manga:popular', async () => {
    const queries = ['one piece', 'naruto', 'demon slayer', 'jujutsu kaisen', 'solo leveling', 'attack on titan'];
    const randomQueries = queries.sort(() => Math.random() - 0.5).slice(0, 3);
    const results = await Promise.allSettled(
      randomQueries.map((q) => api.get(`/manga/mangapill/${encodeURIComponent(q)}`))
    );
    const all = [];
    const seen = new Set();
    results.forEach((r) => {
      if (r.status === 'fulfilled') {
        (r.value.data?.results || []).forEach((item) => {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            all.push(item);
          }
        });
      }
    });
    return { data: { results: all } };
  }, MANGA_CACHE_TTL);

export { normalizeMangaTitle };

export default api;
