import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  getMovieDetailsTMDB,
  getTVDetailsTMDB,
  tmdbImg,
  tmdbBackdrop,
  hasTMDBKey,
} from '../api';
import Card from '../components/Card';
import Loading from '../components/Loading';

export default function MovieInfo() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id');
  const type = searchParams.get('type') || 'movie'; // 'movie' or 'tv'
  const navigate = useNavigate();

  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) return;
    const fetchInfo = async () => {
      setLoading(true);
      setError(null);
      try {
        const res =
          type === 'tv'
            ? await getTVDetailsTMDB(id)
            : await getMovieDetailsTMDB(id);
        setInfo(res.data);
      } catch (err) {
        setError(err.response?.data?.status_message || err.message);
      } finally {
        setLoading(false);
      }
    };
    fetchInfo();
  }, [id, type]);

  if (!hasTMDBKey()) {
    return (
      <div className="error-msg">
        <h3>TMDB API Key Required</h3>
        <p>
          Add your free TMDB API key to <code>.env</code> as{' '}
          <code>VITE_TMDB_API_KEY=your_key</code>
        </p>
        <p style={{ fontSize: '0.8rem', marginTop: '0.5rem', color: 'var(--text-muted)' }}>
          Get one free at{' '}
          <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">
            themoviedb.org
          </a>
        </p>
      </div>
    );
  }

  if (!id) return <div className="error-msg">No movie ID provided</div>;
  if (loading) return <Loading text="Loading..." theme="sooraflix" />;
  if (error) return <div className="error-msg">{error}</div>;
  if (!info) return <div className="error-msg">No data found</div>;

  const title = info.title || info.name || 'Unknown';
  const poster = tmdbImg(info.poster_path, 'w500');
  const backdrop = tmdbBackdrop(info.backdrop_path);
  const year = (info.release_date || info.first_air_date || '').split('-')[0];
  const rating = info.vote_average?.toFixed(1);
  const cast = info.credits?.cast?.slice(0, 8) || [];
  const recommendations = (info.recommendations?.results || []).slice(0, 12);
  const similarItems = (info.similar?.results || []).slice(0, 12);
  const seasons = info.seasons?.filter((s) => s.season_number > 0) || [];

  const handleWatch = (s = 1, ep = 1) => {
    if (type === 'tv') {
      navigate(
        `/watch/movie?tmdbId=${id}&type=tv&season=${s}&episode=${ep}&title=${encodeURIComponent(title)}`
      );
    } else {
      navigate(
        `/watch/movie?tmdbId=${id}&type=movie&title=${encodeURIComponent(title)}`
      );
    }
  };

  const normalizeRec = (r) => ({
    id: r.id,
    tmdbId: r.id,
    title: r.title || r.name,
    image: tmdbImg(r.poster_path),
    releaseDate: r.release_date || r.first_air_date,
    rating: r.vote_average ? Math.round(r.vote_average * 10) : null,
    mediaType: r.media_type || type,
  });

  return (
    <div className="info-page">
      {/* Cinematic backdrop */}
      <div className="info-backdrop">
        <img src={backdrop || poster} alt="" />
      </div>

      <button className="back-btn" onClick={() => navigate(-1)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
          <path d="m15 18-6-6 6-6" />
        </svg>
        Back
      </button>

      <div className="info-content">
        <div className="info-header">
          <div className="info-poster">
            <img
              src={poster}
              alt={title}
              onError={(e) => {
                e.target.src = 'https://via.placeholder.com/220x320?text=No+Image';
              }}
            />
          </div>
          <div className="info-details">
            <h1>{title}</h1>
            {info.tagline && <p className="info-tagline">"{info.tagline}"</p>}

            <div className="info-meta">
              <span className="badge badge-accent">
                {type === 'tv' ? 'TV Series' : 'Movie'}
              </span>
              {year && <span className="badge">{year}</span>}
              {info.runtime > 0 && <span className="badge">{info.runtime} min</span>}
              {info.number_of_seasons > 0 && (
                <span className="badge">{info.number_of_seasons} Seasons</span>
              )}
              {rating && rating !== '0.0' && (
                <span className="badge badge-gold">★ {rating}</span>
              )}
              {info.status && <span className="badge">{info.status}</span>}
            </div>

            {info.genres && (
              <div className="info-genres">
                {info.genres.map((g) => (
                  <span className="genre-tag" key={g.id}>{g.name}</span>
                ))}
              </div>
            )}

            {info.overview && (
              <div className="description">
                <p>{info.overview}</p>
              </div>
            )}

            <button
              className="btn-primary"
              onClick={() => handleWatch()}
              style={{ marginTop: '1rem' }}
            >
              <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
                <polygon points="5 3 19 12 5 21 5 3" />
              </svg>
              Watch Now
            </button>
          </div>
        </div>

        {/* Cast */}
        {cast.length > 0 && (
          <div className="info-cast-section">
            <h2>Cast</h2>
            <div className="cast-row">
              {cast.map((c) => (
                <div className="cast-item" key={c.id}>
                  <img
                    src={
                      c.profile_path
                        ? tmdbImg(c.profile_path, 'w185')
                        : 'https://via.placeholder.com/80x80?text=?'
                    }
                    alt={c.name}
                  />
                  <span className="cast-name">{c.name}</span>
                  <span className="cast-char">{c.character}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Seasons (TV) */}
        {seasons.length > 0 && (
          <div className="episode-section">
            <h2>Seasons</h2>
            <div className="episodes-grid">
              {seasons.map((s) => (
                <button
                  className="ep-btn"
                  key={s.season_number}
                  onClick={() => handleWatch(s.season_number, 1)}
                >
                  <span className="ep-num">Season {s.season_number}</span>
                  <span className="ep-title">{s.episode_count} episodes</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Recommendations */}
        {recommendations.length > 0 && (
          <section className="home-section info-rec-section">
            <h2 className="section-title">Recommended</h2>
            <div className="card-grid compact">
              {recommendations.map((r) => (
                <Card key={r.id} item={normalizeRec(r)} type="movie" />
              ))}
            </div>
          </section>
        )}

        {/* Similar */}
        {similarItems.length > 0 && (
          <section className="home-section info-rec-section">
            <h2 className="section-title">Similar</h2>
            <div className="card-grid compact">
              {similarItems.map((r) => (
                <Card key={r.id} item={normalizeRec(r)} type="movie" />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
