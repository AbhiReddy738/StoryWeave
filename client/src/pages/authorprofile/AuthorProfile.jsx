import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../context/AuthContext.jsx';
import LazyImage from '../../components/LazyImage';
import SkeletonCard from '../../components/SkeletonCard';
import { optimizeCloudinaryUrl } from '../../utils/imageOptimizer';
import ContentCard from '../../components/ContentCard';
import './AuthorProfile.css';

const AuthorProfile = ({ collapsed }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: authUser, token, login: updateAuthSession } = useAuth();

  // ── States ──────────────────────────────────────────────────────────────────
  const [profile, setProfile] = useState(null);
  const [stories, setStories] = useState([]);
  const [songs, setSongs] = useState([]);
  const [memes, setMemes] = useState([]);
  const [contributions, setContributions] = useState([]);
  
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingContent, setLoadingContent] = useState(true);
  const [mainTab, setMainTab] = useState('published'); // 'published' | 'contributions'
  const [postSubFilter, setPostSubFilter] = useState('all'); // 'all' | 'stories' | 'songs' | 'memes'
  
  // Follow State
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);

  // Pagination states
  const [storiesPage, setStoriesPage] = useState(1);
  const [hasMoreStories, setHasMoreStories] = useState(true);
  const [loadingMoreStories, setLoadingMoreStories] = useState(false);

  const [songsPage, setSongsPage] = useState(1);
  const [hasMoreSongs, setHasMoreSongs] = useState(true);
  const [loadingMoreSongs, setLoadingMoreSongs] = useState(false);

  const [memesPage, setMemesPage] = useState(1);
  const [hasMoreMemes, setHasMoreMemes] = useState(true);
  const [loadingMoreMemes, setLoadingMoreMemes] = useState(false);
  
  // Modals for followers and following list
  const [showFollowersModal, setShowFollowersModal] = useState(false);
  const [showFollowingModal, setShowFollowingModal] = useState(false);
  const [modalUsers, setModalUsers] = useState([]);
  const [loadingModal, setLoadingModal] = useState(false);
  const [myFollowingMap, setMyFollowingMap] = useState({});

  // Edit State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editBio, setEditBio] = useState('');
  const [updatingProfile, setUpdatingProfile] = useState(false);

  // UI Feedback
  const [toastMsg, setToastMsg] = useState('');
  const fileInputRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  // Helper for Initials
  const getInitials = (name) => {
    if (!name) return 'SW';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Determine if viewing own profile
  const currentAuthId = (authUser?._id || authUser?.id)?.toString();
  const profileId = (profile?._id || profile?.id)?.toString();
  const isOwnProfile = Boolean(authUser && profile && currentAuthId && profileId && currentAuthId === profileId);

  // Helper to combine all published posts for the "all" filter
  const getAllPublishedPosts = () => {
    const all = [
      ...stories.map(s => ({ ...s, postType: 'story' })),
      ...songs.map(s => ({ ...s, postType: 'song' })),
      ...memes.map(m => ({ ...m, postType: 'meme' }))
    ];
    return all.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  };

  // ── Fetch Profile & Content ────────────────────────────────────────────────
  useEffect(() => {
    if (!id || id === 'undefined' || id === 'null') {
      setLoadingProfile(false);
      return;
    }

    const fetchProfileData = async () => {
      setLoadingProfile(true);
      try {
        let data;
        try {
          const res = await axios.get(`${API_BASE_URL}/authors/${id}`);
          data = res.data;
        } catch {
          const res = await axios.get(`${API_BASE_URL}/user/profile/${id}`);
          data = res.data;
        }

        setProfile(data);
        setFollowersCount(data.followersCount || 0);
        setEditBio(data.bio || '');

        const targetAid = data._id || data.id;
        if (authUser && targetAid) {
          try {
            const statusRes = await axios.get(`${API_BASE_URL}/user/follow-status/${targetAid}`);
            setIsFollowing(Boolean(statusRes.data?.isFollowing));
          } catch {
            setIsFollowing(false);
          }
        } else {
          setIsFollowing(false);
        }
      } catch (err) {
        console.error("Failed to load author profile", err);
      } finally {
        setLoadingProfile(false);
      }
    };

    fetchProfileData();
  }, [id, authUser]);

  // Fetch Tabs Content
  useEffect(() => {
    if (!profile?._id) return;
    
    const fetchContentData = async () => {
      setLoadingContent(true);
      try {
        const [storiesRes, songsRes, contribsRes, memesRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/authors/${profile._id}/stories?page=1&limit=6`).catch(() => ({ data: { stories: [] } })),
          axios.get(`${API_BASE_URL}/authors/${profile._id}/songs?page=1&limit=6`).catch(() => ({ data: { songs: [] } })),
          axios.get(`${API_BASE_URL}/user/contributions/${profile._id}`).catch(() => ({ data: [] })),
          axios.get(`${API_BASE_URL}/authors/${profile._id}/memes?page=1&limit=6`).catch(() => ({ data: { memes: [] } }))
        ]);

        setStories(storiesRes.data.stories || []);
        setStoriesPage(1);
        setHasMoreStories(storiesRes.data.page < storiesRes.data.pages);

        setSongs(songsRes.data.songs || []);
        setSongsPage(1);
        setHasMoreSongs(songsRes.data.page < songsRes.data.pages);

        setMemes(memesRes.data.memes || []);
        setMemesPage(1);
        setHasMoreMemes(memesRes.data.page < memesRes.data.pages);

        setContributions(contribsRes.data || []);
      } catch (err) {
        console.error("Failed to load author content", err);
      } finally {
        setLoadingContent(false);
      }
    };

    fetchContentData();
  }, [profile?._id]);

  // Fetch logged in user's following list to track follow states inside modals
  useEffect(() => {
    if (authUser?._id) {
      axios.get(`${API_BASE_URL}/user/profile/${authUser._id}`)
        .then(res => {
          const followingIds = res.data.following || [];
          const map = {};
          followingIds.forEach(id => {
            map[id.toString()] = true;
          });
          setMyFollowingMap(map);
        })
        .catch(err => console.error("Failed to fetch logged in user following list", err));
    } else {
      setMyFollowingMap({});
    }
  }, [authUser?._id]);

  // ── Load More Functions ────────────────────────────────────────────────────
  const loadMoreStories = async () => {
    if (loadingMoreStories || !hasMoreStories || !profile) return;
    setLoadingMoreStories(true);
    try {
      const nextPage = storiesPage + 1;
      const res = await axios.get(`${API_BASE_URL}/authors/${profile._id}/stories?page=${nextPage}&limit=6`);
      setStories(prev => [...prev, ...(res.data.stories || [])]);
      setStoriesPage(nextPage);
      setHasMoreStories(res.data.page < res.data.pages);
    } catch (err) {
      console.error("Failed to load more stories", err);
    } finally {
      setLoadingMoreStories(false);
    }
  };

  const loadMoreSongs = async () => {
    if (loadingMoreSongs || !hasMoreSongs || !profile) return;
    setLoadingMoreSongs(true);
    try {
      const nextPage = songsPage + 1;
      const res = await axios.get(`${API_BASE_URL}/authors/${profile._id}/songs?page=${nextPage}&limit=6`);
      setSongs(prev => [...prev, ...(res.data.songs || [])]);
      setSongsPage(nextPage);
      setHasMoreSongs(res.data.page < res.data.pages);
    } catch (err) {
      console.error("Failed to load more songs", err);
    } finally {
      setLoadingMoreSongs(false);
    }
  };

  const loadMoreMemes = async () => {
    if (loadingMoreMemes || !hasMoreMemes || !profile) return;
    setLoadingMoreMemes(true);
    try {
      const nextPage = memesPage + 1;
      const res = await axios.get(`${API_BASE_URL}/authors/${profile._id}/memes?page=${nextPage}&limit=6`);
      setMemes(prev => [...prev, ...(res.data.memes || [])]);
      setMemesPage(nextPage);
      setHasMoreMemes(res.data.page < res.data.pages);
    } catch (err) {
      console.error("Failed to load more memes", err);
    } finally {
      setLoadingMoreMemes(false);
    }
  };

  // ── Follow / Unfollow ──────────────────────────────────────────────────────
  const handleFollowToggle = async () => {
    if (!authUser) {
      alert("Please log in to follow authors.");
      navigate('/login');
      return;
    }

    const originalFollowing = isFollowing;
    const originalCount = followersCount;

    // Optimistic UI updates
    setIsFollowing(!originalFollowing);
    setFollowersCount(prev => originalFollowing ? Math.max(0, prev - 1) : prev + 1);
    setMyFollowingMap(prev => ({
      ...prev,
      [profile._id.toString()]: !originalFollowing
    }));

    try {
      if (originalFollowing) {
        await axios.delete(`${API_BASE_URL}/authors/${profile._id}/follow`);
      } else {
        await axios.post(`${API_BASE_URL}/authors/${profile._id}/follow`);
      }
      
      showToast(originalFollowing ? `Unfollowed ${profile.username}` : `Following ${profile.username}`);
    } catch (err) {
      // Revert on failure
      setIsFollowing(originalFollowing);
      setFollowersCount(originalCount);
      setMyFollowingMap(prev => ({
        ...prev,
        [profile._id.toString()]: originalFollowing
      }));
      showToast("Follow action failed. Please try again.");
    }
  };

  const toggleModalFollow = async (targetId) => {
    if (!authUser) {
      alert("Please log in to follow authors.");
      navigate('/login');
      return;
    }
    const originalStatus = !!myFollowingMap[targetId];
    // Optimistic update
    setMyFollowingMap(prev => ({
      ...prev,
      [targetId]: !originalStatus
    }));

    try {
      if (originalStatus) {
        await axios.delete(`${API_BASE_URL}/authors/${targetId}/follow`);
      } else {
        await axios.post(`${API_BASE_URL}/authors/${targetId}/follow`);
      }
      
      // If the targetId is the profile author itself, update the main profile follow state!
      if (profile && targetId === profile._id.toString()) {
        setIsFollowing(!originalStatus);
        setFollowersCount(prev => originalStatus ? Math.max(0, prev - 1) : prev + 1);
      }
    } catch (err) {
      // Revert
      setMyFollowingMap(prev => ({
        ...prev,
        [targetId]: originalStatus
      }));
      alert("Action failed, please try again.");
    }
  };

  const openFollowersModal = async () => {
    setShowFollowersModal(true);
    setLoadingModal(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/user/followers/${profile._id}`);
      setModalUsers(res.data || []);
    } catch (err) {
      console.error(err);
      alert("Failed to load followers list.");
    } finally {
      setLoadingModal(false);
    }
  };

  const openFollowingModal = async () => {
    setShowFollowingModal(true);
    setLoadingModal(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/user/following/${profile._id}`);
      setModalUsers(res.data || []);
    } catch (err) {
      console.error(err);
      alert("Failed to load following list.");
    } finally {
      setLoadingModal(false);
    }
  };

  // ── Profile Photo Actions ──────────────────────────────────────────────────
  const triggerFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("profilePhoto", file);

    setUpdatingProfile(true);
    try {
      const uploadRes = await axios.put(`${API_BASE_URL}/user/upload-photo`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      
      const newUrl = uploadRes.data.url;
      setProfile(prev => ({ ...prev, profilePhoto: newUrl }));
      
      // Sync local auth user state if viewing own profile
      if (authUser) {
        const updatedUserObj = { ...authUser, profilePhoto: newUrl, profileImage: newUrl };
        updateAuthSession(token, updatedUserObj);
      }
      
      showToast("Profile photo updated successfully!");
    } catch (err) {
      console.error(err);
      showToast(err.response?.data?.message || "Failed to upload photo.");
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handlePhotoRemove = async () => {
    if (!window.confirm("Are you sure you want to remove your profile photo?")) return;

    setUpdatingProfile(true);
    try {
      await axios.put(`${API_BASE_URL}/user/update-profile`, { profilePhoto: "" });
      setProfile(prev => ({ ...prev, profilePhoto: "" }));

      if (authUser) {
        const updatedUserObj = { ...authUser, profilePhoto: "", profileImage: "" };
        updateAuthSession(token, updatedUserObj);
      }
      
      showToast("Profile photo removed!");
    } catch (err) {
      showToast("Failed to remove profile photo.");
    } finally {
      setUpdatingProfile(false);
    }
  };

  // ── Save Bio ───────────────────────────────────────────────────────────────
  const handleSaveProfileDetails = async () => {
    if (editBio.length > 500) {
      alert("Bio must not exceed 500 characters.");
      return;
    }

    setUpdatingProfile(true);
    try {
      await axios.put(`${API_BASE_URL}/user/update-profile`, { bio: editBio });
      setProfile(prev => ({ ...prev, bio: editBio }));
      
      if (authUser) {
        const updatedUserObj = { ...authUser, bio: editBio };
        updateAuthSession(token, updatedUserObj);
      }

      showToast("Profile bio updated successfully!");
      setShowEditModal(false);
    } catch (err) {
      showToast("Failed to save profile details.");
    } finally {
      setUpdatingProfile(false);
    }
  };

  // ── Loading & Error States ─────────────────────────────────────────────────
  if (loadingProfile) {
    return (
      <div className="author-profile-page">
        <div className={`author-profile-container ${collapsed ? 'author-expanded' : ''}`}>
          <div className="loading-indicator">
            <div className="story-spinner" />
            <p>Loading author profile...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="author-profile-page">
        <div className={`author-profile-container ${collapsed ? 'author-expanded' : ''}`}>
          <div className="story-page-error">
            <span>🕵️</span>
            <p>Author not found.</p>
            <button onClick={() => navigate('/')}>← Go Home</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="author-profile-page">
      <div className={`author-profile-container ${collapsed ? 'author-expanded' : ''}`}>
        
        {toastMsg && <div className="toast-message">{toastMsg}</div>}

        {/* ── HERO BANNER ── */}
        <div className="author-hero">
          <div 
            className="author-hero-bg" 
            style={{ 
              backgroundImage: `url(${profile.profilePhoto || profile.profileImage || profile.avatar || 'https://via.placeholder.com/250'})` 
            }} 
          />
          <div className="author-hero-content">
            <div className="author-photo-wrapper">
              {(profile.profilePhoto || profile.profileImage || profile.avatar) ? (
                <LazyImage
                  src={profile.profilePhoto || profile.profileImage || profile.avatar}
                  alt={profile.authorName || profile.username}
                  fallback="https://via.placeholder.com/250"
                />
              ) : (
                <div className="profile-initials-badge" style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'linear-gradient(135deg, #6366f1, #a855f7)',
                  color: '#ffffff',
                  fontSize: '48px',
                  fontWeight: '800'
                }}>
                  {getInitials(profile.authorName || profile.name || profile.username)}
                </div>
              )}
            </div>

            <div className="author-details">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <h1 className="author-username" style={{ margin: 0 }}>
                  {profile.authorName || profile.name || profile.username}
                </h1>
                {profile.authorName && profile.authorName !== profile.username && (
                  <span className="author-handle" style={{ fontSize: '15px', color: 'var(--secondary-text)', opacity: 0.9 }}>
                    @{profile.username}
                  </span>
                )}
              </div>

              {profile.email && (
                <div style={{ fontSize: '14px', color: 'var(--accent-color)', opacity: 0.85 }}>
                  {profile.email}
                </div>
              )}

              <p className="author-bio-display">
                {profile.bio ? profile.bio : <span className="author-bio-empty">No bio provided yet.</span>}
              </p>

              {profile.interests && (
                <div className="author-interests-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {profile.interests.split(',').map((interest, idx) => (
                    <span key={idx} className="author-interest-tag" style={{
                      background: 'rgba(99, 102, 241, 0.12)',
                      color: 'var(--accent-color, #6366f1)',
                      fontSize: '12px',
                      fontWeight: '600',
                      padding: '3px 10px',
                      borderRadius: '12px',
                      border: '1px solid rgba(99, 102, 241, 0.25)'
                    }}>
                      #{interest.trim()}
                    </span>
                  ))}
                </div>
              )}
              
              <div className="author-meta-stats">
                <div 
                  className="author-stat-item" 
                  onClick={openFollowersModal}
                  style={{ cursor: 'pointer' }}
                >
                  👥 <strong>{followersCount}</strong> followers
                </div>
                <div 
                  className="author-stat-item" 
                  onClick={openFollowingModal}
                  style={{ cursor: 'pointer' }}
                >
                  👉 <strong>{profile.followingCount || 0}</strong> following
                </div>
                {profile.createdAt && (
                  <div className="author-stat-item">
                    📅 Joined <strong>{new Date(profile.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="author-actions">
              {isOwnProfile ? (
                <button className="edit-profile-btn" onClick={() => navigate('/account')}>
                  ⚙️ Edit Profile
                </button>
              ) : (
                <button 
                  className={`follow-btn ${isFollowing ? 'following' : 'follow'}`}
                  onClick={handleFollowToggle}
                >
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ── CREATOR STATS DASHBOARD BAR ── */}
        <div className="creator-stats-dashboard">
          <div className="creator-stat-card">
            <div className="stat-card-icon posts-icon">📚</div>
            <div className="stat-card-info">
              <span className="stat-card-number">{profile.stats?.totalPosts ?? (stories.length + songs.length + memes.length)}</span>
              <span className="stat-card-label">Total Posts</span>
              <span className="stat-card-sub">Stories, Songs & Memes</span>
            </div>
          </div>

          <div className="creator-stat-card">
            <div className="stat-card-icon likes-icon">❤️</div>
            <div className="stat-card-info">
              <span className="stat-card-number">{profile.stats?.totalLikesReceived ?? 0}</span>
              <span className="stat-card-label">Total Likes</span>
              <span className="stat-card-sub">Received across all posts</span>
            </div>
          </div>

          <div className="creator-stat-card">
            <div className="stat-card-icon contrib-icon">✍️</div>
            <div className="stat-card-info">
              <span className="stat-card-number">{profile.stats?.totalContributionsMade ?? contributions.length}</span>
              <span className="stat-card-label">Contributions Made</span>
              <span className="stat-card-sub">Creative continuations</span>
            </div>
          </div>

          <div className="creator-stat-card">
            <div className="stat-card-icon accepted-icon">🏆</div>
            <div className="stat-card-info">
              <span className="stat-card-number">{profile.stats?.totalContributionsAccepted ?? 0}</span>
              <span className="stat-card-label">Contributions Accepted</span>
              <span className="stat-card-sub">Accepted & on author's posts</span>
            </div>
          </div>
        </div>

        {/* ── MAIN CONTENT GRID ── */}
        <div className="profile-main-grid">
          
          {/* Left Side: Tabs & Contents */}
          <div className="profile-content-area">
            <div className="profile-tabs">
              <button 
                className={`profile-tab-btn ${mainTab === 'published' ? 'active' : ''}`}
                onClick={() => setMainTab('published')}
              >
                📚 Published Posts ({profile.stats?.totalPosts ?? (stories.length + songs.length + memes.length)})
              </button>
              <button 
                className={`profile-tab-btn ${mainTab === 'contributions' ? 'active' : ''}`}
                onClick={() => setMainTab('contributions')}
              >
                ✍️ Contributions ({contributions.length})
              </button>
            </div>

            {loadingContent ? (
              <div className="content-grid" style={{ marginTop: '20px', gridColumn: '1/-1' }}>
                <SkeletonCard type={postSubFilter === 'songs' ? 'song' : 'story'} />
                <SkeletonCard type={postSubFilter === 'songs' ? 'song' : 'story'} />
                <SkeletonCard type={postSubFilter === 'songs' ? 'song' : 'story'} />
              </div>
            ) : (
              <div className="profile-tab-results">
                
                {/* Published Posts Main Tab */}
                {mainTab === 'published' && (
                  <div>
                    {/* Sub-filter pills */}
                    <div className="author-sub-filter-bar">
                      <button 
                        className={`author-sub-filter-pill ${postSubFilter === 'all' ? 'active' : ''}`}
                        onClick={() => setPostSubFilter('all')}
                      >
                        All ({stories.length + songs.length + memes.length})
                      </button>
                      <button 
                        className={`author-sub-filter-pill ${postSubFilter === 'stories' ? 'active' : ''}`}
                        onClick={() => setPostSubFilter('stories')}
                      >
                        📖 Stories ({stories.length})
                      </button>
                      <button 
                        className={`author-sub-filter-pill ${postSubFilter === 'songs' ? 'active' : ''}`}
                        onClick={() => setPostSubFilter('songs')}
                      >
                        🎵 Songs ({songs.length})
                      </button>
                      <button 
                        className={`author-sub-filter-pill ${postSubFilter === 'memes' ? 'active' : ''}`}
                        onClick={() => setPostSubFilter('memes')}
                      >
                        🎭 Memes ({memes.length})
                      </button>
                    </div>

                    {/* Sub-filter: ALL */}
                    {postSubFilter === 'all' && (
                      getAllPublishedPosts().length > 0 ? (
                        <div className="content-grid">
                          {getAllPublishedPosts().map(item => (
                            <ContentCard
                              key={`${item.postType}-${item._id}`}
                              type={item.postType}
                              title={item.title || (item.postType === 'meme' ? 'Untitled Meme' : 'Untitled')}
                              author={item.artistName || profile.authorName || profile.username}
                              authorId={profile._id}
                              summary={item.summary || item.description || ''}
                              coverImage={item.coverImage || item.imageUrl || ''}
                              genre={item.genre || (item.postType === 'meme' ? 'Meme' : 'General')}
                              likes={Array.isArray(item.likes) ? item.likes.length : (item.likes || 0)}
                              comments={Array.isArray(item.comments) ? item.comments.length : (item.comments || 0)}
                              views={item.views || 0}
                              date={item.createdAt}
                              slug={item.slug}
                              id={item._id}
                              actionButton={
                                <button 
                                  className="card-action-btn"
                                  onClick={() => {
                                    if (item.postType === 'meme') navigate(`/meme/${item._id}`);
                                    else if (item.postType === 'song') navigate(`/lyrics/${item.slug || item._id}`);
                                    else navigate(`/card/${item.slug || item._id}`);
                                  }}
                                >
                                  {item.postType === 'meme' ? 'View Meme' : item.postType === 'song' ? 'Open Song' : 'Read Story'}
                                </button>
                              }
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="empty-profile-tab">
                          <span>📚</span>
                          <p>No content published by this author yet.</p>
                        </div>
                      )
                    )}

                    {/* Sub-filter: STORIES */}
                    {postSubFilter === 'stories' && (
                      stories.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                          <div className="content-grid">
                            {stories.map(story => (
                              <ContentCard
                                key={story._id}
                                type="story"
                                title={story.title}
                                author={profile.authorName || profile.username}
                                authorId={profile._id}
                                summary={story.summary}
                                coverImage={story.coverImage}
                                genre={story.genre}
                                likes={story.likes}
                                comments={story.comments?.length || 0}
                                views={story.views}
                                date={story.createdAt}
                                slug={story.slug}
                                id={story._id}
                                actionButton={
                                  <button 
                                    className="card-action-btn"
                                    onClick={() => navigate(`/card/${story.slug || story._id}`)}
                                  >
                                    Read Story
                                  </button>
                                }
                              />
                            ))}
                          </div>
                          {hasMoreStories && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '10px' }}>
                              <button 
                                className="modal-btn cancel"
                                onClick={loadMoreStories}
                                disabled={loadingMoreStories}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                              >
                                {loadingMoreStories ? 'Loading...' : 'Load More Stories'}
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="empty-profile-tab">
                          <span>📚</span>
                          <p>No stories published by this author yet.</p>
                        </div>
                      )
                    )}

                    {/* Sub-filter: SONGS */}
                    {postSubFilter === 'songs' && (
                      songs.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                          <div className="content-grid">
                            {songs.map(song => (
                              <ContentCard
                                key={song._id}
                                type="song"
                                title={song.title}
                                author={song.artistName || profile.authorName || profile.username}
                                authorId={profile._id}
                                summary={song.summary}
                                coverImage={song.coverImage}
                                genre={song.genre}
                                likes={song.likes}
                                comments={song.contributions?.length || 0}
                                views={song.views}
                                date={song.createdAt}
                                id={song._id}
                                actionButton={
                                  <button 
                                    className="card-action-btn"
                                    onClick={() => navigate(`/lyrics/${song.slug || song._id}`)}
                                  >
                                    Open Song
                                  </button>
                                }
                              />
                            ))}
                          </div>
                          {hasMoreSongs && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '10px' }}>
                              <button 
                                className="modal-btn cancel"
                                onClick={loadMoreSongs}
                                disabled={loadingMoreSongs}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                              >
                                {loadingMoreSongs ? 'Loading...' : 'Load More Songs'}
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="empty-profile-tab">
                          <span>🎵</span>
                          <p>No songs published by this author yet.</p>
                        </div>
                      )
                    )}

                    {/* Sub-filter: MEMES */}
                    {postSubFilter === 'memes' && (
                      (memes || []).length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                          <div className="content-grid">
                            {memes.map(meme => (
                              <ContentCard
                                key={meme._id}
                                type="meme"
                                title={meme.title || 'Untitled Meme'}
                                author={profile.authorName || profile.username}
                                authorId={profile._id}
                                summary={meme.description}
                                coverImage={meme.imageUrl}
                                genre="Meme"
                                likes={(meme.likes || []).length}
                                comments={(meme.comments || []).length}
                                views={meme.views || 0}
                                date={meme.createdAt}
                                id={meme._id}
                                actionButton={
                                  <button 
                                    className="card-action-btn"
                                    onClick={() => navigate(`/meme/${meme._id}`)}
                                  >
                                    View Meme
                                  </button>
                                }
                              />
                            ))}
                          </div>
                          {hasMoreMemes && (
                            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '10px' }}>
                              <button 
                                className="modal-btn cancel"
                                onClick={loadMoreMemes}
                                disabled={loadingMoreMemes}
                                style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                              >
                                {loadingMoreMemes ? 'Loading...' : 'Load More Memes'}
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="empty-profile-tab">
                          <span>🎭</span>
                          <p>No memes published by this author yet.</p>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Contributions Main Tab */}
                {mainTab === 'contributions' && (
                  contributions.length > 0 ? (
                    <div className="contributions-list">
                      {contributions.map(contrib => (
                        <div 
                          key={contrib._id}
                          className="contrib-card"
                          onClick={() => {
                            if (contrib.type === 'meme') {
                              navigate(`/meme/${contrib.parentId || contrib.parentSlug}`);
                            } else if (contrib.type === 'song') {
                              navigate(`/lyrics/${contrib.parentSlug || contrib.parentId}`);
                            } else {
                              navigate(`/card/${contrib.parentSlug || contrib.parentId}`);
                            }
                          }}
                        >
                          <div className="contrib-header">
                            <span className={`contrib-type-badge ${contrib.type}`}>
                              {contrib.type === 'meme' ? '🎭 Meme' : contrib.type === 'song' ? '🎵 Song' : '📖 Story'}
                            </span>
                            <span className="contrib-upvotes">👍 {contrib.upvotes || 0} Upvotes</span>
                          </div>
                          <p className="contrib-text">"{contrib.text}"</p>
                          <div className="contrib-footer">
                            <span>Continued on: <strong className="contrib-parent-title">{contrib.parentTitle}</strong></span>
                            {contrib.createdAt && (
                              <span className="contrib-date">📅 {new Date(contrib.createdAt).toLocaleDateString()}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-profile-tab">
                      <span>✍️</span>
                      <p>No contributions submitted by this author yet.</p>
                    </div>
                  )
                )}

              </div>
            )}
          </div>

          {/* Right Side: Similar Authors Sidebar */}
          <aside className="similar-authors-sidebar">
            <h3 className="sidebar-title">👥 Similar Authors</h3>
            
            {profile.similarAuthors && profile.similarAuthors.length > 0 ? (
              <div className="similar-authors-list">
                {profile.similarAuthors.map(author => (
                  <div 
                    key={author._id}
                    className="similar-author-card"
                    onClick={() => navigate(`/author/${author._id}`)}
                  >
                    <div className="similar-author-avatar">
                      <LazyImage
                        src={optimizeCloudinaryUrl(author.profilePhoto || author.profileImage, 150)}
                        alt={author.username}
                        fallback="https://via.placeholder.com/150"
                      />
                    </div>
                    <div className="similar-author-info">
                      <div className="similar-author-name">{author.username}</div>
                      <p className="similar-author-bio">{author.bio || "No bio provided"}</p>
                      <span className="similar-author-followers">👥 {author.followersCount} followers</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="sidebar-card-empty" style={{ fontStyle: 'italic', color: 'var(--secondary-text)' }}>No similar authors found.</p>
            )}
          </aside>

        </div>

      </div>

      {/* ── FOLLOWERS MODAL ── */}
      {showFollowersModal && (
        <div className="follow-modal-overlay" onClick={() => setShowFollowersModal(false)}>
          <div className="follow-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="follow-modal-header">
              <h3>Followers</h3>
              <button className="close-modal-btn" onClick={() => setShowFollowersModal(false)}>✕</button>
            </div>
            <div className="follow-modal-body">
              {loadingModal ? (
                <div className="modal-loading">Loading followers...</div>
              ) : modalUsers.length > 0 ? (
                <div className="modal-users-list">
                  {modalUsers.map(u => (
                    <div key={u._id} className="modal-user-card">
                      <div className="modal-user-avatar" onClick={() => { setShowFollowersModal(false); navigate(`/author/${u._id}`); }}>
                        <img src={u.profilePhoto || u.profileImage || 'https://via.placeholder.com/150'} alt={u.username} />
                      </div>
                      <div className="modal-user-info" onClick={() => { setShowFollowersModal(false); navigate(`/author/${u._id}`); }}>
                        <div className="modal-user-username">{u.username}</div>
                        <div className="modal-user-bio">{u.bio || "No bio yet."}</div>
                      </div>
                      <div className="modal-user-actions">
                        {authUser && authUser._id.toString() !== u._id.toString() && (
                          <button 
                            className={`modal-follow-btn ${myFollowingMap[u._id.toString()] ? 'following' : 'follow'}`}
                            onClick={() => toggleModalFollow(u._id.toString())}
                          >
                            {myFollowingMap[u._id.toString()] ? 'Following' : 'Follow'}
                          </button>
                        )}
                        <button className="modal-visit-btn" onClick={() => { setShowFollowersModal(false); navigate(`/author/${u._id}`); }}>
                          Visit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="modal-empty-state">No followers yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── FOLLOWING MODAL ── */}
      {showFollowingModal && (
        <div className="follow-modal-overlay" onClick={() => setShowFollowingModal(false)}>
          <div className="follow-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="follow-modal-header">
              <h3>Following</h3>
              <button className="close-modal-btn" onClick={() => setShowFollowingModal(false)}>✕</button>
            </div>
            <div className="follow-modal-body">
              {loadingModal ? (
                <div className="modal-loading">Loading following...</div>
              ) : modalUsers.length > 0 ? (
                <div className="modal-users-list">
                  {modalUsers.map(u => (
                    <div key={u._id} className="modal-user-card">
                      <div className="modal-user-avatar" onClick={() => { setShowFollowingModal(false); navigate(`/author/${u._id}`); }}>
                        <img src={u.profilePhoto || u.profileImage || 'https://via.placeholder.com/150'} alt={u.username} />
                      </div>
                      <div className="modal-user-info" onClick={() => { setShowFollowingModal(false); navigate(`/author/${u._id}`); }}>
                        <div className="modal-user-username">{u.username}</div>
                        <div className="modal-user-bio">{u.bio || "No bio yet."}</div>
                      </div>
                      <div className="modal-user-actions">
                        {authUser && authUser._id.toString() !== u._id.toString() && (
                          <button 
                            className={`modal-follow-btn ${myFollowingMap[u._id.toString()] ? 'following' : 'follow'}`}
                            onClick={() => toggleModalFollow(u._id.toString())}
                          >
                            {myFollowingMap[u._id.toString()] ? 'Following' : 'Follow'}
                          </button>
                        )}
                        <button className="modal-visit-btn" onClick={() => { setShowFollowingModal(false); navigate(`/author/${u._id}`); }}>
                          Visit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="modal-empty-state">Not following anyone yet.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT PROFILE MODAL ── */}
      {showEditModal && (
        <div className="edit-modal-overlay">
          <div className="edit-modal-content">
            <div className="edit-modal-header">
              <h3>Edit Profile</h3>
              <button className="close-modal-btn" onClick={() => setShowEditModal(false)}>✕</button>
            </div>

            <div className="edit-field">
              <label>Profile Bio</label>
              <textarea 
                className="edit-textarea" 
                placeholder="Fantasy writer, sci-fi lover, and collaborative storyteller."
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                maxLength={500}
              />
              <span style={{ alignSelf: 'flex-end', fontSize: '12px', color: 'var(--secondary-text)' }}>
                {editBio.length} / 500 characters
              </span>
            </div>

            <div className="edit-field">
              <label>Profile Picture</label>
              <div className="photo-edit-options">
                <button className="modal-btn cancel" onClick={triggerFileInput} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  📂 Upload Photo
                </button>
                {profile.profilePhoto && (
                  <button className="modal-btn cancel" onClick={handlePhotoRemove} style={{ color: '#e63946', borderColor: '#e63946' }}>
                    🗑 Remove Current
                  </button>
                )}
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  style={{ display: 'none' }} 
                  onChange={handlePhotoUpload}
                  accept="image/*"
                />
              </div>
            </div>

            <div className="modal-actions">
              <button className="modal-btn cancel" onClick={() => setShowEditModal(false)}>Cancel</button>
              <button 
                className="modal-btn save" 
                onClick={handleSaveProfileDetails}
                disabled={updatingProfile}
              >
                {updatingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default AuthorProfile;
