import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { getMangaInfo, normalizeMangaTitle, mangaImgProxy, isMangaNovel, getMangaContentType } from '../api';
import Loading from '../components/Loading';

export default function MangaInfo() {
  const [searchParams] = useSearchParams();
  const id = searchParams.get('id');
  const provider = searchParams.get('provider') || 'mangapill';
  const navigate = useNavigate();

  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAllChapters, setShowAllChapters] = useState(false);
  const [sortOrder, setSortOrder] = useState('desc'); // desc = newest first

  useEffect(() => {
    if (!id) return;
    const fetchInfo = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await getMangaInfo(id, provider);
        if (!res.data || (!res.data.title && !res.data.description)) {
          throw new Error('No data found');
        }
        setInfo(res.data);
      } catch (err) {
        setError(err.response?.data?.message || err.message || 'Failed to load manga info');
      } finally {
        setLoading(false);
      }
    };
    fetchInfo();
  }, [id, provider]);

  if (!id) return <div className="error-msg">No manga ID provided</div>;
  if (loading) return <Loading text="Loading manga info..." theme="sooramics" />;
  if (error) return <div className="error-msg manga-error">{error}<br/><button className="manga-retry-btn" onClick={() => window.location.reload()}>Try Again</button></div>;
  if (!info) return <div className="error-msg">No data found</div>;

  const title = normalizeMangaTitle(info.title);
  const isNovel = isMangaNovel({ id, title: info.title });
  const contentType = getMangaContentType({ id, title: info.title });
  const chapters = info.chapters || [];
  const sortedChapters = [...chapters].sort((a, b) => {
    const numA = parseFloat(a.id?.match(/chapter[_-]?([\d.]+)/)?.[1] || '0');
    const numB = parseFloat(b.id?.match(/chapter[_-]?([\d.]+)/)?.[1] || '0');
    return sortOrder === 'desc' ? numB - numA : numA - numB;
  });
  const displayChapters = showAllChapters ? sortedChapters : sortedChapters.slice(0, 50);

  const genres = (info.genres || []).filter((g) => g && g.trim());
  const status = info.status || '';
  const description = info.description || '';

  const coverSrc = info.image ? mangaImgProxy(info.image) : null;
  const [descExpanded, setDescExpanded] = useState(false);
  const isLongDesc = description.length > 300;

  return (
    <div className="mangainfo-page sooramics-page">
      {/* Backdrop banner */}
      {coverSrc && (
        <div className="mangainfo-backdrop">
          <img src={coverSrc} alt="" referrerPolicy="no-referrer" />
          <div className="mangainfo-backdrop-overlay" />
        </div>
      )}

      <button className="manga-back-btn" onClick={() => navigate(-1)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
          <path d="M19 12H5M12 19l-7-7 7-7"/>
        </svg>
        Back
      </button>

      <div className="mangainfo-header">
        <div className="mangainfo-cover">
          {coverSrc ? (
            <img src={coverSrc} alt={title} referrerPolicy="no-referrer" />
          ) : (
            <div className="mangainfo-cover-placeholder">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
              </svg>
            </div>
          )}
        </div>

        <div className="mangainfo-meta">
          <h1 className="mangainfo-title">{title}</h1>

          {info.altTitles && info.altTitles.length > 0 && (
            <p className="mangainfo-alt">
              {info.altTitles.map((t) =>
                typeof t === 'string' ? t : Object.values(t).join(', ')
              ).join(' / ')}
            </p>
          )}

          <div className="mangainfo-tags">
            <span className={`mangainfo-tag ${isNovel ? 'mangainfo-tag-novel' : 'mangainfo-tag-status'}`}>{contentType}</span>
            {status && <span className="mangainfo-tag mangainfo-tag-status">{status}</span>}
            {info.releaseDate && <span className="mangainfo-tag">{info.releaseDate}</span>}
            {chapters.length > 0 && (
              <span className="mangainfo-tag">{chapters.length} Chapters</span>
            )}
          </div>

          {genres.length > 0 && (
            <div className="mangainfo-genres">
              {genres.map((g) => (
                <span key={g} className="mangainfo-genre">{g}</span>
              ))}
            </div>
          )}

          {info.authors && info.authors.length > 0 && (
            <p className="mangainfo-author">
              <strong>Author:</strong> {info.authors.join(', ')}
            </p>
          )}

          {description && (
            <div className="mangainfo-desc-wrap">
              <p className={`mangainfo-desc ${!descExpanded && isLongDesc ? 'mangainfo-desc-clamp' : ''}`}>
                {description}
              </p>
              {isLongDesc && (
                <button className="mangainfo-desc-toggle" onClick={() => setDescExpanded(!descExpanded)}>
                  {descExpanded ? 'Show Less' : 'Read More'}
                </button>
              )}
            </div>
          )}

          {chapters.length > 0 && (
            <button
              className="btn-play sooramics-btn-play mangainfo-read-btn"
              onClick={() => {
                const firstCh = sortedChapters[sortedChapters.length - 1] || sortedChapters[0];
                navigate(`/manga/read?id=${encodeURIComponent(id)}&chapterId=${encodeURIComponent(firstCh.id)}&provider=${provider}`);
              }}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <path d="M4 19.5A2.5 2.5 0 016.5 17H20"/>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>
              </svg>
              {isNovel ? 'Start Reading Novel' : 'Start Reading'}
            </button>
          )}
        </div>
      </div>

      {/* Chapter List */}
      {chapters.length > 0 && (
        <div className="mangainfo-chapters">
          <div className="mangainfo-chapters-head">
            <h2>Chapters ({chapters.length})</h2>
            <button className="manga-sort-btn" onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                {sortOrder === 'desc' ? (
                  <path d="M12 5v14M5 12l7 7 7-7"/>
                ) : (
                  <path d="M12 19V5M19 12l-7-7-7 7"/>
                )}
              </svg>
              {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
            </button>
          </div>

          <div className="mangainfo-chapter-list">
            {displayChapters.map((ch, i) => {
              const chTitle = ch.title || ch.id?.replace(/.*chapter[_-]?/i, 'Chapter ') || `Chapter ${i + 1}`;
              return (
                <div
                  key={ch.id || i}
                  className="mangainfo-chapter-item"
                  onClick={() => navigate(`/manga/read?id=${encodeURIComponent(id)}&chapterId=${encodeURIComponent(ch.id)}&provider=${provider}`)}
                >
                  <div className="mangainfo-chapter-info">
                    <span className="mangainfo-chapter-name">{chTitle}</span>
                    {ch.releaseDate && <span className="mangainfo-chapter-date">{ch.releaseDate}</span>}
                  </div>
                  <span className="mangainfo-chapter-views">
                    {ch.pages && `${ch.pages} pages`}
                  </span>
                </div>
              );
            })}
          </div>

          {!showAllChapters && sortedChapters.length > 50 && (
            <button className="manga-load-more" onClick={() => setShowAllChapters(true)}>
              Show All {sortedChapters.length} Chapters
            </button>
          )}
        </div>
      )}
    </div>
  );
}
