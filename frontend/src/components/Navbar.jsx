import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { BrandIcon } from './BrandIcon';

export function LandingNavbar({ isAuthenticatedVerified }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="floating-nav-wrap">
      <header className="floating-nav" role="banner">
        <Link to="/" className="brand-mark">
          <BrandIcon />
          <span>RuralHealth</span>
        </Link>

        <nav className="nav-links hidden md:flex" aria-label="Primary navigation">
          <a href="#mission" className="nav-link nav-link--active">Our Mission</a>
          <a href="#how-it-works" className="nav-link">How It Works</a>
          <Link to="/priority-rules/" className="nav-link">Priority Rules</Link>
          <a href="#faq" className="nav-link">FAQ</a>
        </nav>

        <div className="flex items-center gap-3">
          {isAuthenticatedVerified ? (
            <Link to="/doctor/" className="btn-pill btn-pill--black">
              Open Console
            </Link>
          ) : (
            <>
              <Link to="/signin/" className="hidden sm:inline-flex btn-pill btn-pill--ghost">
                Log in
              </Link>
              <Link to="/signup/" className="btn-pill btn-pill--black">
                Sign Up
              </Link>
            </>
          )}

          <button
            type="button"
            id="mobile-nav-toggle"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden p-2 rounded-full hover:bg-zinc-100 text-zinc-700 cursor-pointer"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="md:hidden max-w-[1320px] mx-auto mt-2 surface-card p-4 space-y-1"
        >
          <a
            href="#mission"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-100"
          >
            Our Mission
          </a>
          <a
            href="#how-it-works"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-100"
          >
            How It Works
          </a>
          <Link
            to="/priority-rules/"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-100"
          >
            Priority Queue Rules
          </Link>
          <a
            href="#faq"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2 rounded-xl text-sm font-medium text-zinc-700 hover:bg-zinc-100"
          >
            FAQ
          </a>
          {!isAuthenticatedVerified && (
            <Link
              to="/signin/"
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-xl text-sm font-semibold text-ink hover:bg-zinc-100"
            >
              Log in
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export function PublicRulesNavbar() {
  return (
    <div className="floating-nav-wrap">
      <header className="floating-nav" role="banner">
        <Link to="/" className="brand-mark">
          <BrandIcon />
          <span>RuralHealth</span>
        </Link>
        <nav className="nav-links hidden sm:flex" aria-label="Rules navigation">
          <Link to="/" className="nav-link">Home</Link>
          <Link to="/priority-rules/" className="nav-link nav-link--active">
            Priority Queue Rules
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          <Link to="/signin/" className="btn-pill btn-pill--ghost">Log in</Link>
          <Link to="/signup/" className="btn-pill btn-pill--black">Sign Up</Link>
        </div>
      </header>
    </div>
  );
}

export function TvNavbar({ hospitalName, onFullscreen }) {
  const [clockText, setClockText] = useState('--:--:--');

  useEffect(() => {
    const update = () => {
      setClockText(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="floating-nav-wrap">
      <header className="floating-nav" role="banner">
        <div className="brand-mark">
          <BrandIcon />
          <span>{hospitalName} &mdash; Waiting Room</span>
        </div>
        <div className="flex items-center gap-3">
          <span id="tv-live-clock" className="font-mono text-xs font-semibold text-zinc-600">
            {clockText}
          </span>
          <Link to="/priority-rules/" className="text-xs font-medium text-zinc-600 hover:text-ink px-2 py-1">
            How is the order decided?
          </Link>
          <button
            type="button"
            id="public-fullscreen-btn"
            onClick={onFullscreen}
            className="btn-pill btn-pill--ghost text-xs py-1.5 px-3.5"
          >
            Fullscreen
          </button>
        </div>
      </header>
    </div>
  );
}

export function AppNavbar({ activeNav }) {
  const { user, logout, showToast } = useApp();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef(null);

  const hospitalName = user?.displayHospitalName || 'Clinic';
  const email = user?.email || '';
  const initial = (email.slice(0, 1) || 'C').toUpperCase();
  const tvToken = user?.publicQueueToken || '';

  useEffect(() => {
    function handleOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, []);

  async function handleLogout(e) {
    e.preventDefault();
    setMenuOpen(false);
    setMobileOpen(false);
    await logout();
    showToast('Signed out cleanly.', 'info', 2500);
    navigate('/');
  }

  return (
    <div className="floating-nav-wrap">
      <header className="floating-nav" role="banner">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/doctor/" className="brand-mark">
            <BrandIcon />
            <span className="truncate max-w-[140px] sm:max-w-[180px]">{hospitalName}</span>
          </Link>
        </div>

        <nav className="nav-links hidden lg:flex" aria-label="Clinic workspace navigation">
          <Link
            to="/public/"
            className={`nav-link ${activeNav === 'public' ? 'nav-link--active' : ''}`}
          >
            Public Queue
          </Link>
          <Link
            to="/nurse/"
            className={`nav-link ${activeNav === 'nurse' ? 'nav-link--active' : ''}`}
          >
            Nurse Station
          </Link>
          <Link
            to="/doctor/"
            className={`nav-link ${activeNav === 'doctor' ? 'nav-link--active' : ''}`}
          >
            Doctor Console
          </Link>
          <Link
            to="/priority-rules/"
            className={`nav-link ${activeNav === 'rules' ? 'nav-link--active' : ''}`}
          >
            Priority Queue Rules
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              id="user-menu-btn"
              aria-expanded={menuOpen}
              aria-haspopup="true"
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen((v) => !v);
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#E0EEFF] to-[#FCE7F3] hover:from-[#CBE2FF] hover:to-[#FBCFE8] border border-blue-200/70 text-xs font-semibold text-[#1E1B4B] transition-colors cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#FBCFE8] to-[#DBEAFE] text-[#1E1B4B] flex items-center justify-center text-[10px] font-bold">
                {initial}
              </span>
              <span className="hidden sm:inline truncate max-w-[130px]">{email}</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {menuOpen && (
              <div
                id="user-menu-dropdown"
                className="absolute right-0 mt-2 w-64 surface-card p-2 z-50"
                role="menu"
              >
                <div className="px-3 py-2 border-b border-zinc-100">
                  <div className="text-xs font-semibold text-ink truncate">{hospitalName}</div>
                  <div className="text-[11px] text-zinc-500 truncate">{email}</div>
                </div>
                {tvToken && (
                  <a
                    href={`/public/${tvToken}/`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMenuOpen(false)}
                    className="block px-3 py-2 rounded-xl text-xs font-medium text-zinc-700 hover:bg-zinc-100 mt-1"
                  >
                    Open TV Waiting Board Link
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer mt-1"
                >
                  Logout
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            id="mobile-nav-toggle"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label="Toggle workspace navigation"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-full hover:bg-zinc-100 text-zinc-700 cursor-pointer"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>
        </div>
      </header>

      {mobileOpen && (
        <div
          id="mobile-nav-drawer"
          className="lg:hidden max-w-[1320px] mx-auto mt-2 surface-card p-3 space-y-1"
        >
          <Link
            to="/public/"
            onClick={() => setMobileOpen(false)}
            className={`block px-3 py-2 rounded-xl text-sm font-medium ${
              activeNav === 'public' ? 'bg-zinc-100 font-semibold text-ink' : 'text-zinc-700'
            }`}
          >
            Public Queue
          </Link>
          <Link
            to="/nurse/"
            onClick={() => setMobileOpen(false)}
            className={`block px-3 py-2 rounded-xl text-sm font-medium ${
              activeNav === 'nurse' ? 'bg-zinc-100 font-semibold text-ink' : 'text-zinc-700'
            }`}
          >
            Nurse Station
          </Link>
          <Link
            to="/doctor/"
            onClick={() => setMobileOpen(false)}
            className={`block px-3 py-2 rounded-xl text-sm font-medium ${
              activeNav === 'doctor' ? 'bg-zinc-100 font-semibold text-ink' : 'text-zinc-700'
            }`}
          >
            Doctor Console
          </Link>
          <Link
            to="/priority-rules/"
            onClick={() => setMobileOpen(false)}
            className={`block px-3 py-2 rounded-xl text-sm font-medium ${
              activeNav === 'rules' ? 'bg-zinc-100 font-semibold text-ink' : 'text-zinc-700'
            }`}
          >
            Priority Queue Rules
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full text-left block px-3 py-2 rounded-xl text-sm font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
          >
            Logout
          </button>
        </div>
      )}
    </div>
  );
}
