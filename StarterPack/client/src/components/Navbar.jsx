import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LogOut, User as UserIcon, Menu, ShieldCheck, Sun, Moon, Wallet } from 'lucide-react';
import Button from './Button';
import Badge from './Badge';
import { formatINR } from '../utils/formatCurrency';

const Navbar = ({ onToggleSidebar }) => {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="glass border-b border-slate-800 sticky top-0 z-40 px-4 sm:px-6 py-3.5 flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
          className="md:hidden text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <Menu size={20} />
        </button>

        <Link to={user?.role === 'admin' ? '/admin' : '/home'} className="flex items-center space-x-3 group">
          <img
            src="/logo.png"
            alt="Sinma logo"
            className="w-12 h-12 rounded-xl object-cover border border-[#EFE3D6] dark:border-slate-700/80 shadow-md group-hover:scale-105 transition-transform shrink-0"
          />
          <div>
            <span className="text-xl font-extrabold text-[#15132B] dark:text-white tracking-tight block leading-tight">
              Sinma
            </span>
            <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-widest text-[#4B4A63] dark:text-slate-300 mt-0.5">
              BOOK &bull; WATCH &bull; ENJOY
            </span>
          </div>
        </Link>
      </div>

      <div className="flex items-center space-x-2.5 sm:space-x-3">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="p-2 rounded-full border border-[#EFE3D6] dark:border-slate-700/80 bg-[#FFFBF7] dark:bg-slate-800/60 hover:bg-[#EFE3FA] dark:hover:bg-slate-800 text-[#5B2FD1] dark:text-amber-300 transition-colors shadow-sm"
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </button>

        {user ? (
          <>
            {user.role !== 'admin' && (
              <Link
                to="/wallet"
                title="Open My Wallet"
                className="inline-flex items-center space-x-1.5 text-xs sm:text-sm font-bold px-3 py-1.5 rounded-full border border-[#DDD0F5] dark:border-indigo-500/35 bg-[#EFE3FA] dark:bg-indigo-500/15 hover:bg-[#E4D1F7] dark:hover:bg-indigo-500/25 text-[#5B2FD1] dark:text-indigo-200 transition-colors shadow-sm"
              >
                <Wallet size={14} className="shrink-0" />
                <span>{formatINR(user.walletBalance ?? 0)}</span>
              </Link>
            )}

            <Link
              to="/profile"
              className="flex items-center space-x-2.5 text-sm text-[#15132B] dark:text-slate-300 hover:text-[#5B2FD1] dark:hover:text-indigo-300 transition-colors bg-[#FBF5EF] dark:bg-slate-800/50 hover:bg-[#EFE3FA] dark:hover:bg-slate-800 px-3 py-1.5 rounded-full border border-[#EFE3D6] dark:border-slate-700/60"
            >
              <div className="h-7 w-7 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-300">
                {user.role === 'admin' ? <ShieldCheck size={15} /> : <UserIcon size={15} />}
              </div>
              <span className="hidden sm:inline font-semibold max-w-[130px] truncate">{user.name}</span>
              <Badge variant={user.role === 'admin' ? 'warning' : 'primary'} className="uppercase text-[10px]">
                {user.role}
              </Badge>
            </Link>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="flex items-center space-x-1.5 border-slate-700 text-slate-300 hover:bg-slate-800/80"
            >
              <LogOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </>
        ) : (
          <div className="flex items-center space-x-3">
            <Link to="/login" className="text-sm font-medium text-slate-300 hover:text-indigo-400 transition-colors">
              Login
            </Link>
            <Link to="/register">
              <Button size="sm">Register</Button>
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
