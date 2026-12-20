import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Music,
  Users,
  Bot,
  ArrowRight,
  PenTool,
  TrendingUp,
  X,
  LogIn
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import AboutHeroScene from '../../components/AboutHeroScene';
import './AboutPage.css';

const FEATURES = [
  {
    icon: BookOpen,
    title: 'Read & Write Stories',
    description:
      'Draft chapters with clean formatting, cover images, and genre tags—or browse ongoing stories from the community.'
  },
  {
    icon: Music,
    title: 'Share Song Lyrics',
    description:
      'Post original lyrics and verses alongside stories, inviting readers to discover your rhythm and suggest fresh lines.'
  },
  {
    icon: Users,
    title: 'Collaborate & Contribute',
    description:
      'Propose continuations and upvote favorites. Authors stay in control with a simple Active / Ended status toggle for contributions.'
  },
  {
    icon: Bot,
    title: 'AI Writing Assistant',
    description:
      'Use the built-in Gemini AI helper to summarize drafts, check plot holes, analyze characters, or brainstorm next steps.'
  }
];

const STEPS = [
  {
    number: '1',
    title: 'Pick or Create',
    description:
      'Open an existing story or song to read, or start a brand-new draft from your own idea.'
  },
  {
    number: '2',
    title: 'Contribute & Edit',
    description:
      'Submit continuations on active posts, vote on top ideas, and refine text with optional AI feedback.'
  },
  {
    number: '3',
    title: 'Save & Share',
    description:
      'Bookmark favorites, follow creators you enjoy, and share accepted community chapters with credit to contributors.'
  }
];

const AboutPage = ({ collapsed }) => {
  const navigate = useNavigate();
  const { isLoggedIn, loading: authLoading } = useAuth();
  const [modalDismissed, setModalDismissed] = useState(false);
  const loginBtnRef = useRef(null);

  const showLoginModal = !authLoading && !isLoggedIn && !modalDismissed;

  // Allow dismissing the welcome modal with the Escape key and focus the primary CTA
  useEffect(() => {
    if (!showLoginModal) return;

    loginBtnRef.current?.focus();

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setModalDismissed(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showLoginModal]);

  return (
    <div className={`about-page ${collapsed ? 'collapsed' : ''}`}>
      {/* Dismissible Welcome / Login Modal for unauthenticated visitors */}
      {showLoginModal && (
        <div
          className="about-modal-backdrop"
          onClick={() => setModalDismissed(true)}
        >
          <div
            className="about-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="about-welcome-title"
            aria-describedby="about-welcome-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="about-modal-close"
              onClick={() => setModalDismissed(true)}
              aria-label="Close welcome dialog"
            >
              <X size={20} />
            </button>

            <span className="about-eyebrow">Quick Access</span>
            <h2 id="about-welcome-title" className="about-modal-title">
              Welcome to StoryWeave
            </h2>
            <p id="about-welcome-desc" className="about-modal-desc">
              You can sign in right away using the pre-filled demo account to explore stories, songs, and collaborative features.
            </p>

            <div className="about-modal-actions">
              <button
                ref={loginBtnRef}
                type="button"
                className="about-btn about-btn-primary"
                onClick={() => navigate('/login')}
              >
                <LogIn size={16} />
                <span>Log In</span>
              </button>
              <button
                type="button"
                className="about-btn about-btn-secondary"
                onClick={() => setModalDismissed(true)}
              >
                Continue Reading About
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="about-container">

        {/* ── 1. PLAIN-LANGUAGE HERO ── */}
        <section className="about-hero">
          <div className="about-hero-copy">
            <span className="about-eyebrow">About StoryWeave</span>
            <h1 className="about-hero-title">
              Where stories and songs grow together.
            </h1>
            <p className="about-hero-subtitle">
              StoryWeave is a calm, collaborative space to publish stories, share song lyrics, and invite readers to help write what happens next.
            </p>
            <div className="about-hero-actions">
              <button
                className="about-btn about-btn-primary"
                onClick={() => navigate('/')}
              >
                <span>Explore Stories</span>
                <ArrowRight size={16} />
              </button>
              <button
                className="about-btn about-btn-secondary"
                onClick={() => navigate('/post')}
              >
                <PenTool size={16} />
                <span>Start Writing</span>
              </button>
            </div>
          </div>

          <div className="about-hero-visual">
            <AboutHeroScene />
          </div>
        </section>

        {/* ── 2. WHAT YOU CAN DO (4 SIMPLE CARDS) ── */}
        <section className="about-section" aria-labelledby="what-you-can-do">
          <div className="about-section-header">
            <h2 id="what-you-can-do" className="about-section-title">
              What You Can Do
            </h2>
            <p className="about-section-subtitle">
              Everything you need to write, share, and co-create in one place.
            </p>
          </div>

          <div className="about-features-grid">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <article key={title} className="about-feature-card">
                <div className="about-feature-icon">
                  <Icon size={20} strokeWidth={2} />
                </div>
                <h3 className="about-feature-title">{title}</h3>
                <p className="about-feature-desc">{description}</p>
              </article>
            ))}
          </div>
        </section>

        {/* ── 3. HOW IT WORKS (SIMPLE 3-STEP ROW) ── */}
        <section className="about-section" aria-labelledby="how-it-works">
          <div className="about-section-header">
            <h2 id="how-it-works" className="about-section-title">
              How It Works
            </h2>
            <p className="about-section-subtitle">
              Three straightforward steps from first idea to shared creation.
            </p>
          </div>

          <ol className="about-steps-grid">
            {STEPS.map((step) => (
              <li key={step.number} className="about-step-card">
                <span className="about-step-number" aria-hidden="true">
                  {step.number}
                </span>
                <h3 className="about-step-title">{step.title}</h3>
                <p className="about-step-desc">{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ── 4. COMPACT BOTTOM CTA ── */}
        <section className="about-cta-card">
          <div className="about-cta-copy">
            <h2 className="about-cta-title">Ready to weave your first idea?</h2>
            <p className="about-cta-subtitle">
              Browse what the community is creating today or publish something of your own.
            </p>
          </div>
          <div className="about-cta-actions">
            <button
              className="about-btn about-btn-primary"
              onClick={() => navigate('/post')}
            >
              <PenTool size={16} />
              <span>Start Writing</span>
            </button>
            <button
              className="about-btn about-btn-secondary"
              onClick={() => navigate('/trending')}
            >
              <TrendingUp size={16} />
              <span>View Trending</span>
            </button>
          </div>
        </section>

      </div>
    </div>
  );
};

export default AboutPage;
