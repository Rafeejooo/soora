import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getMyList, removeFromMyList } from '../utils/mylist';
import Card from '../components/Card';

export default function MyList() {
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'anime' | 'movie' | 'manga'
  const navigate = useNavigate();

  const loadList = () => setItems(getMyList());

  useEffect(() => {
    loadList();
    const handler = () => loadList();
    window.addEventListener('mylist-changed', handler);
    return () => window.removeEventListener('mylist-changed', handler);
  }, []);

  const filtered =
    filter === 'all' ? items : items.filter((i) => i.listType === filter);

  const handleRemove = (e, item) => {
    e.stopPropagation();
    removeFromMyList(item.id, item.listType);
  };

  return (
    <div className="mylist-page">
      <div className="mylist-header">
        <h1>My List</h1>
        <p className="mylist-subtitle">
          {items.length} {items.length === 1 ? 'title' : 'titles'} saved
        </p>
      </div>

      {/* Filter tabs */}
      <div className="mylist-tabs">
        {['all', 'anime', 'movie', 'manga'].map((f) => (
          <button
            key={f}
            className={`mylist-tab ${filter === f ? 'active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : f === 'anime' ? 'Anime' : f === 'movie' ? 'Movies & TV' : 'Manga'}
          </button>
        ))}
      </div>

      {filtered.length > 0 ? (
        <div className="card-grid mylist-grid">
          {filtered.map((item) => (
            <div key={`${item.listType}-${item.id}`} className="mylist-card-wrap">
              <Card item={item} type={item.listType} />
              <button
                className="mylist-remove-btn"
                onClick={(e) => handleRemove(e, item)}
                title="Remove from My List"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48" style={{ marginBottom: '1rem', color: 'var(--text-muted)' }}>
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
          <p>Your list is empty</p>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
            Browse anime, movies, or manga and add them to your list
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
            <button className="btn-primary" onClick={() => navigate('/anime/search')}>
              Browse Anime
            </button>
            <button className="btn-glass" onClick={() => navigate('/movies/search')}>
              Browse Movies
            </button>
            <button className="btn-glass" onClick={() => navigate('/manga')}>
              Browse Manga
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
