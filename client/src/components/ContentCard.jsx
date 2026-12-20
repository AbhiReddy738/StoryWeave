import React, { useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, MessageSquare, Calendar, Sparkles, Eye } from 'lucide-react';
import CoverPlaceholder from './CoverPlaceholder';
import LazyImage from './LazyImage';
import { optimizeCloudinaryUrl } from '../utils/imageOptimizer';
import './ContentCard.css';

// Max tilt angles in degrees and subtle Z lift in pixels
const MAX_TILT_DEG = 6.5;
const LIFT_Z_PX = 10;
const DAMPING = 0.14; // Spring-like interpolation factor per frame
const SETTLE_EPSILON = 0.002;

// Only enable pointer-hover 3D tilt on devices with a fine pointer and no reduced-motion preference
const canUseInteractiveTilt = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  return !reducedMotion && finePointer;
};

const ContentCard = ({
  type, // 'story' | 'song' | 'meme'
  title,
  author,
  authorId,
  summary,
  coverImage,
  genre,
  likes,
  comments,
  views,
  date,
  slug,
  id,
  actionButton,
  onClick
}) => {
  const navigate = useNavigate();

  // Refs drive the 60fps CSS-variable tilt loop without triggering React re-renders
  const cardRef = useRef(null);
  const rafRef = useRef(null);
  const tiltEnabledRef = useRef(false);
  const targetRef = useRef({ rx: 0, ry: 0, z: 0, gx: 50, gy: 50, glare: 0 });
  const currentRef = useRef({ rx: 0, ry: 0, z: 0, gx: 50, gy: 50, glare: 0 });

  const applyTiltStyles = useCallback(() => {
    const el = cardRef.current;
    if (!el) return;
    const c = currentRef.current;
    el.style.setProperty('--tilt-x', `${c.rx.toFixed(3)}deg`);
    el.style.setProperty('--tilt-y', `${c.ry.toFixed(3)}deg`);
    el.style.setProperty('--lift-z', `${c.z.toFixed(2)}px`);
    el.style.setProperty('--glare-x', `${c.gx.toFixed(2)}%`);
    el.style.setProperty('--glare-y', `${c.gy.toFixed(2)}%`);
    el.style.setProperty('--glare-opacity', c.glare.toFixed(3));
  }, []);

  const stepAnimation = useCallback(() => {
    const t = targetRef.current;
    const c = currentRef.current;

    c.rx += (t.rx - c.rx) * DAMPING;
    c.ry += (t.ry - c.ry) * DAMPING;
    c.z += (t.z - c.z) * DAMPING;
    c.gx += (t.gx - c.gx) * DAMPING;
    c.gy += (t.gy - c.gy) * DAMPING;
    c.glare += (t.glare - c.glare) * DAMPING;

    applyTiltStyles();

    const settled =
      Math.abs(t.rx - c.rx) < SETTLE_EPSILON &&
      Math.abs(t.ry - c.ry) < SETTLE_EPSILON &&
      Math.abs(t.z - c.z) < 0.05 &&
      Math.abs(t.glare - c.glare) < SETTLE_EPSILON;

    if (!settled) {
      rafRef.current = window.requestAnimationFrame(stepAnimation);
    } else {
      currentRef.current = { ...t };
      applyTiltStyles();
      rafRef.current = null;
      if (t.glare === 0 && cardRef.current) {
        cardRef.current.classList.remove('is-tilting');
      }
    }
  }, [applyTiltStyles]);

  const scheduleAnimation = useCallback(() => {
    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(stepAnimation);
    }
  }, [stepAnimation]);

  // Listen to motion & pointer capability changes and clean up rAF on unmount
  useEffect(() => {
    const updateCapability = () => {
      tiltEnabledRef.current = canUseInteractiveTilt();
      if (!tiltEnabledRef.current && cardRef.current) {
        targetRef.current = { rx: 0, ry: 0, z: 0, gx: 50, gy: 50, glare: 0 };
        currentRef.current = { rx: 0, ry: 0, z: 0, gx: 50, gy: 50, glare: 0 };
        applyTiltStyles();
        cardRef.current.classList.remove('is-tilting');
      }
    };

    updateCapability();
    const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const pointerMq = window.matchMedia?.('(hover: hover) and (pointer: fine)');
    motionMq?.addEventListener('change', updateCapability);
    pointerMq?.addEventListener('change', updateCapability);

    return () => {
      motionMq?.removeEventListener('change', updateCapability);
      pointerMq?.removeEventListener('change', updateCapability);
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [applyTiltStyles]);

  const handlePointerMove = (e) => {
    if (!tiltEnabledRef.current || e.pointerType === 'touch') return;
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));

    // Rotate top/bottom around X and left/right around Y so the card faces the cursor
    targetRef.current = {
      rx: (0.5 - py) * 2 * MAX_TILT_DEG,
      ry: (px - 0.5) * 2 * MAX_TILT_DEG,
      z: LIFT_Z_PX,
      gx: px * 100,
      gy: py * 100,
      glare: 1
    };
    el.classList.add('is-tilting');
    scheduleAnimation();
  };

  const handlePointerLeave = () => {
    if (!tiltEnabledRef.current) return;
    targetRef.current = {
      rx: 0,
      ry: 0,
      z: 0,
      gx: 50,
      gy: 50,
      glare: 0
    };
    scheduleAnimation();
  };

  const handleCardClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    if (type === 'story') {
      const targetSlug = slug || id;
      navigate(`/card/${targetSlug}`);
    } else if (type === 'meme') {
      navigate(`/meme/${id || slug}`);
    } else {
      navigate(`/lyrics/${slug || id}`);
    }
  };

  const handleAuthorClick = (e) => {
    e.stopPropagation();
    const target = (authorId && typeof authorId === 'object') ? (authorId._id || authorId.id) : (authorId || author);
    if (target) {
      navigate(`/author/${target}`);
    }
  };

  const likesCount = typeof likes === 'number' ? likes : (likes?.length || 0);
  const commentsCount = typeof comments === 'number' ? comments : (comments?.length || 0);

  const hasCover = Boolean(
    coverImage &&
    typeof coverImage === 'string' &&
    coverImage.trim() !== '' &&
    coverImage !== 'null' &&
    coverImage !== 'undefined'
  );

  return (
    <div
      className={`content-card-stage ${type}-card-stage`}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div
        ref={cardRef}
        className={`content-card ${type}-card ${actionButton ? 'has-action' : ''}`}
        onClick={handleCardClick}
      >
        {/* Dynamic holographic glass sheen following the cursor */}
        <div className="card-glass-sheen" aria-hidden="true" />

        <div className="card-cover">
          {hasCover ? (
            <>
              <LazyImage
                src={optimizeCloudinaryUrl(coverImage, 400)}
                alt={title}
              />
              <div className="card-cover-overlay"></div>
              <span className="genre-badge" onClick={e => e.stopPropagation()}>
                {genre || (type === 'meme' ? 'Meme' : '')}
              </span>
            </>
          ) : (
            <CoverPlaceholder type={type} genre={genre || (type === 'meme' ? 'Meme' : '')} title={title} />
          )}
          {/* Specular light-glare overlay across the collectible book-style cover */}
          <div className="card-cover-sheen" aria-hidden="true" />
        </div>

        <div className="card-body">
          <div className="card-title-text" title={title}>{title}</div>
          <div
            className="card-author-text"
            onClick={handleAuthorClick}
          >
            By {author || 'Unknown'}
          </div>

          <div className="card-middle-metrics">
            <span className="card-metriclikes">
              <Heart size={14} /> {likesCount}
            </span>
            {views !== undefined && (
              <span className="card-metricviews" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Eye size={14} /> {views}
              </span>
            )}
            {type === 'story' && comments !== undefined && (
              <span className="card-metriccomments">
                <MessageSquare size={14} /> {commentsCount}
              </span>
            )}
            {type === 'meme' && comments !== undefined && (
              <span className="card-metriccomments">
                <MessageSquare size={14} /> {commentsCount}
              </span>
            )}
            {type === 'song' && comments !== undefined && (
              <span className="card-metriccomments">
                <Sparkles size={14} /> {commentsCount} contributions
              </span>
            )}
            {date && (
              <span className="card-metricdate">
                <Calendar size={14} /> {new Date(date).toLocaleDateString()}
              </span>
            )}
          </div>

          {summary && (
            <div className="card-summary-box">
              <p className="card-summary-heading">{type === 'song' ? 'Lyrics' : type === 'meme' ? 'Caption' : 'Summary'}</p>
              <p className="card-summary-lines">{summary}</p>
            </div>
          )}

          {actionButton && (
            <div className="card-action-wrapper" onClick={e => e.stopPropagation()}>
              {actionButton}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ContentCard;
