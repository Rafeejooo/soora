import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getTrendingTMDB,
  getPopularMovies,
  getPopularTV,
  hasTMDBKey,
  tmdbBackdrop,
} from '../api';
import Card from '../components/Card';
import Loading from '../components/Loading';

export default function MovieHome() {
  const [trending, setTrending] = useState([]);
  const [popularMovies, setPopularMovies] = useState([]);
  const [popularTV, setPopularTV] = useState([]);
  const [trendingTV, setTrendingTV] = useState([]);
  const [loading, setLoading] = useState(true);
  const [heroIdx, setHeroIdx] = useState(0);
  const [searchVal, setSearchVal] = useState('');
  const navigate = useNavigate();
  const heroInterval = useRef(null);

  useEffect(() => {
    if (!hasTMDBKey()) {
      setLoading(false);
      return;
    }
    const fetchData = async () => {
      setLoading(true);
      const results = await Promise.allSettled([
        getTrendingTMDB('movie', 'week'),
        getPopularMovies(1),
        getPopularTV(1),
        getTrendingTMDB('tv', 'week'),
      ]);

      if (results[0].status === 'fulfilled') setTrending(results[0].value.data.results || []);
      if (results[1].status === 'fulfilled') setPopularMovies(results[1].value.data.results || []);
      if (results[2].status === 'fulfilled') setPopularTV(results[2].value.data.results || []);
      if (results[3].status === 'fulfilled') setTrendingTV(results[3].value.data.results || []);
      setLoading(false);
    };
    fetchData();
  }, []);

  // Auto-rotate hero
  useEffect(() => {
    if (trending.length < 2) return;
    heroInterval.current = setInterval(() => {
      setHeroIdx((i) => (i + 1) % Math.min(trending.length, 8));
    }, 6000);
    return () => clearInterval(heroInterval.current);
  }, [trending]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchVal.trim()) {
      navigate(`/movies/search?q=${encodeURIComponent(searchVal.trim())}`);
    }
  };

  if (loading) return <Loading text="Loading..." theme="sooraflix" />;

  if (!hasTMDBKey()) {
    return (
      <div className="home-page sooraflix-page">
        <div className="empty-state">
          <p>TMDB API key required. Add <code>VITE_TMDB_API_KEY</code> to your <code>.env</code> file.</p>
        </div>
      </div>
    );
  }

  const hero = trending[heroIdx];

  return (
    <div className="home-page sooraflix-page">
      {/* Hero Banner */}
      {hero && (
        <div className="hero-banner sooraflix-hero" key={heroIdx}>
          <div className="hero-bg">
            <img src={hero.cover || hero.image} alt="" />
          </div>
          <div className="hero-content">
            <div className="hero-top-row">
              <div className="hero-badge sooraflix-badge">Trending</div>
              {hero.rating && <div className="hero-quality">{hero.rating}%</div>}
            </div>
            <h1 className="hero-title">{hero.title || 'Unknown'}</h1>
            {hero.overview && (
              <p className="hero-desc">{hero.overview.slice(0, 180)}...</p>
            )}
            <div className="hero-meta">
              {hero.type && <span className="hero-tag">{hero.type}</span>}
              {hero.releaseDate && <span className="hero-tag">{hero.releaseDate.split('-')[0]}</span>}
            </div>
            <div className="hero-actions">
              <button className="btn-play sooraflix-btn-play" onClick={() => navigate(`/movies/info?id=${hero.tmdbId || hero.id}&type=${hero.mediaType || 'movie'}`)}>
                <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                Watch Now
              </button>
              <button className="btn-glass" onClick={() => navigate(`/movies/info?id=${hero.tmdbId || hero.id}&type=${hero.mediaType || 'movie'}`)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                Details
              </button>
            </div>
            {trending.length > 1 && (
              <div className="hero-dots">
                {trending.slice(0, 8).map((_, i) => (
                  <button
                    key={i}
                    className={`hero-dot ${i === heroIdx ? 'active' : ''}`}
                    onClick={() => setHeroIdx(i)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Search */}
      <div className="home-search">
        <form onSubmit={handleSearch} className="home-search-form">
          <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
          </svg>
          <input
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
            placeholder="Search movies & TV shows..."
          />
        </form>
      </div>

      {/* Trending Movies */}
      {trending.length > 0 && (
        <Section title="Trending Movies" items={trending} type="movie" />
      )}

      {/* Popular Movies */}
      {popularMovies.length > 0 && (
        <Section title="Popular Movies" items={popularMovies} type="movie" />
      )}

      {/* Trending TV */}
      {trendingTV.length > 0 && (
        <Section title="Trending TV Shows" items={trendingTV} type="movie" />
      )}

      {/* Popular TV */}
      {popularTV.length > 0 && (
        <Section title="Popular TV Shows" items={popularTV} type="movie" />
      )}

      {!trending.length && !popularMovies.length && (
        <div className="empty-state">
          <p>No movie data available.</p>
        </div>
      )}
    </div>
  );
}

function Section({ title, items, type }) {
  const scrollRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const checkScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 10);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 10);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    checkScroll();
    el.addEventListener('scroll', checkScroll, { passive: true });
    window.addEventListener('resize', checkScroll);
    return () => {
      el.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [checkScroll, items]);

  const scroll = (dir) => {
    if (!scrollRef.current) return;
    const cardW = scrollRef.current.querySelector('.card')?.offsetWidth || 200;
    scrollRef.current.scrollBy({ left: dir * cardW * 3, behavior: 'smooth' });
  };

  return (
    <section className="home-section">
      <div className="section-header">
        <h2 className="section-title">{title}</h2>
        <div className="section-nav">
          <button onClick={() => scroll(-1)} className={`scroll-btn ${!canScrollLeft ? 'disabled' : ''}`} disabled={!canScrollLeft}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <button onClick={() => scroll(1)} className={`scroll-btn ${!canScrollRight ? 'disabled' : ''}`} disabled={!canScrollRight}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 18 6-6-6-6"/></svg>
          </button>
        </div>
      </div>
      <div className="card-row-wrapper">
        {canScrollLeft && <div className="row-fade row-fade-left" />}
        {canScrollRight && <div className="row-fade row-fade-right" />}
        <div className="card-row" ref={scrollRef}>
          {items.slice(0, 20).map((item) => (
            <Card key={item.id} item={item} type={type} />
          ))}
        </div>
      </div>
    </section>
  );
}
