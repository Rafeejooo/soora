import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import VideoPlayer from '../components/VideoPlayer';
import VidKingPlayer from '../components/VidKingPlayer';
import AnimeEmbedPlayer from '../components/AnimeEmbedPlayer';
import { useMiniPlayer } from '../context/MiniPlayerContext';
import {
  watchAnimeEpisode,
  getAnimeInfo,
  getHiAnimeInfo,
  getAnimeSpotlight,
  getMovieDetailsTMDB,
  getTVDetailsTMDB,
  getTVSeasonTMDB,
  tmdbImg,
  hasTMDBKey,
} from '../api';
import Card from '../components/Card';
import Loading from '../components/Loading';

export default function Watch() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { miniPlayer, openMini, closeMini } = useMiniPlayer();

  // Close mini player when Watch page mounts (avoid two streams)
  useEffect(() => {
    if (miniPlayer) closeMini();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Resume time from mini player expand
  const resumeTime = useRef(location.state?.resumeTime || 0);

  const isAnime = location.pathname.includes('/watch/anime');
  const isMovie = location.pathname.includes('/watch/movie');

  // Common
  const title = searchParams.get('title') || 'Now Playing';

  // Movie / TV params (TMDB + VidKing)
  const tmdbId = searchParams.get('tmdbId');
  const mediaType = searchParams.get('type') || 'movie';
  const season = parseInt(searchParams.get('season')) || 1;
  const episode = parseInt(searchParams.get('episode')) || 1;

  // Anime params
  const episodeId = searchParams.get('episodeId');
  const epNum = searchParams.get('ep') || '';
  const animeId = searchParams.get('animeId');

  // Anime HLS state
  const [sources, setSources] = useState([]);
  const [subtitles, setSubtitles] = useState([]);
  const [referer, setReferer] = useState('');
  const [currentSource, setCurrentSource] = useState(null);

  // Shared state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Content data
  const [movieDetails, setMovieDetails] = useState(null);
  const [seasonEpisodes, setSeasonEpisodes] = useState([]);
  const [animeInfo, setAnimeInfo] = useState(null);
  const [animeEpisodes, setAnimeEpisodes] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [similar, setSimilar] = useState([]);
  const [selectedSeason, setSelectedSeason] = useState(season);

  // Anime HLS quality state
  const [animeHlsLevels, setAnimeHlsLevels] = useState([]);
  const [animeSelectedLevel, setAnimeSelectedLevel] = useState(-1);
  const [animeCurrentLevel, setAnimeCurrentLevel] = useState(-1);
  const [animeRecs, setAnimeRecs] = useState([]);

  // Embed fallback state (when consumet extractors fail)
  const [malId, setMalId] = useState(null);
  const [alId, setAlId] = useState(null);
  const [useEmbedPlayer, setUseEmbedPlayer] = useState(false);

  const playerRef = useRef(null);

  // Normalize TMDB results for <Card>
  const normRec = (r) => ({
    id: r.id,
    tmdbId: r.id,
    title: r.title || r.name,
    image: tmdbImg(r.poster_path),
    releaseDate: r.release_date || r.first_air_date,
    rating: r.vote_average ? Math.round(r.vote_average * 10) : null,
    type: r.media_type === 'tv' || r.first_air_date ? 'TV Series' : 'Movie',
    mediaType: r.media_type || (r.first_air_date ? 'tv' : 'movie'),
  });

  // ===== FETCH MOVIE / TV DATA =====
  useEffect(() => {
    if (!isMovie || !tmdbId) return;
    const fetchMovieData = async () => {
      setLoading(true);
      setError(null);
      try {
        let details;
        if (mediaType === 'tv') {
          const [tvRes, seasonRes] = await Promise.all([
            getTVDetailsTMDB(tmdbId),
            getTVSeasonTMDB(tmdbId, selectedSeason),
          ]);
          details = tvRes.data;
          setSeasonEpisodes(seasonRes.data.episodes || []);
        } else {
          const res = await getMovieDetailsTMDB(tmdbId);
          details = res.data;
        }
        setMovieDetails(details);
        setRecommendations(
          (details.recommendations?.results || []).slice(0, 12).map(normRec)
        );
        setSimilar(
          (details.similar?.results || []).slice(0, 12).map(normRec)
        );
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchMovieData();
  }, [tmdbId, mediaType, selectedSeason, isMovie]);

  // Fetch new season episodes when tab changes (without full reload)
  useEffect(() => {
    if (!isMovie || mediaType !== 'tv' || !tmdbId || loading) return;
    if (selectedSeason === season) return; // already loaded
    const fetchSeason = async () => {
      try {
        const res = await getTVSeasonTMDB(tmdbId, selectedSeason);
        setSeasonEpisodes(res.data.episodes || []);
      } catch {
        // silently fail
      }
    };
    fetchSeason();
  }, [selectedSeason]);

  // ===== FETCH ANIME DATA =====
  useEffect(() => {
    if (!isAnime || !episodeId) return;
    const fetchAnimeData = async () => {
      setLoading(true);
      setError(null);
      setUseEmbedPlayer(false);
      setAnimeHlsLevels([]);
      setAnimeSelectedLevel(-1);
      setAnimeCurrentLevel(-1);
      try {
        // Fetch info (AnimeKai + HiAnime in parallel for malId/alId)
        if (animeId) {
          const [ankaiResult, hianimeResult] = await Promise.allSettled([
            getAnimeInfo(animeId),
            getHiAnimeInfo(animeId),
          ]);

          // Extract malId/alId from HiAnime (always try)
          if (hianimeResult.status === 'fulfilled') {
            const hiInfo = hianimeResult.value.data;
            if (hiInfo.malID) setMalId(hiInfo.malID);
            if (hiInfo.alID) setAlId(hiInfo.alID);
          }

          // Use AnimeKai info if valid, otherwise HiAnime
          const ankaiInfo = ankaiResult.status === 'fulfilled' ? ankaiResult.value.data : null;
          const hiInfo = hianimeResult.status === 'fulfilled' ? hianimeResult.value.data : null;
          const hasValidAnkai = ankaiInfo?.title && (ankaiInfo.episodes?.length > 0 || ankaiInfo.totalEpisodes > 0);

          const info = hasValidAnkai ? ankaiInfo : (hiInfo || ankaiInfo);
          if (info) {
            setAnimeInfo(info);
            // Prefer AnimeKai episodes (IDs work with consumet watch), fallback to HiAnime
            const eps = (hasValidAnkai ? ankaiInfo.episodes : (hiInfo?.episodes || ankaiInfo?.episodes)) || [];
            setAnimeEpisodes(eps);

            const recs = (info.recommendations || []).slice(0, 12);
            if (recs.length > 0) {
              setAnimeRecs(recs);
            } else {
              try {
                const spot = await getAnimeSpotlight();
                setAnimeRecs((spot.data?.results || spot.data || []).slice(0, 12));
              } catch { /* ignore */ }
            }
          }
        }

        // Now try to load the stream (with auto-fallback AnimeKai → HiAnime)
        const data = (await watchAnimeEpisode(episodeId)).data;
        const srcs = data.sources || [];
        setSources(srcs);
        setSubtitles(data.subtitles || []);
        setReferer(data.headers?.Referer || data.headers?.referer || '');
        const auto = srcs.find((s) => s.quality === 'auto' || s.quality === 'default');
        const hd = srcs.find((s) => ['1080p', '1080'].includes(s.quality));
        const med = srcs.find((s) => ['720p', '720'].includes(s.quality));
        setCurrentSource(auto || hd || med || srcs[0] || null);
        if (srcs.length === 0) {
          setError('No playable streams found.');
          setUseEmbedPlayer(true); // auto-switch to embed
        }
      } catch (err) {
        setError(err.message || 'Stream unavailable');
        setUseEmbedPlayer(true); // auto-switch to embed if malId/alId available
      } finally {
        setLoading(false);
      }
    };
    fetchAnimeData();
  }, [episodeId, animeId, isAnime]);

  const handlePlayerError = useCallback((msg) => setError(msg), []);

  // ===== MINIMIZE HANDLER (YouTube-style) =====
  const handleMinimize = useCallback(() => {
    if (!currentSource) return;
    const time = playerRef.current?.getCurrentTime?.() || 0;
    const watchUrl = location.pathname + location.search;
    openMini({
      src: currentSource.url,
      subtitles,
      referer,
      title,
      epLabel: epNum ? `Episode ${epNum}` : '',
      currentTime: time,
      watchUrl,
      type: 'anime',
    });
    navigate('/');
  }, [currentSource, subtitles, referer, title, epNum, location, openMini, navigate]);

  // ===== NAVIGATION HELPERS =====
  const getAdjacentEpisode = (dir) => {
    if (isAnime && animeEpisodes.length > 0) {
      const idx = animeEpisodes.findIndex((ep) => ep.id === episodeId);
      const target = animeEpisodes[idx + dir];
      if (target) {
        return `/watch/anime?episodeId=${encodeURIComponent(target.id)}&title=${encodeURIComponent(title)}&ep=${target.number || ''}&animeId=${encodeURIComponent(animeId)}`;
      }
    }
    if (isMovie && mediaType === 'tv' && seasonEpisodes.length > 0) {
      const nextEp = episode + dir;
      const target = seasonEpisodes.find(
        (e) => e.episode_number === nextEp
      );
      if (target) {
        return `/watch/movie?tmdbId=${tmdbId}&type=tv&season=${season}&episode=${nextEp}&title=${encodeURIComponent(target.name || title)}`;
      }
    }
    return null;
  };

  const prevUrl = getAdjacentEpisode(-1);
  const nextUrl = getAdjacentEpisode(1);

  // ===== RENDER =====
  if (isMovie && !hasTMDBKey()) {
    return (
      <div className="watch-page">
        <div className="watch-error-page">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="48" height="48"><path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
          <h3>TMDB API Key Required</h3>
          <p>Add your free API key to <code>.env</code> as <code>VITE_TMDB_API_KEY=your_key</code></p>
          <p style={{fontSize:'0.8rem',color:'rgba(255,255,255,0.4)'}}>Get one free at themoviedb.org/settings/api</p>
          <button className="btn-play" onClick={() => navigate(-1)}>Go Back</button>
        </div>
      </div>
    );
  }

  if (!episodeId && !tmdbId) {
    return <div className="error-msg">No content ID provided</div>;
  }

  if (loading) return <Loading text="Loading..." />;

  const seasons =
    movieDetails?.seasons?.filter((s) => s.season_number > 0) || [];

  // Retry handler for failed streams
  const handleRetry = () => {
    setError(null);
    setCurrentSource(null);
    setSources([]);
    setUseEmbedPlayer(false);
    // Re-trigger fetch by navigating to same URL
    navigate(location.pathname + location.search, { replace: true });
    window.location.reload();
  };

  return (
    <div className="watch-page">
      {/* ===== PLAYER ===== */}
      <div className="watch-player-wrap">
        {isMovie && tmdbId ? (
          <VidKingPlayer
            tmdbId={tmdbId}
            type={mediaType}
            season={season}
            episode={episode}
          />
        ) : isAnime && useEmbedPlayer && (malId || alId) ? (
          <AnimeEmbedPlayer
            malId={malId}
            alId={alId}
            episode={parseInt(epNum) || 1}
          />
        ) : currentSource ? (
          <div className="player-wrapper">
            <VideoPlayer
              ref={playerRef}
              src={currentSource.url}
              subtitles={subtitles}
              referer={referer}
              initialTime={resumeTime.current}
              onError={handlePlayerError}
              onMinimize={isAnime ? handleMinimize : undefined}
              onLevelsLoaded={(levels) => {
                setAnimeHlsLevels(levels);
                setAnimeSelectedLevel(-1);
              }}
              onLevelSwitched={(level) => setAnimeCurrentLevel(level)}
            />
          </div>
        ) : error ? (
          <div className="player-wrapper">
            <div className="player-empty player-error-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                <circle cx="12" cy="12" r="10"/>
                <path d="M12 8v4M12 16h.01"/>
              </svg>
              <p className="player-error-title">Stream Unavailable</p>
              <p className="player-error-desc">{error}</p>
              <div className="player-error-actions">
                <button className="btn-play btn-sm" onClick={handleRetry}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><path d="M1 4v6h6M23 20v-6h-6"/><path d="M20.49 9A9 9 0 005.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 013.51 15"/></svg>
                  Retry
                </button>
                {isAnime && (malId || alId) && (
                  <button className="btn-play btn-sm" onClick={() => setUseEmbedPlayer(true)}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
                    Embedded Player
                  </button>
                )}
                <button className="btn-glass btn-sm" onClick={() => navigate(-1)}>
                  Go Back
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="player-wrapper">
            <div className="player-empty">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48"><circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8" fill="currentColor"/></svg>
              <p>No playable source found</p>
            </div>
          </div>
        )}
      </div>

      {/* ===== CONTENT BELOW PLAYER ===== */}
      <div className="watch-content">

        {/* Quality selector for anime (below player, always visible) */}
        {isAnime && animeHlsLevels.length > 1 && (
          <div className="watch-quality-section">
            <span className="watch-quality-label">Quality</span>
            <div className="watch-quality-pills">
              <button
                className={`watch-quality-pill ${animeSelectedLevel === -1 ? 'active' : ''}`}
                onClick={() => {
                  playerRef.current?.setLevel(-1);
                  setAnimeSelectedLevel(-1);
                }}
              >
                Auto
                {animeSelectedLevel === -1 && animeCurrentLevel >= 0 && (
                  <span className="quality-auto-hint">
                    {animeHlsLevels.find(l => l.index === animeCurrentLevel)?.label || ''}
                  </span>
                )}
              </button>
              {animeHlsLevels.map((lv) => (
                <button
                  key={lv.index}
                  className={`watch-quality-pill ${animeSelectedLevel === lv.index ? 'active' : ''}`}
                  onClick={() => {
                    playerRef.current?.setLevel(lv.index);
                    setAnimeSelectedLevel(lv.index);
                  }}
                >
                  {lv.label}
                  {lv.height >= 1080 && <span className="res-badge">HD</span>}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Title & Navigation */}
        <div className="watch-title-section">
          <div className="watch-title-row">
            <button
              className="watch-back-btn"
              onClick={() => navigate(-1)}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20"><path d="m15 18-6-6 6-6"/></svg>
            </button>
            <div className="watch-title-info">
              <h1>{title}</h1>
              {isAnime && epNum && (
                <span className="watch-ep-label">Episode {epNum}</span>
              )}
              {isMovie && mediaType === 'tv' && (
                <span className="watch-ep-label">
                  Season {season} &middot; Episode {episode}
                </span>
              )}
              {movieDetails?.tagline && (
                <p className="watch-tagline">{movieDetails.tagline}</p>
              )}
            </div>
          </div>

          {/* Description */}
          {(movieDetails?.overview || animeInfo?.description) && (
            <p
              className="watch-description"
              dangerouslySetInnerHTML={{
                __html: (() => {
                  const txt = movieDetails?.overview || animeInfo?.description || '';
                  return txt.length > 300 ? txt.slice(0, 300) + '...' : txt;
                })(),
              }}
            />
          )}

          {/* Meta badges */}
          <div className="watch-meta-badges">
            {movieDetails?.genres?.map((g) => (
              <span key={g.id} className="watch-badge">{g.name}</span>
            ))}
            {animeInfo?.genres?.map((g) => (
              <span key={g} className="watch-badge">{g}</span>
            ))}
            {movieDetails?.runtime > 0 && (
              <span className="watch-badge">{movieDetails.runtime} min</span>
            )}
            {movieDetails?.vote_average > 0 && (
              <span className="watch-badge watch-badge-gold">
                ★ {movieDetails.vote_average.toFixed(1)}
              </span>
            )}
            {animeInfo?.rating && (
              <span className="watch-badge watch-badge-gold">
                ★ {(animeInfo.rating / 10).toFixed(1)}
              </span>
            )}
            {animeInfo?.totalEpisodes && (
              <span className="watch-badge">{animeInfo.totalEpisodes} eps</span>
            )}
          </div>

          {/* Episode navigation */}
          <div className="watch-ep-nav">
            {prevUrl ? (
              <button
                className="watch-nav-btn"
                onClick={() => navigate(prevUrl)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><path d="m15 18-6-6 6-6"/></svg>
                Previous Episode
              </button>
            ) : (
              <div />
            )}
            {nextUrl && (
              <button
                className="watch-nav-btn watch-nav-next"
                onClick={() => navigate(nextUrl)}
              >
                Next Episode
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16"><path d="m9 18 6-6-6-6"/></svg>
              </button>
            )}
          </div>
        </div>

        {/* ===== TV EPISODES (TMDB) ===== */}
        {isMovie && mediaType === 'tv' && seasons.length > 0 && (
          <div className="watch-episodes-section">
            <h2 className="watch-section-title">Episodes</h2>

            {/* Season tabs */}
            <div className="season-tabs">
              {seasons.map((s) => (
                <button
                  key={s.season_number}
                  className={`season-tab ${s.season_number === selectedSeason ? 'active' : ''}`}
                  onClick={() => setSelectedSeason(s.season_number)}
                >
                  S{s.season_number}
                </button>
              ))}
            </div>

            {/* Episode grid */}
            <div className="watch-ep-grid">
              {seasonEpisodes.map((ep) => (
                <button
                  key={ep.episode_number}
                  className={`watch-ep-item ${ep.episode_number === episode && selectedSeason === season ? 'active' : ''}`}
                  onClick={() =>
                    navigate(
                      `/watch/movie?tmdbId=${tmdbId}&type=tv&season=${selectedSeason}&episode=${ep.episode_number}&title=${encodeURIComponent(ep.name || title)}`
                    )
                  }
                >
                  {ep.still_path && (
                    <img
                      src={tmdbImg(ep.still_path, 'w300')}
                      alt=""
                      className="watch-ep-thumb"
                      loading="lazy"
                    />
                  )}
                  <div className="watch-ep-info">
                    <span className="watch-ep-num">E{ep.episode_number}</span>
                    <span className="watch-ep-name">{ep.name}</span>
                    {ep.overview && (
                      <span className="watch-ep-overview">
                        {ep.overview.length > 80
                          ? ep.overview.slice(0, 80) + '...'
                          : ep.overview}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ===== ANIME EPISODES ===== */}
        {isAnime && animeEpisodes.length > 0 && (
          <div className="watch-episodes-section">
            <h2 className="watch-section-title">
              Episodes ({animeEpisodes.length})
            </h2>
            <div className="watch-ep-grid anime-ep-grid">
              {animeEpisodes.map((ep) => (
                <button
                  key={ep.id}
                  className={`watch-ep-item compact ${ep.id === episodeId ? 'active' : ''}`}
                  onClick={() =>
                    navigate(
                      `/watch/anime?episodeId=${encodeURIComponent(ep.id)}&title=${encodeURIComponent(title)}&ep=${ep.number || ''}&animeId=${encodeURIComponent(animeId)}`
                    )
                  }
                >
                  <span className="watch-ep-num">EP {ep.number || '?'}</span>
                  {ep.title && ep.title !== String(ep.number) && (
                    <span className="watch-ep-name">
                      {ep.title.length > 20
                        ? ep.title.slice(0, 20) + '...'
                        : ep.title}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ===== ANIME RECOMMENDATIONS ===== */}
        {isAnime && animeRecs.length > 0 && (
          <div className="watch-rec-section">
            <h2 className="watch-section-title">You Might Also Like</h2>
            <div className="watch-card-scroll">
              {animeRecs.map((item) => (
                <Card
                  key={item.id}
                  item={{
                    id: item.id,
                    title: item.title,
                    image: item.image,
                    type: item.type || 'TV',
                    subOrDub: item.sub ? `Sub: ${item.sub}` : undefined,
                  }}
                  type="anime"
                />
              ))}
            </div>
          </div>
        )}

        {/* ===== YOU MIGHT ALSO LIKE ===== */}
        {recommendations.length > 0 && (
          <div className="watch-rec-section">
            <h2 className="watch-section-title">You Might Also Like</h2>
            <div className="watch-card-scroll">
              {recommendations.map((item) => (
                <Card key={item.id} item={item} type="movie" />
              ))}
            </div>
          </div>
        )}

        {/* ===== SIMILAR ===== */}
        {similar.length > 0 && (
          <div className="watch-rec-section">
            <h2 className="watch-section-title">Similar</h2>
            <div className="watch-card-scroll">
              {similar.map((item) => (
                <Card key={item.id} item={item} type="movie" />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
