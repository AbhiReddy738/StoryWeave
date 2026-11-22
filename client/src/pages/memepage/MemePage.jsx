import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { API_BASE_URL } from '../../config';
import { useAuth } from '../../context/AuthContext.jsx';
import LazyImage from '../../components/LazyImage';
import { optimizeCloudinaryUrl } from '../../utils/imageOptimizer';
import {
  Heart,
  Bookmark,
  Share2,
  MessageSquare,
  Sparkles,
  Calendar,
  ArrowLeft,
  Send,
  Trash2,
  Eye,
  UserPlus,
  UserCheck,
  Check,
  X
} from 'lucide-react';
import './MemePage.css';

const MemePage = ({ collapsed }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: authUser } = useAuth();

  const [meme, setMeme] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Follow state
  const [isFollowingAuthor, setIsFollowingAuthor] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);

  // Likes & saves
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [saved, setSaved] = useState(false);

  // Active tab: 'comments' | 'contributions'
  const [activeTab, setActiveTab] = useState('comments');

  // Comments state
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [commentPosting, setCommentPosting] = useState(false);

  // Contributions state
  const [contributions, setContributions] = useState([]);
  const [contributionText, setContributionText] = useState('');
  const [contribPosting, setContribPosting] = useState(false);
  const [contributionStatus, setContributionStatus] = useState('active');
  const [statusToggling, setStatusToggling] = useState(false);

  // Toast message
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem('user')) || null;
    } catch {
      return null;
    }
  };

  const currentUser = authUser || getUser();

  // Fetch Meme Details
  useEffect(() => {
    if (!id) return;

    const fetchMeme = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await axios.get(`${API_BASE_URL}/memes/${id}`);
        const data = res.data;
        if (!data || !data._id) {
          throw new Error('Meme not found');
        }

        setMeme(data);
        const likesArr = data.likes || [];
        setLikeCount(likesArr.length);
        setComments(data.comments || []);
        setContributions(data.contributions || []);
        setContributionStatus(data.contributionStatus || (data.allowContributions === false ? 'ended' : 'active'));

        // Check if current user liked
        if (currentUser && currentUser._id) {
          const uid = currentUser._id.toString();
          const hasLiked = likesArr.some(u => (u._id || u).toString() === uid);
          setLiked(hasLiked);

          // Check if saved
          try {
            const saveRes = await axios.get(`${API_BASE_URL}/memes/is-saved/${data._id}/${currentUser._id}`);
            setSaved(Boolean(saveRes.data?.isSaved));
          } catch (saveErr) {
            console.warn('[DEBUG - CLIENT] Check saved error:', saveErr.message);
          }

          // Record viewing history
          axios.post(`${API_BASE_URL}/user/history`, {
            contentType: 'meme',
            contentId: data._id,
            title: data.title || 'Untitled Meme',
            slug: data._id,
            coverImage: data.imageUrl || '',
            genre: 'Meme',
            author: data.author?.name || data.author?.username || 'Unknown'
          }).catch(hErr => console.warn('[DEBUG - CLIENT] Reading history record error:', hErr.message));
        }

        // Check follow status for author
        const authorId = data.author?._id || data.author;
        if (currentUser && authorId && authorId.toString() !== currentUser._id?.toString()) {
          try {
            const followRes = await axios.get(`${API_BASE_URL}/user/follow-status/${authorId}`);
            setIsFollowingAuthor(Boolean(followRes.data?.isFollowing));
          } catch (fErr) {
            console.warn('[DEBUG - CLIENT] Follow status error:', fErr.message);
          }
        }
      } catch (err) {
        console.error('[DEBUG - CLIENT] Error loading meme:', err);
        setError('Meme not found or failed to load.');
      } finally {
        setLoading(false);
      }
    };

    fetchMeme();
  }, [id, currentUser?._id]);

  // Handle Like Toggle
  const handleLike = async () => {
    if (!currentUser) {
      alert('Please log in to like memes.');
      navigate('/login');
      return;
    }

    const prevLiked = liked;
    const prevCount = likeCount;
    setLiked(!prevLiked);
    setLikeCount(prevLiked ? prevCount - 1 : prevCount + 1);

    try {
      const res = await axios.post(`${API_BASE_URL}/memes/${id}/like`);
      if (res.data?.success) {
        setLiked(res.data.liked);
        setLikeCount(res.data.likes);
      }
    } catch (err) {
      // Revert on error
      setLiked(prevLiked);
      setLikeCount(prevCount);
      showToast('Failed to update like status');
    }
  };

  // Handle Save / Bookmark Toggle
  const handleSave = async () => {
    if (!currentUser) {
      alert('Please log in to save memes.');
      navigate('/login');
      return;
    }

    const prevSaved = saved;
    setSaved(!prevSaved);

    try {
      const res = await axios.post(`${API_BASE_URL}/memes/${id}/save`);
      if (res.data?.success) {
        setSaved(res.data.saved);
        showToast(res.data.saved ? '🎭 Meme Bookmarked!' : '🗑 Meme Removed from Saved');
      }
    } catch (err) {
      setSaved(prevSaved);
      showToast('Failed to bookmark meme');
    }
  };

  // Handle Follow Toggle
  const handleFollowToggle = async () => {
    const authorId = meme?.author?._id || meme?.author;
    if (!currentUser) {
      alert('Please log in to follow authors.');
      navigate('/login');
      return;
    }
    if (authorId?.toString() === currentUser._id?.toString()) {
      alert('You cannot follow yourself.');
      return;
    }

    const prevFollow = isFollowingAuthor;
    setIsFollowingAuthor(!prevFollow);
    setFollowLoading(true);

    try {
      const endpoint = prevFollow ? 'unfollow' : 'follow';
      await axios.post(`${API_BASE_URL}/user/${endpoint}/${authorId}`);
      showToast(!prevFollow ? 'Followed author' : 'Unfollowed author');
    } catch (err) {
      setIsFollowingAuthor(prevFollow);
      showToast('Follow action failed');
    } finally {
      setFollowLoading(false);
    }
  };

  // Handle Share Link
  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      showToast('Link copied to clipboard! 📋');
    }
  };

  // Handle Post Comment
  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      alert('Please log in to post comments.');
      navigate('/login');
      return;
    }
    if (!commentText.trim()) return;

    setCommentPosting(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/memes/${id}/comment`, {
        text: commentText.trim()
      });
      if (res.data?.comments) {
        setComments(res.data.comments);
      }
      setCommentText('');
      showToast('Comment posted! 💬');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to post comment');
    } finally {
      setCommentPosting(false);
    }
  };

  // Handle Delete Comment
  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      const res = await axios.delete(`${API_BASE_URL}/memes/${id}/comment/${commentId}`);
      if (res.data?.comments) {
        setComments(res.data.comments);
      } else {
        setComments(prev => prev.filter(c => (c._id || c.id) !== commentId));
      }
      showToast('Comment deleted 🗑');
    } catch (err) {
      showToast('Failed to delete comment');
    }
  };

  // Handle Submit Contribution
  const handlePostContribution = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      alert('Please log in to submit contributions.');
      navigate('/login');
      return;
    }
    if (!contributionText.trim()) return;

    setContribPosting(true);
    try {
      const res = await axios.post(`${API_BASE_URL}/memes/${id}/contribute`, {
        text: contributionText.trim()
      });
      if (res.data?.contribution) {
        setContributions(prev => [res.data.contribution, ...prev]);
      }
      setContributionText('');
      showToast('Contribution submitted for author review! 🚀');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit contribution');
    } finally {
      setContribPosting(false);
    }
  };

  // Handle Author Approve/Reject Contribution
  const handleUpdateContributionStatus = async (contribId, newStatus) => {
    try {
      const res = await axios.put(`${API_BASE_URL}/memes/${id}/contribute/${contribId}`, {
        status: newStatus
      });
      if (res.data?.contribution) {
        setContributions(prev =>
          prev.map(c => ((c._id || c.id) === contribId ? res.data.contribution : c))
        );
      }
      showToast(`Contribution ${newStatus}`);
    } catch (err) {
      showToast('Failed to update contribution status');
    }
  };

  if (loading) {
    return (
      <div className="meme-page">
        <div className={`meme-container ${collapsed ? 'meme-expanded' : ''}`}>
          <div style={{ textAlign: 'center', padding: '100px 0', fontSize: '20px', color: 'var(--secondary-text)' }}>
            ⏳ Loading meme...
          </div>
        </div>
      </div>
    );
  }

  if (error || !meme) {
    return (
      <div className="meme-page">
        <div className={`meme-container ${collapsed ? 'meme-expanded' : ''}`}>
          <div className="meme-content-wrap">
            <button className="meme-back-btn" onClick={() => navigate(-1)}>
              <ArrowLeft size={16} /> Back
            </button>
            <div className="meme-empty-box" style={{ marginTop: '40px' }}>
              <h2>⚠️ {error || 'Meme not found'}</h2>
              <button className="btn-outline" onClick={() => navigate('/')} style={{ marginTop: '16px' }}>
                Go to Home
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const authorObj = meme.author || {};
  const authorDisplayName = authorObj.name || authorObj.authorName || authorObj.username || meme.authorName || 'Unknown Author';
  const authorUsername = authorObj.username || authorObj.accountName?.replace('@', '') || '';
  const authorAvatar = authorObj.avatar || authorObj.profilePhoto || authorObj.profileImage || '';
  const authorIdVal = (authorObj._id || authorObj.id || meme.author)?.toString() || '';
  const currentUserId = (currentUser?._id || currentUser?.id)?.toString();
  const isOwner = Boolean(
    currentUser && (
      (authorIdVal && currentUserId && authorIdVal === currentUserId) ||
      (authorUsername && currentUser.username && authorUsername.toLowerCase() === currentUser.username.toLowerCase())
    )
  );

  const handleToggleContributionStatus = async () => {
    if (statusToggling || !isOwner) return;
    const newStatus = contributionStatus === 'active' ? 'ended' : 'active';
    setStatusToggling(true);
    // Optimistic UI update
    setContributionStatus(newStatus);
    setMeme(prev => ({ ...prev, contributionStatus: newStatus, allowContributions: newStatus === 'active' }));
    showToast(`Contribution status set to ${newStatus === 'active' ? 'Active' : 'Ended'}`);

    try {
      await axios.patch(`${API_BASE_URL}/memes/${id}/status`, {
        contributionStatus: newStatus
      });
    } catch (err) {
      console.error("Failed to toggle meme contribution status:", err);
      // Revert on error
      setContributionStatus(contributionStatus);
      setMeme(prev => ({ ...prev, contributionStatus, allowContributions: contributionStatus === 'active' }));
      showToast(err.response?.data?.message || "Failed to update contribution status. Please try again.");
    } finally {
      setStatusToggling(false);
    }
  };

  return (
    <div className="meme-page">
      <div className={`meme-container ${collapsed ? 'meme-expanded' : ''}`}>
        <div className="meme-content-wrap">

          {/* Back button */}
          <button className="meme-back-btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} /> Back to feed
          </button>

          {/* Author Header */}
          <div className="meme-author-header">
            <Link to={`/author/${authorIdVal || authorUsername}`} className="meme-author-info">
              {authorAvatar ? (
                <img src={optimizeCloudinaryUrl(authorAvatar, 120)} alt={authorDisplayName} className="meme-author-avatar" />
              ) : (
                <div className="meme-author-avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>
                  🎭
                </div>
              )}
              <div className="meme-author-names">
                <span className="meme-author-displayname">{authorDisplayName}</span>
                {authorUsername && (
                  <span className="meme-author-username">@{authorUsername}</span>
                )}
              </div>
            </Link>

            {!isOwner && (
              <button
                className={`meme-follow-btn ${isFollowingAuthor ? 'following' : ''}`}
                onClick={handleFollowToggle}
                disabled={followLoading}
              >
                {isFollowingAuthor ? (
                  <>
                    <UserCheck size={16} /> Following
                  </>
                ) : (
                  <>
                    <UserPlus size={16} /> Follow
                  </>
                )}
              </button>
            )}
          </div>

          {/* ══════════════════════════════════════════════════════════
              CENTERPIECE: SINGLE IMAGE ONLY
              (Acts as the centerpiece, NO secondary banners or covers)
             ══════════════════════════════════════════════════════════ */}
          <div className="meme-image-centerpiece">
            <img
              src={meme.imageUrl}
              alt={meme.title || 'Meme'}
              className="meme-display-img"
              loading="eager"
            />
          </div>

          {/* Title, Description & Action Bar */}
          <div className="meme-info-card">
            {meme.title && meme.title !== 'Untitled Meme' && (
              <h1 className="meme-title">{meme.title}</h1>
            )}

            {meme.description && (
              <p className="meme-description-text">{meme.description}</p>
            )}

            <div className="meme-action-bar">
              <div className="meme-action-buttons">
                <button
                  className={`meme-action-btn ${liked ? 'liked' : ''}`}
                  onClick={handleLike}
                  title={liked ? 'Unlike' : 'Like'}
                >
                  <Heart size={18} fill={liked ? '#ff4757' : 'none'} color={liked ? '#ff4757' : 'currentColor'} />
                  <span>{likeCount}</span>
                </button>

                <button
                  className={`meme-action-btn ${saved ? 'saved' : ''}`}
                  onClick={handleSave}
                  title={saved ? 'Remove Bookmark' : 'Bookmark Meme'}
                >
                  <Bookmark size={18} fill={saved ? 'var(--accent-color)' : 'none'} color={saved ? 'var(--accent-color)' : 'currentColor'} />
                  <span>{saved ? 'Saved' : 'Save'}</span>
                </button>

                <button
                  className="meme-action-btn"
                  onClick={handleShare}
                  title="Share Link"
                >
                  <Share2 size={18} />
                  <span>Share</span>
                </button>
              </div>

              <div className="meme-metadata-tags">
                <span className="meme-metadata-item">
                  <Eye size={15} /> {meme.views || 0} views
                </span>
                {meme.createdAt && (
                  <span className="meme-metadata-item">
                    <Calendar size={15} /> {new Date(meme.createdAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>

            {/* Author Contribution Status Toggle & Public Status Badge */}
            <div className="meme-status-badge-container" style={{ marginTop: '16px', display: 'flex', alignItems: 'center' }}>
              {isOwner ? (
                <button
                  className={`contribution-status-toggle ${contributionStatus === 'active' ? 'status-active' : 'status-ended'}`}
                  onClick={handleToggleContributionStatus}
                  disabled={statusToggling}
                  title="Click to toggle contribution status"
                >
                  {statusToggling ? (
                    '⏳ Updating...'
                  ) : contributionStatus === 'active' ? (
                    '● Active — Click to End'
                  ) : (
                    '■ Ended — Click to Reopen'
                  )}
                </button>
              ) : (
                <span className={`contribution-status-badge ${contributionStatus === 'active' ? 'status-active' : 'status-ended'}`}>
                  {contributionStatus === 'active' ? (
                    '● Active — Accepting Contributions'
                  ) : (
                    '■ Ended — Contributions Closed'
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Tabs: Comments & Contributions */}
          <div className="meme-tabs-container">
            <button
              className={`meme-tab-btn ${activeTab === 'comments' ? 'active' : ''}`}
              onClick={() => setActiveTab('comments')}
            >
              <MessageSquare size={17} />
              Comments ({(comments || []).length})
            </button>

            <button
              className={`meme-tab-btn ${activeTab === 'contributions' ? 'active' : ''}`}
              onClick={() => setActiveTab('contributions')}
            >
              <Sparkles size={17} />
              Remixes & Alternate Captions ({(contributions || []).length})
            </button>
          </div>

          {/* ══ TAB 1: COMMENTS ══════════════════════════════════════════ */}
          {activeTab === 'comments' && (
            <div className="meme-comments-section">
              <div className="meme-section-header">
                <h3 className="meme-section-title">
                  <MessageSquare size={20} /> Discussion
                </h3>
              </div>

              {/* Comment submission form */}
              <form className="meme-comment-form" onSubmit={handlePostComment}>
                <textarea
                  className="meme-input-textarea"
                  placeholder={currentUser ? "Write a comment..." : "Log in to join the discussion"}
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  disabled={!currentUser || commentPosting}
                />
                <button
                  type="submit"
                  className="meme-submit-btn"
                  disabled={!currentUser || !commentText.trim() || commentPosting}
                >
                  <Send size={15} /> {commentPosting ? 'Posting...' : 'Post Comment'}
                </button>
              </form>

              {/* Comments list */}
              <div className="meme-items-list">
                {(comments || []).length === 0 ? (
                  <div className="meme-empty-box">No comments yet. Be the first to start the banter!</div>
                ) : (
                  (comments || []).map((c) => {
                    const commentUser = c.user || {};
                    const cUserName = commentUser.name || commentUser.authorName || commentUser.username || c.username || 'Anonymous';
                    const cUserAvatar = commentUser.avatar || commentUser.profilePhoto || commentUser.profileImage || '';
                    const cUserId = commentUser._id || commentUser.id;
                    const canDelete = currentUser && (
                      (cUserId && currentUser._id?.toString() === cUserId.toString()) ||
                      isOwner
                    );

                    return (
                      <div key={c._id || c.id} className="meme-item-card">
                        <div className="meme-item-header">
                          <Link to={`/author/${cUserId || cUserName}`} className="meme-item-user">
                            {cUserAvatar ? (
                              <img src={optimizeCloudinaryUrl(cUserAvatar, 80)} alt={cUserName} className="meme-item-avatar" />
                            ) : (
                              <div className="meme-item-avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                👤
                              </div>
                            )}
                            <div>
                              <div className="meme-item-name" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                {cUserName}
                                {Boolean(
                                  (authorIdVal && cUserId && authorIdVal === cUserId.toString()) ||
                                  (authorUsername && cUserName && authorUsername.toLowerCase() === cUserName.toLowerCase()) ||
                                  (authorDisplayName && cUserName && authorDisplayName.toLowerCase() === cUserName.toLowerCase())
                                ) && (
                                  <span className="post-author-badge" style={{
                                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                    color: '#ffffff',
                                    fontSize: '10px',
                                    fontWeight: '700',
                                    padding: '1px 7px',
                                    borderRadius: '10px',
                                    textTransform: 'uppercase'
                                  }}>
                                    Author
                                  </span>
                                )}
                              </div>
                              {c.createdAt && (
                                <div className="meme-item-date">{new Date(c.createdAt).toLocaleDateString()}</div>
                              )}
                            </div>
                          </Link>

                          {canDelete && (
                            <button
                              className="meme-delete-comment-btn"
                              onClick={() => handleDeleteComment(c._id || c.id)}
                              title="Delete Comment"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                        <div className="meme-item-body">{c.text}</div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ══ TAB 2: CONTRIBUTIONS ══════════════════════════════════════ */}
          {activeTab === 'contributions' && (
            <div className="meme-contributions-section">
              <div className="meme-section-header">
                <h3 className="meme-section-title">
                  <Sparkles size={20} /> Community Remixes & Alternate Captions
                </h3>
              </div>

              {/* Contribution Form or Closed Notice */}
              {contributionStatus === 'active' ? (
                <form className="meme-contribute-form" onSubmit={handlePostContribution}>
                  <textarea
                    className="meme-input-textarea"
                    placeholder={currentUser ? "Suggest a funnier punchline, alternate caption, or meme remix..." : "Log in to submit a meme caption"}
                    rows={3}
                    value={contributionText}
                    onChange={(e) => setContributionText(e.target.value)}
                    disabled={!currentUser || contribPosting}
                  />
                  <button
                    type="submit"
                    className="meme-submit-btn"
                    disabled={!currentUser || !contributionText.trim() || contribPosting}
                  >
                    <Sparkles size={15} /> {contribPosting ? 'Submitting...' : 'Submit Caption'}
                  </button>
                </form>
              ) : (
                <div className="contributions-closed-notice" style={{
                  padding: '16px 20px',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1.5px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: '12px',
                  color: '#ef4444',
                  textAlign: 'center',
                  fontWeight: 600,
                  fontSize: '14px',
                  marginBottom: '20px'
                }}>
                  ■ Contributions are currently closed by the author.
                </div>
              )}

              {/* Contributions list */}
              <div className="meme-items-list">
                {(contributions || []).length === 0 ? (
                  <div className="meme-empty-box">No community captions yet. Drop your best remix!</div>
                ) : (
                  (contributions || []).map((contrib) => {
                    const contributor = contrib.contributorId || {};
                    const contributorName = contributor.name || contributor.authorName || contributor.username || contrib.contributorName || 'Contributor';
                    const contributorAvatar = contributor.avatar || contributor.profilePhoto || contributor.profileImage || contrib.contributorProfileImage || '';
                    const contributorIdVal = contributor._id || contributor.id;
                    const status = contrib.status || 'pending';

                    return (
                      <div key={contrib._id || contrib.id} className="meme-item-card">
                        <div className="meme-item-header">
                          <Link to={`/author/${contributorIdVal || contributorName}`} className="meme-item-user">
                            {contributorAvatar ? (
                              <img src={optimizeCloudinaryUrl(contributorAvatar, 80)} alt={contributorName} className="meme-item-avatar" />
                            ) : (
                              <div className="meme-item-avatar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                💡
                              </div>
                            )}
                            <div>
                              <div className="meme-item-name" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                                {contributorName}
                                {Boolean(
                                  (authorIdVal && contributorIdVal && authorIdVal === contributorIdVal.toString()) ||
                                  (authorUsername && contributorName && authorUsername.toLowerCase() === contributorName.toLowerCase()) ||
                                  (authorDisplayName && contributorName && authorDisplayName.toLowerCase() === contributorName.toLowerCase())
                                ) && (
                                  <span className="post-author-badge" style={{
                                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                    color: '#ffffff',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    padding: '2px 8px',
                                    borderRadius: '12px',
                                    letterSpacing: '0.5px',
                                    textTransform: 'uppercase',
                                    boxShadow: '0 2px 4px rgba(99, 102, 241, 0.25)'
                                  }}>
                                    Author
                                  </span>
                                )}
                              </div>
                              {contrib.createdAt && (
                                <div className="meme-item-date">{new Date(contrib.createdAt).toLocaleDateString()}</div>
                              )}
                            </div>
                          </Link>

                          <span className={`meme-status-badge ${status}`}>
                            {status}
                          </span>
                        </div>

                        <div className="meme-item-body">
                          {contrib.contributedText || contrib.text}
                        </div>

                        {/* Author approval / rejection buttons */}
                        {isOwner && status === 'pending' && (
                          <div className="meme-item-actions">
                            <button
                              className="meme-approve-btn"
                              onClick={() => handleUpdateContributionStatus(contrib._id || contrib.id, 'accepted')}
                            >
                              <Check size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                              Approve
                            </button>
                            <button
                              className="meme-reject-btn"
                              onClick={() => handleUpdateContributionStatus(contrib._id || contrib.id, 'rejected')}
                            >
                              <X size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Floating Toast Feedback */}
      {toastMessage && (
        <div className="meme-toast">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default MemePage;
