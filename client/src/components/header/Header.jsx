import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Search, 
  Sun, 
  Moon, 
  LogIn, 
  LogOut, 
  UserRound, 
  UserPlus, 
  Menu, 
  X,
  BookOpen,
  Music,
  Laugh,
  ArrowRight
} from 'lucide-react';
import axios from 'axios';
import { API_BASE_URL } from '../../config';
import { getCache, setCache } from '../../utils/cache';
import './Header.css';
import logo from '../../assets/storyweaveLogo.png';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

const Header = ({searchTerm, setSearchTerm, sidebarOpen, setSidebarOpen}) => {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { isLoggedIn, logout } = useAuth();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchInputRef = useRef(null);

  const [contentData, setContentData] = useState({ stories: [], songs: [], memes: [] });
  const [isLoadingContent, setIsLoadingContent] = useState(false);

  useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  // Load published items for live instant search in overlay
  useEffect(() => {
    if (!isSearchOpen) return;

    const loadContent = async () => {
      const cachedStories = getCache('homepage-stories');
      const cachedSongs = getCache('homepage-songs');
      const cachedMemes = getCache('homepage-memes');

      if (cachedStories && cachedSongs && cachedMemes) {
        setContentData({
          stories: cachedStories,
          songs: cachedSongs,
          memes: cachedMemes
        });
        return;
      }

      setIsLoadingContent(true);
      try {
        const [storiesRes, songsRes, memesRes] = await Promise.allSettled([
          axios.get(`${API_BASE_URL}/story/all`),
          axios.get(`${API_BASE_URL}/song/all`),
          axios.get(`${API_BASE_URL}/memes`)
        ]);

        const stories = storiesRes.status === 'fulfilled' ? (storiesRes.value.data || []) : (cachedStories || []);
        const songs = songsRes.status === 'fulfilled' ? (songsRes.value.data || []) : (cachedSongs || []);
        const memes = memesRes.status === 'fulfilled'
          ? (memesRes.value.data?.memes || (Array.isArray(memesRes.value.data) ? memesRes.value.data : []))
          : (cachedMemes || []);

        setContentData({ stories, songs, memes });
        if (stories.length) setCache('homepage-stories', stories);
        if (songs.length) setCache('homepage-songs', songs);
        if (memes.length) setCache('homepage-memes', memes);
      } catch (err) {
        console.warn('[DEBUG - CLIENT] Search overlay content fetch warning:', err);
      } finally {
        setIsLoadingContent(false);
      }
    };

    loadContent();
  }, [isSearchOpen]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
      }
    };
    if (isSearchOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSearchOpen]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleOverlaySearchChange = (e) => {
    setSearchTerm(e.target.value);
    if (window.location.pathname !== '/') {
      navigate('/');
    }
  };

  const trimmedSearch = (searchTerm || '').trim().toLowerCase();

  const matchingStories = trimmedSearch
    ? (contentData.stories || []).filter(s =>
        (s.title && s.title.toLowerCase().includes(trimmedSearch)) ||
        (s.genre && s.genre.toLowerCase().includes(trimmedSearch)) ||
        (s.author && s.author.toLowerCase().includes(trimmedSearch))
      ).slice(0, 6)
    : [];

  const matchingSongs = trimmedSearch
    ? (contentData.songs || []).filter(s =>
        (s.title && s.title.toLowerCase().includes(trimmedSearch)) ||
        (s.genre && s.genre.toLowerCase().includes(trimmedSearch)) ||
        (s.artistName && s.artistName.toLowerCase().includes(trimmedSearch)) ||
        (s.author && s.author.toLowerCase().includes(trimmedSearch))
      ).slice(0, 6)
    : [];

  const matchingMemes = trimmedSearch
    ? (contentData.memes || []).filter(m =>
        (m.title && m.title.toLowerCase().includes(trimmedSearch)) ||
        (m.description && m.description.toLowerCase().includes(trimmedSearch)) ||
        (m.author?.name && m.author.name.toLowerCase().includes(trimmedSearch)) ||
        (m.author?.username && m.author.username.toLowerCase().includes(trimmedSearch))
      ).slice(0, 6)
    : [];

  const totalMatches = matchingStories.length + matchingSongs.length + matchingMemes.length;
  const popularTopics = ['Sci-Fi', 'Fantasy', 'Mystery', 'Poetry', 'Romance', 'Hip-Hop', 'Comedy', 'Memes'];

  const handleSelectResult = (path) => {
    setIsSearchOpen(false);
    navigate(path);
  };

  const handleViewAll = () => {
    setIsSearchOpen(false);
    if (window.location.pathname !== '/') {
      navigate('/');
    }
  };

  return (
    <header className='header-container'>
      <button
        className="hamburger-btn"
        onClick={() => setSidebarOpen(!sidebarOpen)}
        aria-label="Toggle Menu"
        title="Toggle Menu"
      >
        <Menu size={18} />
        <span>Menu</span>
      </button>

      <div className="logo">
        <Link 
          to='/'
          onClick={(e) => {
            if (window.location.pathname === '/') {
              e.preventDefault();
              window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
            }
          }}
        >
          <img src={logo} alt="StoryWeave" />
        </Link>
      </div>

      <div className="search-box">
        <Search size={18} className="search-icon" />
        <input
          type="text"
          placeholder='Search stories, lyrics, memes, poetry...'
          value={searchTerm}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            if (window.location.pathname !== '/') {
              navigate('/');
            }
          }}
        />
      </div>

      <button
        className="mobile-search-btn"
        onClick={() => setIsSearchOpen(true)}
        aria-label="Search"
        title="Search"
      >
        <Search size={18} />
        <span>Search</span>
      </button>

      <div className="header-actions">
        <button
          className="theme-toggle-btn"
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>

        {!isLoggedIn ? (
          <div className="login-register">
            <button
              className='log-reg'
              onClick={() => navigate('/login')}
            >
              <LogIn size={15} />
              <span>Login</span>
            </button>
            <button
              className='register-btn'
              onClick={() => navigate('/register')}
            >
              <UserPlus size={15} />
              <span>Register</span>
            </button>
          </div>
        ) : (
          <div className="account">
            <button
              className='account-btn'
              onClick={() => navigate('/account')}
            >
              <UserRound size={15} />
              <span>Account</span>
            </button>
            <button
              className='logout-btn'
              onClick={handleLogout}
            >
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>

      {isSearchOpen && (
        <div 
          className="search-overlay" 
          onClick={(e) => {
            if (e.target.classList.contains('search-overlay')) {
              setIsSearchOpen(false);
            }
          }}
        >
          <div className="search-overlay-panel" onClick={(e) => e.stopPropagation()}>
            {/* Top-Pinned Header Row */}
            <div className="search-overlay-topbar">
              <div className="search-overlay-input-wrap">
                <Search size={18} className="search-overlay-icon" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Search stories, lyrics, memes, poetry..."
                  value={searchTerm}
                  onChange={handleOverlaySearchChange}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleViewAll();
                    }
                  }}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="search-overlay-clear"
                    onClick={() => setSearchTerm('')}
                    aria-label="Clear search"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="search-overlay-close"
                onClick={() => setIsSearchOpen(false)}
                aria-label="Close search"
              >
                <X size={20} />
              </button>
            </div>

            {/* Scrollable Results Directly Underneath */}
            <div className="search-overlay-results">
              {trimmedSearch ? (
                <>
                  {totalMatches > 0 ? (
                    <>
                      <div className="search-results-header">
                        <span className="search-results-count">
                          {totalMatches} {totalMatches === 1 ? 'match' : 'matches'} found
                        </span>
                        <button 
                          type="button" 
                          className="search-view-all-btn"
                          onClick={handleViewAll}
                        >
                          View all on feed <ArrowRight size={13} />
                        </button>
                      </div>

                      {matchingStories.length > 0 && (
                        <div className="search-section">
                          <div className="search-section-label">Stories</div>
                          {matchingStories.map((story) => (
                            <button
                              key={`story-${story._id || story.slug}`}
                              type="button"
                              className="search-result-item"
                              onClick={() => handleSelectResult(`/story/${story.slug || story._id}`)}
                            >
                              <span className="search-result-badge story">
                                <BookOpen size={12} />
                                <span>Story</span>
                              </span>
                              <div className="search-result-info">
                                <div className="search-result-title">{story.title}</div>
                                <div className="search-result-meta">
                                  by {story.author || 'Author'} {story.genre ? `• ${story.genre}` : ''}
                                </div>
                              </div>
                              <ArrowRight size={15} className="search-result-arrow" />
                            </button>
                          ))}
                        </div>
                      )}

                      {matchingSongs.length > 0 && (
                        <div className="search-section">
                          <div className="search-section-label">Songs & Lyrics</div>
                          {matchingSongs.map((song) => (
                            <button
                              key={`song-${song._id || song.slug}`}
                              type="button"
                              className="search-result-item"
                              onClick={() => handleSelectResult(`/song/${song.slug || song._id}`)}
                            >
                              <span className="search-result-badge song">
                                <Music size={12} />
                                <span>Song</span>
                              </span>
                              <div className="search-result-info">
                                <div className="search-result-title">{song.title}</div>
                                <div className="search-result-meta">
                                  by {song.artistName || song.author || 'Artist'} {song.genre ? `• ${song.genre}` : ''}
                                </div>
                              </div>
                              <ArrowRight size={15} className="search-result-arrow" />
                            </button>
                          ))}
                        </div>
                      )}

                      {matchingMemes.length > 0 && (
                        <div className="search-section">
                          <div className="search-section-label">Memes</div>
                          {matchingMemes.map((meme) => (
                            <button
                              key={`meme-${meme._id}`}
                              type="button"
                              className="search-result-item"
                              onClick={() => handleSelectResult(`/meme/${meme._id}`)}
                            >
                              <span className="search-result-badge meme">
                                <Laugh size={12} />
                                <span>Meme</span>
                              </span>
                              <div className="search-result-info">
                                <div className="search-result-title">{meme.title || 'Untitled Meme'}</div>
                                <div className="search-result-meta">
                                  by {meme.author?.name || meme.author?.username || 'Creator'}
                                </div>
                              </div>
                              <ArrowRight size={15} className="search-result-arrow" />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="search-overlay-empty">
                      {isLoadingContent ? (
                        <p>Searching stories, songs, and memes...</p>
                      ) : (
                        <>
                          <p>No results found for "<strong>{searchTerm}</strong>"</p>
                          <button
                            type="button"
                            className="search-tag-chip"
                            style={{ marginTop: '12px', display: 'inline-block' }}
                            onClick={() => setSearchTerm('')}
                          >
                            Clear search
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="search-overlay-suggestions">
                  <div className="search-suggestions-label">Explore by Topic</div>
                  <div className="search-tags-row">
                    {popularTopics.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        className="search-tag-chip"
                        onClick={() => {
                          setSearchTerm(topic);
                          if (window.location.pathname !== '/') {
                            navigate('/');
                          }
                        }}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;