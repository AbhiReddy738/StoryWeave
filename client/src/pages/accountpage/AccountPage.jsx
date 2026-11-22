import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../config';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import LazyImage from '../../components/LazyImage';
import SkeletonCard from '../../components/SkeletonCard';
import ContentCard from '../../components/ContentCard';
import { 
  User, 
  Mail, 
  Calendar, 
  BookOpen, 
  Music, 
  Laugh, 
  Sparkles, 
  Bookmark, 
  Heart, 
  Trash2, 
  ExternalLink,
  Camera,
  CheckCircle,
  Clock,
  Layers
} from 'lucide-react';
import './AccountPage.css';

const AccountPage = ({ collapsed }) => {
  const { user: authUser, token, login: updateAuthSession } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  // Helper to read initial user from authUser or localStorage
  const getInitialUser = () => {
    if (authUser) return authUser;
    try {
      const stored = localStorage.getItem('user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  };

  const initialUser = getInitialUser();

  const resolveUserId = () => {
    return authUser?._id || authUser?.id || initialUser?._id || initialUser?.id || null;
  };

  // Profile and Auth States
  const [userId, setUserId] = useState(() => resolveUserId());
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [profile, setProfile] = useState(() => {
    const u = initialUser || {};
    return {
      username: u.username || '',
      email: u.email || '',
      authorName: u.authorName || u.name || '',
      interests: u.interests || '',
      bio: u.bio || '',
      profileImage: u.profileImage || u.profilePhoto || u.avatar || '',
      followersCount: u.followersCount ?? (Array.isArray(u.followers) ? u.followers.length : 0),
      followingCount: u.followingCount ?? (Array.isArray(u.following) ? u.following.length : 0),
      createdAt: u.createdAt || null
    };
  });

  // Track followed user IDs for real-time toggle in modals
  const [myFollowingIds, setMyFollowingIds] = useState(() => {
    const u = initialUser || {};
    const flw = u.following || [];
    return flw.map(item => String(typeof item === 'string' ? item : item?._id || item?.id || '')).filter(Boolean);
  });

  // Action Feedback Toast
  const [actionFeedback, setActionFeedback] = useState('');
  const [feedbackType, setFeedbackType] = useState('success');

  const showFeedback = (msg, type = 'success') => {
    setActionFeedback(msg);
    setFeedbackType(type);
    setTimeout(() => setActionFeedback(''), 3500);
  };

  // Main Tabs: 'my-posts' | 'contributions' | 'saved-liked'
  const [mainTab, setMainTab] = useState('my-posts');

  // Sub-filter for My Posts: 'all' | 'stories' | 'songs' | 'memes'
  const [postSubFilter, setPostSubFilter] = useState('all');

  // Sub-filter for Saved / Liked: 'all' | 'saved' | 'liked'
  const [savedLikedSubFilter, setSavedLikedSubFilter] = useState('all');

  // Content Data
  const [myStories, setMyStories] = useState([]);
  const [mySongs, setMySongs] = useState([]);
  const [myMemes, setMyMemes] = useState([]);
  const [contributions, setContributions] = useState([]);
  const [savedItems, setSavedItems] = useState({ stories: [], songs: [], memes: [] });
  const [likedItems, setLikedItems] = useState({ stories: [], songs: [], memes: [] });
  const [readingHistory, setReadingHistory] = useState([]);

  // Modals States
  const [showFollowersModal, setShowFollowersModal] = useState(false);
  const [showFollowingModal, setShowFollowingModal] = useState(false);
  const [followersList, setFollowersList] = useState([]);
  const [followingList, setFollowingList] = useState([]);
  const [loadingList, setLoadingList] = useState(false);

  // Status Toggling Tracking
  const [statusTogglingId, setStatusTogglingId] = useState(null);

  // Auth protection check
  useEffect(() => {
    const resolved = resolveUserId();
    if (resolved) {
      setUserId(resolved);
    } else {
      setError('Please log in to access your account.');
      setLoading(false);
      navigate('/login', { replace: true });
    }
  }, [authUser, navigate]);

  // Fetch Reading History
  useEffect(() => {
    if (!token) return;
    axios.get(`${API_BASE_URL}/user/history`, {
      headers: { Authorization: `Bearer ${token}` }
    }).then(res => {
      setReadingHistory(res.data || []);
    }).catch(err => {
      console.warn('[DEBUG - CLIENT] Failed to fetch reading history:', err.message);
    });
  }, [token]);

  // Fetch User Profile on Mount
  useEffect(() => {
    const currentUid = userId || resolveUserId();
    if (!currentUid) return;

    const fetchProfile = async () => {
      try {
        const profileRes = await axios.get(`${API_BASE_URL}/user/${currentUid}`);
        const user = profileRes.data;
        if (user) {
          const updatedProfile = {
            username: user.username || authUser?.username || '',
            email: user.email || authUser?.email || '',
            authorName: user.authorName || user.name || '',
            interests: user.interests || '',
            bio: user.bio || '',
            profileImage: user.profileImage || user.profilePhoto || user.avatar || '',
            followersCount: user.followersCount ?? (Array.isArray(user.followers) ? user.followers.length : 0),
            followingCount: user.followingCount ?? (Array.isArray(user.following) ? user.following.length : 0),
            createdAt: user.createdAt || null
          };
          setProfile(updatedProfile);

          if (Array.isArray(user.following)) {
            setMyFollowingIds(user.following.map(item => String(typeof item === 'string' ? item : item?._id || item?.id || '')).filter(Boolean));
          }

          if (token && updateAuthSession) {
            updateAuthSession(token, {
              ...(authUser || {}),
              ...user,
              _id: user._id || currentUid,
              id: user._id || currentUid
            });
          }
        }
      } catch (err) {
        console.error('Failed to load profile details:', err);
      }
    };

    fetchProfile();
  }, [userId, authUser, token]);

  // Fetch User Posts (Stories, Songs, Memes)
  useEffect(() => {
    if (!userId) return;

    const fetchMyPosts = async () => {
      setLoading(true);
      try {
        const [storiesRes, songsRes, memesRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/user/posts/${userId}`).catch(() => ({ data: [] })),
          axios.get(`${API_BASE_URL}/user/songs/${userId}`).catch(() => ({ data: [] })),
          axios.get(`${API_BASE_URL}/user/memes/${userId}`).catch(() => ({ data: [] }))
        ]);

        const storiesData = (storiesRes.data || []).map(s => ({ ...s, postType: 'story' }));
        const songsData = (songsRes.data || []).map(s => ({ ...s, postType: 'song' }));
        const memesData = (memesRes.data || []).map(m => ({ ...m, postType: 'meme' }));

        setMyStories(storiesData);
        setMySongs(songsData);
        setMyMemes(memesData);
      } catch (err) {
        console.error('Failed to fetch user posts:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchMyPosts();
  }, [userId]);

  // Fetch Contributions
  useEffect(() => {
    if (!userId) return;

    const fetchContributions = async () => {
      try {
        const res = await axios.get(`${API_BASE_URL}/user/my-contributions/${userId}`);
        setContributions(res.data || []);
      } catch (err) {
        console.error('Failed to fetch contributions:', err);
      }
    };

    fetchContributions();
  }, [userId]);

  // Fetch Saved & Liked
  useEffect(() => {
    if (!userId || !token) return;

    const fetchSavedAndLiked = async () => {
      try {
        const [savedRes, likedRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/user/saved-all/${userId}`, {
            headers: { Authorization: `Bearer ${token}` }
          }).catch(() => ({ data: { stories: [], songs: [], memes: [] } })),
          axios.get(`${API_BASE_URL}/user/liked-all/${userId}`, {
            headers: { Authorization: `Bearer ${token}` }
          }).catch(() => ({ data: { stories: [], songs: [], memes: [] } }))
        ]);

        setSavedItems(savedRes.data || { stories: [], songs: [], memes: [] });
        setLikedItems(likedRes.data || { stories: [], songs: [], memes: [] });
      } catch (err) {
        console.error('Failed to fetch saved and liked items:', err);
      }
    };

    fetchSavedAndLiked();
  }, [userId, token]);

  // Followers / Following Modals
  const fetchFollowers = async () => {
    const currentUid = userId || resolveUserId();
    if (!currentUid) return;
    setLoadingList(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/user/followers/${currentUid}`);
      setFollowersList(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Error fetching followers:', err);
      setFollowersList([]);
    } finally {
      setLoadingList(false);
    }
  };

  const fetchFollowing = async () => {
    const currentUid = userId || resolveUserId();
    if (!currentUid) return;
    setLoadingList(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/user/following/${currentUid}`);
      const list = Array.isArray(res.data) ? res.data : [];
      setFollowingList(list);
      setMyFollowingIds(list.map(u => String(u._id || u.id)).filter(Boolean));
    } catch (err) {
      console.error('Error fetching following list:', err);
      setFollowingList([]);
    } finally {
      setLoadingList(false);
    }
  };

  const handleOpenFollowers = () => {
    setShowFollowersModal(true);
    fetchFollowers();
  };

  const handleOpenFollowing = () => {
    setShowFollowingModal(true);
    fetchFollowing();
  };

  // Follow / Unfollow inside Modals in Real Time
  const handleModalFollowToggle = async (targetUser) => {
    const targetId = String(targetUser._id || targetUser.id || '');
    const currentUid = String(userId || resolveUserId() || '');
    if (!targetId || targetId === currentUid) return;

    const isCurrentlyFollowing = myFollowingIds.includes(targetId);

    // Optimistically update follow status and counts
    if (isCurrentlyFollowing) {
      setMyFollowingIds(prev => prev.filter(id => id !== targetId));
      setProfile(prev => ({
        ...prev,
        followingCount: Math.max(0, (prev.followingCount || 1) - 1)
      }));
    } else {
      setMyFollowingIds(prev => [...prev, targetId]);
      setProfile(prev => ({
        ...prev,
        followingCount: (prev.followingCount || 0) + 1
      }));
    }

    try {
      const endpoint = isCurrentlyFollowing
        ? `${API_BASE_URL}/user/unfollow/${targetId}`
        : `${API_BASE_URL}/user/follow/${targetId}`;

      const res = await axios.post(endpoint, {}, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });

      showFeedback(res.data?.message || (isCurrentlyFollowing ? 'Unfollowed successfully' : 'Followed successfully'), 'success');

      if (res.data?.following && updateAuthSession) {
        updateAuthSession(token, {
          ...(authUser || {}),
          following: res.data.following,
          followingCount: res.data.following.length
        });
      }
    } catch (err) {
      console.error('Error toggling follow:', err);
      // Revert optimistic update
      if (isCurrentlyFollowing) {
        setMyFollowingIds(prev => [...prev, targetId]);
        setProfile(prev => ({
          ...prev,
          followingCount: (prev.followingCount || 0) + 1
        }));
      } else {
        setMyFollowingIds(prev => prev.filter(id => id !== targetId));
        setProfile(prev => ({
          ...prev,
          followingCount: Math.max(0, (prev.followingCount || 1) - 1)
        }));
      }
      showFeedback(err.response?.data?.message || 'Failed to update follow status.', 'error');
    }
  };

  // Profile Edit / Save
  const handleChange = (e) => {
    setProfile({
      ...profile,
      [e.target.name]: e.target.value
    });
  };

  const handleEditSave = async () => {
    if (editing) {
      try {
        setLoading(true);
        const currentUid = userId || resolveUserId();
        const res = await axios.put(`${API_BASE_URL}/user/update/${currentUid}`, {
          username: profile.username,
          authorName: profile.authorName,
          name: profile.authorName,
          interests: profile.interests,
          bio: profile.bio,
          profileImage: profile.profileImage,
          profilePhoto: profile.profileImage,
          avatar: profile.profileImage
        }, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        
        // Sync with Auth Context & localStorage
        const updatedUser = res.data.user || {
          ...(authUser || {}),
          username: profile.username,
          authorName: profile.authorName,
          name: profile.authorName,
          interests: profile.interests,
          bio: profile.bio,
          profileImage: profile.profileImage,
          profilePhoto: profile.profileImage,
          avatar: profile.profileImage
        };
        updateAuthSession(token, updatedUser);
        showFeedback(res.data.message || 'Profile saved successfully!', 'success');
      } catch (err) {
        showFeedback('Failed to save profile. Please try again.', 'error');
      } finally {
        setLoading(false);
      }
    }
    setEditing(!editing);
  };

  // Avatar Upload
  const triggerFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('profileImage', file);

    try {
      setLoading(true);
      const uploadRes = await axios.post(`${API_BASE_URL}/user/upload`, formData, {
        headers: { 
          'Content-Type': 'multipart/form-data',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      });
      const photoUrl = uploadRes.data?.url || uploadRes.data?.profileImage || uploadRes.data?.profilePhoto;

      setProfile(prev => ({
        ...prev,
        profileImage: photoUrl,
        profilePhoto: photoUrl,
        avatar: photoUrl
      }));

      // Ensure MongoDB document is also updated via PUT /api/user/update/${userId} to guarantee persistence
      const currentUid = userId || resolveUserId();
      if (currentUid && photoUrl) {
        await axios.put(`${API_BASE_URL}/user/update/${currentUid}`, {
          profileImage: photoUrl,
          profilePhoto: photoUrl,
          avatar: photoUrl
        }, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }).catch(err => console.warn('Sync update warning:', err.message));
      }

      // Sync with Auth Context & localStorage
      if (token && updateAuthSession) {
        updateAuthSession(token, {
          ...(uploadRes.data?.user || authUser || {}),
          profileImage: photoUrl,
          profilePhoto: photoUrl,
          avatar: photoUrl
        });
      }

      showFeedback("Profile photo updated and saved successfully! 🎉", 'success');
    } catch (err) {
      console.error('Failed to upload image:', err);
      showFeedback('Failed to upload image.', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Toggle Contribution Status for a post (Stories, Songs, Memes)
  const handleTogglePostStatus = async (post) => {
    const isSong = post.postType === 'song';
    const isMeme = post.postType === 'meme';
    const currentStatus = post.contributionStatus || 'active';
    const newStatus = currentStatus === 'active' ? 'ended' : 'active';
    const postId = post._id;

    setStatusTogglingId(postId);

    // Optimistic UI updates
    const updater = list => list.map(item => 
      item._id === postId ? { ...item, contributionStatus: newStatus, allowContributions: newStatus === 'active' } : item
    );

    if (isSong) setMySongs(updater);
    else if (isMeme) setMyMemes(updater);
    else setMyStories(updater);

    showFeedback(`Status updated to ${newStatus === 'active' ? 'Active' : 'Ended'}`, 'success');

    try {
      const endpoint = isSong 
        ? `${API_BASE_URL}/song/${postId}/status`
        : isMeme 
        ? `${API_BASE_URL}/memes/${postId}/status`
        : `${API_BASE_URL}/story/${postId}/status`;

      await axios.patch(endpoint, { contributionStatus: newStatus });
    } catch (err) {
      console.error('Failed to toggle contribution status:', err);
      // Revert on error
      const reverter = list => list.map(item => 
        item._id === postId ? { ...item, contributionStatus: currentStatus, allowContributions: currentStatus === 'active' } : item
      );
      if (isSong) setMySongs(reverter);
      else if (isMeme) setMyMemes(reverter);
      else setMyStories(reverter);

      showFeedback(err.response?.data?.message || 'Failed to update status. Please try again.', 'error');
    } finally {
      setStatusTogglingId(null);
    }
  };

  // Delete Post Handler
  const handleDeletePost = async (post) => {
    const isSong = post.postType === 'song';
    const isMeme = post.postType === 'meme';
    const typeLabel = isSong ? 'song' : isMeme ? 'meme' : 'story';

    if (!window.confirm(`Are you sure you want to permanently delete this ${typeLabel}?`)) {
      return;
    }

    try {
      if (isSong) {
        await axios.delete(`${API_BASE_URL}/song/${post._id}`);
        setMySongs(prev => prev.filter(p => p._id !== post._id));
      } else if (isMeme) {
        await axios.delete(`${API_BASE_URL}/memes/${post._id}`);
        setMyMemes(prev => prev.filter(p => p._id !== post._id));
      } else {
        await axios.delete(`${API_BASE_URL}/story/delete/${post._id}`);
        setMyStories(prev => prev.filter(p => p._id !== post._id));
      }
      showFeedback(`${typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1)} deleted successfully!`, 'success');
    } catch (err) {
      showFeedback(`Failed to delete ${typeLabel}. Please try again.`, 'error');
    }
  };

  // Remove from Saved Handler
  const handleRemoveSaved = async (item, type) => {
    try {
      if (type === 'story') {
        await axios.post(`${API_BASE_URL}/story/unsave/${item._id || item.id}`, { userId });
        setSavedItems(prev => ({ ...prev, stories: prev.stories.filter(s => (s._id || s.id) !== (item._id || item.id)) }));
      } else if (type === 'song') {
        await axios.post(`${API_BASE_URL}/song/unsave/${item._id || item.id}`, { userId });
        setSavedItems(prev => ({ ...prev, songs: prev.songs.filter(s => (s._id || s.id) !== (item._id || item.id)) }));
      } else if (type === 'meme') {
        await axios.post(`${API_BASE_URL}/memes/${item._id || item.id}/save`);
        setSavedItems(prev => ({ ...prev, memes: prev.memes.filter(m => (m._id || m.id) !== (item._id || item.id)) }));
      }
      showFeedback('Removed from saved items', 'success');
    } catch (err) {
      showFeedback('Failed to remove item', 'error');
    }
  };

  // Helper: Format Joined Date
  const formatJoinedDate = (dateVal) => {
    if (!dateVal) return 'StoryWeave Creator';
    const date = new Date(dateVal);
    return `Joined ${date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`;
  };

  // Helper: Initials Avatar
  const getInitials = (name) => {
    if (!name) return 'SW';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  // Compute filtered posts for "My Posts" tab
  const getFilteredMyPosts = () => {
    if (postSubFilter === 'stories') return myStories;
    if (postSubFilter === 'songs') return mySongs;
    if (postSubFilter === 'memes') return myMemes;
    return [...myStories, ...mySongs, ...myMemes].sort(
      (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
    );
  };

  // Compute items for "Saved / Liked" tab
  const getFilteredSavedLiked = () => {
    const allSaved = [
      ...savedItems.stories.map(s => ({ ...s, postType: 'story', isSavedItem: true })),
      ...savedItems.songs.map(s => ({ ...s, postType: 'song', isSavedItem: true })),
      ...savedItems.memes.map(m => ({ ...m, postType: 'meme', isSavedItem: true }))
    ];

    const allLiked = [
      ...likedItems.stories.map(s => ({ ...s, postType: 'story', isLikedItem: true })),
      ...likedItems.songs.map(s => ({ ...s, postType: 'song', isLikedItem: true })),
      ...likedItems.memes.map(m => ({ ...m, postType: 'meme', isLikedItem: true }))
    ];

    if (savedLikedSubFilter === 'saved') return allSaved;
    if (savedLikedSubFilter === 'liked') return allLiked;

    // Deduplicate items that are both saved and liked
    const seen = new Set();
    const combined = [];
    [...allSaved, ...allLiked].forEach(item => {
      const key = `${item.postType}-${item._id || item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    });
    return combined;
  };

  const renderFollowModal = (title, list, isOpen, onClose) => {
    if (!isOpen) return null;
    return (
      <div className="account-modal-overlay" onClick={onClose}>
        <div className="account-modal-content" onClick={(e) => e.stopPropagation()}>
          <div className="account-modal-header">
            <h3>{title}</h3>
            <button className="account-modal-close" onClick={onClose}>✕</button>
          </div>
          
          <div className="account-modal-body">
            {loadingList ? (
              <div className="account-modal-loading">
                <div className="story-spinner" />
                <p>Loading...</p>
              </div>
            ) : list.length === 0 ? (
              <div className="account-modal-empty">
                <span>👥</span>
                <p>No users found.</p>
              </div>
            ) : (
              <div className="account-modal-list">
                {list.map((u) => (
                  <div key={u._id} className="account-modal-item">
                    <div 
                      className="account-modal-user-photo" 
                      onClick={() => { onClose(); navigate(`/author/${u._id}`); }}
                    >
                      <LazyImage
                        src={u.profilePhoto || u.profileImage}
                        alt={u.username}
                        fallback="https://via.placeholder.com/150"
                      />
                    </div>
                    <div className="account-modal-user-info">
                      <div 
                        className="account-modal-username" 
                        onClick={() => { onClose(); navigate(`/author/${u._id}`); }}
                      >
                        {u.username}
                      </div>
                      <p className="account-modal-user-bio">{u.bio || "No bio available"}</p>
                    </div>
                    <div className="account-modal-user-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      {String(u._id || u.id) !== String(userId || resolveUserId()) && (
                        <button 
                          className={`account-modal-follow-toggle-btn ${myFollowingIds.includes(String(u._id || u.id)) ? 'following' : ''}`}
                          style={{
                            padding: '6px 14px',
                            borderRadius: '20px',
                            fontSize: '12px',
                            fontWeight: '600',
                            cursor: 'pointer',
                            border: myFollowingIds.includes(String(u._id || u.id)) ? '1px solid var(--border-color, #e2e8f0)' : 'none',
                            background: myFollowingIds.includes(String(u._id || u.id)) ? 'transparent' : 'var(--accent-color, #6366f1)',
                            color: myFollowingIds.includes(String(u._id || u.id)) ? 'var(--text-color, #333)' : '#fff',
                            transition: 'all 0.2s ease'
                          }}
                          onClick={() => handleModalFollowToggle(u)}
                        >
                          {myFollowingIds.includes(String(u._id || u.id)) ? 'Following' : 'Follow'}
                        </button>
                      )}
                      <button 
                        className="account-modal-visit-btn"
                        onClick={() => { onClose(); navigate(`/author/${u._id || u.id}`); }}
                      >
                        Visit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const totalMyPostsCount = myStories.length + mySongs.length + myMemes.length;
  const filteredMyPosts = getFilteredMyPosts();
  const filteredSavedLiked = getFilteredSavedLiked();

  return (
    <div className="account-page">
      <div className={`account-container ${collapsed ? 'account-expanded' : ''}`}>
        
        {/* Loading Overlay */}
        {loading && !userId && (
          <div className="loading-state" style={{ color: 'var(--text-color)', textAlign: 'center', marginTop: '60px', fontSize: '18px' }}>
            Loading user profile...
          </div>
        )}

        {/* Action Feedback Banner */}
        {actionFeedback && (
          <div className={`account-feedback-banner ${feedbackType}`}>
            {actionFeedback}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            USER PROFILE CARD (DISPLAY & EDITING)
           ══════════════════════════════════════════════════════════ */}
        <div className="profile-card">
          <div className="profile-left">
            <div className="profile-photo-wrapper">
              {profile.profileImage ? (
                <div className="profile-photo">
                  <LazyImage
                    src={profile.profileImage}
                    alt={profile.username}
                    fallback="https://via.placeholder.com/250"
                  />
                </div>
              ) : (
                <div className="profile-initials-badge" title={profile.username}>
                  {getInitials(profile.authorName || profile.username)}
                </div>
              )}
            </div>

            {editing && (
              <>
                <button className="change-photo-btn" onClick={triggerFileInput}>
                  <Camera size={14} style={{ marginRight: '6px' }} /> Change Photo
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                  accept="image/*"
                />
              </>
            )}

            <button
              className={`edit-btn ${editing ? 'save-mode' : ''}`}
              onClick={handleEditSave}
            >
              {editing ? 'Save Profile' : 'Edit Profile'}
            </button>

            <button
              className="view-public-btn"
              onClick={() => {
                const targetId = userId || resolveUserId();
                if (targetId) {
                  navigate(`/author/${targetId}`);
                } else {
                  showFeedback('User profile ID not found.', 'error');
                }
              }}
              title="View Public Profile"
            >
              <ExternalLink size={14} style={{ marginRight: '6px' }} /> Public Profile
            </button>
          </div>

          <div className="profile-right">
            {/* User Credentials & Stats Header */}
            <div className="profile-header-meta">
              <div className="profile-identity">
                <div className="profile-names-row">
                  <h1 className="profile-main-name">
                    {profile.authorName || profile.username || 'StoryWeaver'}
                  </h1>
                  {profile.authorName && profile.authorName !== profile.username && (
                    <span className="profile-handle">@{profile.username}</span>
                  )}
                </div>
                
                {/* Email Display */}
                <div className="profile-meta-item email-meta" title="User Email">
                  <Mail size={15} />
                  <span>{profile.email || 'No email provided'}</span>
                </div>

                {/* Join Date */}
                <div className="profile-meta-item date-meta" title="Account Join Date">
                  <Calendar size={15} />
                  <span>{formatJoinedDate(profile.createdAt)}</span>
                </div>
              </div>

              {/* Followers / Following Stats */}
              <div className="account-follow-stats">
                <div className="account-stat-box" onClick={handleOpenFollowers}>
                  <span className="stat-count">{profile.followersCount || 0}</span>
                  <span className="stat-label">Followers</span>
                </div>
                <div className="account-stat-box" onClick={handleOpenFollowing}>
                  <span className="stat-count">{profile.followingCount || 0}</span>
                  <span className="stat-label">Following</span>
                </div>
              </div>
            </div>

            {/* Editing Inputs or View Display */}
            {editing ? (
              <div className="profile-edit-form">
                <div className="profile-field-group">
                  <label>Username</label>
                  <input
                    className="info-input"
                    name="username"
                    placeholder="Username"
                    value={profile.username}
                    onChange={handleChange}
                  />
                </div>

                <div className="profile-field-group">
                  <label>Display / Author Name</label>
                  <input
                    className="info-input"
                    name="authorName"
                    placeholder="Author Name"
                    value={profile.authorName}
                    onChange={handleChange}
                  />
                </div>

                <div className="profile-field-group">
                  <label>Interests & Genres</label>
                  <input
                    className="info-input"
                    name="interests"
                    placeholder="e.g. Fantasy, Sci-Fi, Hip-Hop, Memes"
                    value={profile.interests}
                    onChange={handleChange}
                  />
                </div>

                <div className="profile-field-group">
                  <label>Bio</label>
                  <textarea
                    className="bio-input"
                    name="bio"
                    placeholder="Tell the community about yourself, your stories, or your musical journey..."
                    value={profile.bio}
                    onChange={handleChange}
                  />
                </div>
              </div>
            ) : (
              <div className="profile-view-content">
                {profile.interests && (
                  <div className="profile-interests-chips">
                    <span className="interest-heading">Interests:</span>
                    {profile.interests.split(',').map((tag, idx) => (
                      <span key={idx} className="interest-chip">
                        {tag.trim()}
                      </span>
                    ))}
                  </div>
                )}

                <div className="profile-bio-box">
                  <p className="bio-text">
                    {profile.bio || "No bio provided yet. Click 'Edit Profile' to introduce yourself!"}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════
            CONTINUE READING HISTORY (OPTIONAL DASHBOARD WIDGET)
           ══════════════════════════════════════════════════════════ */}
        {readingHistory.length > 0 && (
          <div className="continue-reading-section">
            <h3 className="section-subheading">
              <Clock size={18} /> Continue Reading
            </h3>
            <div className="continue-reading-grid">
              {readingHistory.slice(0, 4).map((item) => (
                <div
                  key={item._id || item.contentId}
                  className="continue-reading-card"
                  onClick={() => navigate(item.contentType === 'song' ? `/lyrics/${item.slug}` : `/card/${item.slug}`)}
                >
                  <div className="continue-reading-type">
                    {item.contentType === 'song' ? '🎵 Lyrics' : '📖 Story'} • {item.genre || 'General'}
                  </div>
                  <div className="continue-reading-title">{item.title}</div>
                  <div className="continue-reading-author">by {item.author || 'Unknown'}</div>
                  <div className="continue-reading-date">
                    Viewed {new Date(item.viewedAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            USER CONTENT PRIMARY TABS
           ══════════════════════════════════════════════════════════ */}
        <div className="account-primary-tabs">
          <button
            className={`account-tab-btn ${mainTab === 'my-posts' ? 'active' : ''}`}
            onClick={() => setMainTab('my-posts')}
          >
            <Layers size={18} />
            <span>My Posts ({totalMyPostsCount})</span>
          </button>

          <button
            className={`account-tab-btn ${mainTab === 'contributions' ? 'active' : ''}`}
            onClick={() => setMainTab('contributions')}
          >
            <Sparkles size={18} />
            <span>Contributions ({contributions.length})</span>
          </button>

          <button
            className={`account-tab-btn ${mainTab === 'saved-liked' ? 'active' : ''}`}
            onClick={() => setMainTab('saved-liked')}
          >
            <Bookmark size={18} />
            <span>Saved / Liked</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════
            TAB 1: MY POSTS (Stories, Songs, Memes with Active/Ended Toggle)
           ══════════════════════════════════════════════════════════ */}
        {mainTab === 'my-posts' && (
          <div className="account-tab-content">
            {/* Sub-filter chips */}
            <div className="account-subfilters">
              <button
                className={`subfilter-pill ${postSubFilter === 'all' ? 'active' : ''}`}
                onClick={() => setPostSubFilter('all')}
              >
                All ({totalMyPostsCount})
              </button>
              <button
                className={`subfilter-pill ${postSubFilter === 'stories' ? 'active' : ''}`}
                onClick={() => setPostSubFilter('stories')}
              >
                📖 Stories ({myStories.length})
              </button>
              <button
                className={`subfilter-pill ${postSubFilter === 'songs' ? 'active' : ''}`}
                onClick={() => setPostSubFilter('songs')}
              >
                🎵 Songs ({mySongs.length})
              </button>
              <button
                className={`subfilter-pill ${postSubFilter === 'memes' ? 'active' : ''}`}
                onClick={() => setPostSubFilter('memes')}
              >
                🎭 Memes ({myMemes.length})
              </button>
            </div>

            {loading && filteredMyPosts.length === 0 ? (
              <div className="content-grid">
                <SkeletonCard type="story" />
                <SkeletonCard type="story" />
                <SkeletonCard type="story" />
              </div>
            ) : filteredMyPosts.length === 0 ? (
              <div className="empty-account-box">
                <p>You haven't posted any {postSubFilter === 'all' ? 'content' : postSubFilter} yet.</p>
                <button className="primary-action-btn" onClick={() => navigate('/post')}>
                  Create New Post
                </button>
              </div>
            ) : (
              <div className="content-grid">
                {filteredMyPosts.map((post) => {
                  const isSong = post.postType === 'song';
                  const isMeme = post.postType === 'meme';
                  const currentStatus = post.contributionStatus || 'active';
                  const isTogglingThis = statusTogglingId === post._id;

                  return (
                    <ContentCard
                      key={`${post.postType}-${post._id}`}
                      type={post.postType}
                      title={post.title || (isMeme ? 'Untitled Meme' : '')}
                      author={isSong ? (post.artistName || profile.authorName || profile.username) : (profile.authorName || profile.username)}
                      authorId={userId}
                      summary={isMeme ? post.description : post.summary}
                      coverImage={isMeme ? post.imageUrl : post.coverImage}
                      genre={isMeme ? 'Meme' : post.genre}
                      likes={isMeme ? (post.likes || []).length : (post.likes || 0)}
                      comments={isSong ? (post.contributions?.length || 0) : (post.comments?.length || 0)}
                      date={post.createdAt}
                      slug={post.slug}
                      id={post._id}
                      actionButton={
                        <div className="card-management-controls">
                          {/* Contribution Status Toggle Button */}
                          <button
                            className={`contribution-status-toggle ${currentStatus === 'active' ? 'status-active' : 'status-ended'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleTogglePostStatus(post);
                            }}
                            disabled={isTogglingThis}
                            title="Click to toggle contribution status"
                          >
                            {isTogglingThis ? (
                              '⏳ Updating...'
                            ) : currentStatus === 'active' ? (
                              '● Active (Click to End)'
                            ) : (
                              '■ Ended (Click to Reopen)'
                            )}
                          </button>

                          {/* Delete Button */}
                          <button
                            className="delete-icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePost(post);
                            }}
                            title="Delete this post"
                          >
                            <Trash2 size={13} style={{ marginRight: '4px' }} /> Delete
                          </button>
                        </div>
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 2: CONTRIBUTIONS (Stories, Songs, Memes Contributed To)
           ══════════════════════════════════════════════════════════ */}
        {mainTab === 'contributions' && (
          <div className="account-tab-content">
            {contributions.length === 0 ? (
              <div className="empty-account-box">
                <Sparkles size={36} style={{ color: 'var(--accent-color)', marginBottom: '12px' }} />
                <p>You haven't contributed to any stories, songs, or memes yet.</p>
                <button className="primary-action-btn" onClick={() => navigate('/')}>
                  Explore & Contribute
                </button>
              </div>
            ) : (
              <div className="contributions-history-grid">
                {contributions.map((c) => {
                  let statusColor = '#fbbf24';
                  let statusBg = 'rgba(251, 191, 36, 0.15)';
                  if (c.status === 'Accepted' || c.accepted) {
                    statusColor = '#4ade80';
                    statusBg = 'rgba(74, 222, 128, 0.15)';
                  } else if (c.status === 'Rejected') {
                    statusColor = '#ef4444';
                    statusBg = 'rgba(239, 68, 68, 0.15)';
                  }

                  const targetPath = c.type === 'song' 
                    ? `/lyrics/${c.storySlug || c.storyId}`
                    : c.type === 'meme'
                    ? `/meme/${c.storyId || c.memeId}`
                    : `/card/${c.storySlug || c.storyId}`;

                  return (
                    <div
                      key={c._id}
                      className="contrib-history-card"
                      onClick={() => navigate(targetPath)}
                    >
                      <div className="contrib-header">
                        <span className="contrib-parent-title">
                          {c.type === 'song' ? '🎵 Song: ' : c.type === 'meme' ? '🎭 Meme: ' : '📖 Story: '}
                          {c.storyTitle}
                        </span>
                        <span
                          className="status-badge"
                          style={{
                            background: statusBg,
                            color: statusColor,
                            fontSize: '11px',
                            padding: '4px 10px',
                            borderRadius: '12px',
                            fontWeight: 'bold'
                          }}
                        >
                          {c.status || 'Pending'}
                        </span>
                      </div>

                      <p className="contrib-text">
                        "{c.text?.length > 220 ? c.text.slice(0, 220) + '...' : c.text}"
                      </p>

                      <div className="contrib-footer">
                        <span>👍 {c.upvotes || 0} {c.upvotes === 1 ? 'upvote' : 'upvotes'}</span>
                        <span>📅 {new Date(c.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════
            TAB 3: SAVED / LIKED (Bookmarks & Liked Items)
           ══════════════════════════════════════════════════════════ */}
        {mainTab === 'saved-liked' && (
          <div className="account-tab-content">
            {/* Sub-filter chips */}
            <div className="account-subfilters">
              <button
                className={`subfilter-pill ${savedLikedSubFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSavedLikedSubFilter('all')}
              >
                All Saved & Liked
              </button>
              <button
                className={`subfilter-pill ${savedLikedSubFilter === 'saved' ? 'active' : ''}`}
                onClick={() => setSavedLikedSubFilter('saved')}
              >
                <Bookmark size={14} style={{ marginRight: '4px' }} /> Saved Items
              </button>
              <button
                className={`subfilter-pill ${savedLikedSubFilter === 'liked' ? 'active' : ''}`}
                onClick={() => setSavedLikedSubFilter('liked')}
              >
                <Heart size={14} style={{ marginRight: '4px' }} /> Liked Items
              </button>
            </div>

            {filteredSavedLiked.length === 0 ? (
              <div className="empty-account-box">
                <Bookmark size={36} style={{ color: 'var(--accent-color)', marginBottom: '12px' }} />
                <p>No {savedLikedSubFilter === 'all' ? 'saved or liked' : savedLikedSubFilter} items found.</p>
                <button className="primary-action-btn" onClick={() => navigate('/')}>
                  Browse Stories, Songs & Memes
                </button>
              </div>
            ) : (
              <div className="content-grid">
                {filteredSavedLiked.map((item) => {
                  const isSong = item.postType === 'song';
                  const isMeme = item.postType === 'meme';
                  const itemTitle = item.title || (isMeme ? 'Untitled Meme' : '');
                  const itemAuthor = isSong 
                    ? (item.artistName || item.author || 'Unknown') 
                    : isMeme 
                    ? (item.author?.name || item.author?.username || 'Unknown') 
                    : (item.author || 'Unknown');

                  return (
                    <ContentCard
                      key={`saved-liked-${item.postType}-${item._id || item.id}`}
                      type={item.postType}
                      title={itemTitle}
                      author={itemAuthor}
                      authorId={item.authorId || item.author?._id}
                      summary={isMeme ? item.description : item.summary}
                      coverImage={isMeme ? item.imageUrl : item.coverImage}
                      genre={isMeme ? 'Meme' : item.genre}
                      likes={isMeme ? (item.likes || []).length : (item.likes || 0)}
                      comments={isSong ? (item.contributions?.length || 0) : (item.comments?.length || 0)}
                      date={item.createdAt}
                      slug={item.slug}
                      id={item._id || item.id}
                      actionButton={
                        item.isSavedItem ? (
                          <button
                            className="remove-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSaved(item, item.postType);
                            }}
                          >
                            Remove
                          </button>
                        ) : null
                      }
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Followers / Following Modals */}
        {renderFollowModal("Followers", followersList, showFollowersModal, () => setShowFollowersModal(false))}
        {renderFollowModal("Following", followingList, showFollowingModal, () => setShowFollowingModal(false))}
      </div>
    </div>
  );
};

export default AccountPage;
