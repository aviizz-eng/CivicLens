import NotificationBell from '../community/NotificationBell';
import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Camera, LogOut, Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../../context/authContextObject';

const BASE_NAV_ITEMS = [
  { to: '/', label: 'Overview', end: true },
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/map', label: 'Issue Map' },
  { to: '/transparency', label: 'Transparency' },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();

  const navItems =
    profile?.role === 'admin'
      ? [...BASE_NAV_ITEMS, { to: '/admin', label: 'Admin' }, { to: '/operations', label: 'Operations' }]
      : profile?.role === 'worker' ? [...BASE_NAV_ITEMS, { to: '/operations', label: 'My jobs' }] : BASE_NAV_ITEMS;

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  async function handleSignOut() {
    // Leave protected pages before the session clears and their login guard runs.
    setMobileOpen(false);
    navigate('/', { replace: true });
    await signOut();
  }

  const displayName = profile?.full_name || user?.email || 'Account';

  const linkClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-slate-800/90 text-teal-300'
        : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-navy-950/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-white transition-opacity hover:opacity-90"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-teal-400/30 bg-teal-500/10 text-teal-300">
            <Camera className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="flex flex-col">
            <span className="font-display text-base font-bold tracking-tight text-white">
              CivicLens
            </span>
            <span className="text-[11px] font-medium tracking-wide text-slate-400">
              Civic Issue Tracker
            </span>
          </div>
        </Link>

        <nav className="mx-auto hidden items-center gap-1 xl:flex" aria-label="Primary navigation">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
              {item.to === '/admin' ? (
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  {item.label}
                </span>
              ) : (
                item.label
              )}
            </NavLink>
          ))}
        </nav>

        {user && <NotificationBell key={user.id} />}
        <div className="hidden items-center gap-2.5 xl:flex">
          {user ? (
            <>
              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-navy-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-700 hover:text-white"
              >
                <User className="h-3.5 w-3.5 text-teal-300" aria-hidden="true" />
                <span className="max-w-[140px] truncate">{displayName}</span>
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </>
          ) : (
            <Link
              to="/login"
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800/60 hover:text-white"
            >
              Sign In
            </Link>
          )}
          <Link
            to="/report"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 shadow-sm transition-colors hover:bg-teal-400"
          >
            Report an Issue
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="inline-flex items-center justify-center rounded-lg border border-slate-800 p-2 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white xl:hidden"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="border-t border-slate-800/80 bg-navy-900 px-4 py-4 xl:hidden"
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={linkClass}
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-3 flex flex-col gap-2 border-t border-slate-800 pt-3">
              {user ? (
                <>
                  <Link
                    to="/profile"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-slate-700 px-4 py-2.5 text-center text-sm font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Profile ({displayName})
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="rounded-lg border border-slate-700 px-4 py-2.5 text-center text-sm font-medium text-slate-300 hover:bg-slate-800"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-center text-sm font-medium text-slate-200 hover:bg-slate-800"
                >
                  Sign In
                </Link>
              )}
              <Link
                to="/report"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg bg-teal-500 px-4 py-2.5 text-center text-sm font-semibold text-slate-950 hover:bg-teal-400"
              >
                Report an Issue
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
