import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Home,
  Compass,
  Bookmark,
  Sparkles,
  Ticket,
  Wallet,
  User,
  Shield,
  Film,
  Tags,
  Users,
  Building2,
  MonitorPlay,
  MessageSquare
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Sidebar = ({ isOpen }) => {
  const { user } = useAuth();

  // Public browsing links available to all visitors
  const browseLinks = [
    { name: 'Home', path: '/home', icon: Home },
    { name: 'Browse & Genres', path: '/categories', icon: Compass }
  ];

  // Member links visible once logged in
  const memberLinks = user
    ? [
        { name: 'My Watchlist', path: '/watchlist', icon: Bookmark },
        { name: 'My Tickets', path: '/bookings', icon: Ticket },
        { name: 'My Wallet', path: '/wallet', icon: Wallet },
        { name: 'For You', path: '/recommendations', icon: Sparkles },
        { name: 'Profile', path: '/profile', icon: User }
      ]
    : [];

  // Admin management links visible exclusively to admin role
  const adminLinks =
    user?.role === 'admin'
      ? [
          { name: 'Admin Overview', path: '/admin', icon: Shield },
          { name: 'Theatre Dashboard', path: '/admin/theatre-dashboard', icon: MonitorPlay },
          { name: 'Manage Theatres', path: '/admin/theatres', icon: Building2 },
          { name: 'Manage Movies', path: '/admin/movies', icon: Film },
          { name: 'Manage Categories', path: '/admin/categories', icon: Tags },
          { name: 'Manage Users', path: '/admin/users', icon: Users },
          { name: 'Reviews', path: '/admin/reviews', icon: MessageSquare }
        ]
      : [];

  const renderLinkGroup = (title, items) => {
    if (items.length === 0) return null;
    return (
      <div>
        <span className="text-xs font-bold text-slate-500 uppercase tracking-widest px-3 block mb-2.5">
          {title}
        </span>
        <nav className="space-y-1">
          {items.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                key={link.path}
                to={link.path}
                end={link.path === '/admin'}
                className={({ isActive }) =>
                  `flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-[#EFE3FA] text-[#5B2FD1] border border-[#DDD0F5] shadow-sm dark:bg-indigo-600/15 dark:text-indigo-300 dark:border-indigo-500/30 dark:shadow-indigo-500/10'
                      : 'text-[#4B4A63] hover:bg-[#EFE3FA]/50 hover:text-[#15132B] dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-200'
                  }`
                }
              >
                <Icon size={18} />
                <span>{link.name}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>
    );
  };

  return (
    <aside
      className={`fixed md:sticky top-[65px] left-0 h-[calc(100vh-65px)] w-64 glass border-r border-slate-800 transition-transform duration-300 z-30 md:translate-x-0 overflow-y-auto ${
        isOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="p-5 flex flex-col h-full justify-between space-y-6">
        <div className="space-y-6">
          {renderLinkGroup('Explore Cinema', browseLinks)}
          {renderLinkGroup('Personal Vault', memberLinks)}
          {renderLinkGroup('Admin Studio', adminLinks)}
        </div>

        <div className="border-t border-slate-800/80 pt-4 px-3">
          {user ? (
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-300 truncate">{user.name}</p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 leading-relaxed">
              Sign in to unlock your Watchlist, Seat Booking &amp; AI-style Genre Picks.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
