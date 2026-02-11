import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { getAnimeInfo, getHiAnimeInfo } from '../api';
import Loading from '../components/Loading';

export default function AnimeInfo() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id');
  const navigate = useNavigate();

  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAllEps, setShowAllEps] = useState(false);

  useEffect(() => {
    if (!id) return;
    const fetchInfo = async () => {
      setLoading(true);
      setError(null);
      try {
        // Try AnimeKai first, fallback to HiAnime if empty
        const [ankaiResult, hiResult] = await Promise.allSettled([
          getAnimeInfo(id),
          getHiAnimeInfo(id),
        ]);

        const ankaiInfo = ankaiResult.status === 'fulfilled' ? ankaiResult.value.data : null;
        const hiInfo = hiResult.status === 'fulfilled' ? hiResult.value.data : null;
        const hasValidAnkai = ankaiInfo?.title && (ankaiInfo.episodes?.length > 0 || ankaiInfo.totalEpisodes > 0);

        const merged = hasValidAnkai ? ankaiInfo : (hiInfo || ankaiInfo);
        if (!merged || (!merged.title && !merged.description)) {
          throw new Error('No data found');
        }
        setInfo(merged);
      } catch (err) {
        setError(err.response?.data?.message || err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchInfo();
  }, [id]);

  if (!id) return <div className="error-msg">No anime ID provided</div>;
  if (loading) return <Loading text="Loading anime info..." />;
  if (error) return <div className="error-msg">{error}</div>;
  if (!info) return <div className="error-msg">No data found</div>;

  const title =
    info.title?.english || info.title?.romaji || info.title?.userPreferred || info.title || 'Unknown';

  const episodes = info.episodes || [];
  const displayEps = showAllEps ? episodes : episodes.slice(0, 50);

  return (
    <div className="info-page">
      {/* Cinematic backdrop */}
      <div className="info-backdrop">
        <img src={info.cover || info.image} alt="" />
      </div>

      <button className="back-btn" onClick={() => navigate(-1)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18"><path d="m15 18-6-6 6-6"/></svg>
        Back
      </button>

      <div className="info-content">
        <div className="info-header">
          <div className="info-poster">
            <img
              src={info.image || info.cover}
              alt={title}
              onError={(e) => { e.target.src = 'https://via.placeholder.com/220x320?text=No+Image'; }}
            />
          </div>
          <div className="info-details">
            <h1>{title}</h1>
            {info.title?.romaji && info.title.romaji !== title && (
              <p className="info-alt-title">{info.title.romaji}</p>
            )}

            <div className="info-meta">
              {info.type && <span className="badge badge-accent">{info.type}</span>}
              {info.status && <span className="badge">{info.status}</span>}
              {info.releaseDate && <span className="badge">{info.releaseDate}</span>}
              {info.totalEpisodes && <span className="badge">{info.totalEpisodes} eps</span>}
              {info.rating && <span className="badge badge-gold">{info.rating}%</span>}
              {info.duration && <span className="badge">{info.duration} min</span>}
            </div>

            {info.genres && (
              <div className="info-genres">
                {info.genres.map((g) => (
                  <span className="genre-tag" key={g}>{g}</span>
                ))}
              </div>
            )}

            {info.description && (
              <div className="description" dangerouslySetInnerHTML={{ __html: info.description }} />
            )}

            {episodes.length > 0 && (
              <button
                className="btn-primary"
                onClick={() => navigate(
                  `/watch/anime?episodeId=${encodeURIComponent(episodes[0].id)}&title=${encodeURIComponent(title)}&ep=${episodes[0].number || 1}&animeId=${encodeURIComponent(id)}`
                )}
                style={{ marginTop: '1rem' }}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                Watch Now
              </button>
            )}
          </div>
        </div>

        {/* Episode List */}
        {episodes.length > 0 && (
          <div className="episode-section">
            <div className="episode-section-header">
              <h2>Episodes ({episodes.length})</h2>
            </div>
            <div className="episodes-grid">
              {displayEps.map((ep) => (
                <button
                  className="ep-btn"
                  key={ep.id}
                  onClick={() =>
                    navigate(
                      `/watch/anime?episodeId=${encodeURIComponent(ep.id)}&title=${encodeURIComponent(title)}&ep=${ep.number || ''}&animeId=${encodeURIComponent(id)}`
                    )
                  }
                >
                  <span className="ep-num">EP {ep.number || '?'}</span>
                  {ep.title && ep.title !== String(ep.number) && (
                    <span className="ep-title">
                      {ep.title.length > 25 ? ep.title.slice(0, 25) + '...' : ep.title}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {episodes.length > 50 && !showAllEps && (
              <button className="btn-ghost" onClick={() => setShowAllEps(true)} style={{ marginTop: '1rem' }}>
                Show all {episodes.length} episodes
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
