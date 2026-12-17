import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Film, Tags, Users, Ticket, Bookmark, MessageSquare, ArrowRight, Building2 } from 'lucide-react';
import { userService } from '../services/userService';
import { bookingService } from '../services/bookingService';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/Card';
import Table from '../components/Table';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Loader from '../components/Loader';
import { formatINR } from '../utils/formatCurrency';

const AdminDashboard = () => {
  const [stats, setStats] = useState(null);
  const [recentBookings, setRecentBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const [statsRes, bookingsRes] = await Promise.all([
        userService.getAdminStats(),
        bookingService.getAllBookings()
      ]);
      setStats(statsRes.data);
      setRecentBookings((bookingsRes.data || []).slice(0, 5));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const counts = stats?.counts || {};

  const statCards = [
    { label: 'Total Theatres', value: counts.totalTheatres || 0, icon: Building2, color: 'text-cyan-400 bg-cyan-500/15', to: '/admin/theatres' },
    { label: 'Total Movies', value: counts.totalMovies || 0, icon: Film, color: 'text-indigo-400 bg-indigo-500/15', to: '/admin/movies' },
    { label: 'Genres / Categories', value: counts.totalCategories || 0, icon: Tags, color: 'text-sky-400 bg-sky-500/15', to: '/admin/categories' },
    { label: 'Registered Users', value: counts.totalUsers || 0, icon: Users, color: 'text-emerald-400 bg-emerald-500/15', to: '/admin/users' },
    { label: 'Confirmed Tickets', value: counts.totalBookings || 0, icon: Ticket, color: 'text-amber-400 bg-amber-500/15', to: '/admin/theatre-dashboard' },
    { label: 'Watchlist Saves', value: counts.totalWatchlistItems || 0, icon: Bookmark, color: 'text-violet-400 bg-violet-500/15', to: '/admin/movies' },
    { label: 'User Reviews', value: counts.totalReviews || 0, icon: MessageSquare, color: 'text-rose-400 bg-rose-500/15', to: '/admin/movies' }
  ];

  return (
    <DashboardLayout>
      <div className="space-y-8 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Admin Studio Dashboard
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Manage movie catalog, screening formats, categories, and registered users.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/theatre-dashboard">
              <Button size="sm">Theatre Dashboard</Button>
            </Link>
            <Link to="/admin/theatres">
              <Button size="sm" variant="secondary">Manage Theatres</Button>
            </Link>
            <Link to="/admin/movies">
              <Button size="sm" variant="secondary">Manage Movies</Button>
            </Link>
            <Link to="/admin/categories">
              <Button size="sm" variant="outline">Manage Genres</Button>
            </Link>
            <Link to="/admin/users">
              <Button size="sm" variant="outline">Manage Users</Button>
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="py-20">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadDashboard}>Retry</Button>
          </div>
        ) : (
          <>
            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {statCards.map((card, idx) => {
                const Icon = card.icon;
                const tintClass = ['stat-card-lavender', 'stat-card-mint', 'stat-card-peach'][idx % 3];
                return (
                  <Link
                    key={card.label}
                    to={card.to}
                    className={`glass ${tintClass} rounded-2xl p-5 border border-slate-800 hover:border-indigo-500/40 transition-all flex items-center justify-between group`}
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        {card.label}
                      </p>
                      <p className="text-3xl font-extrabold text-slate-100 mt-1">{card.value}</p>
                    </div>
                    <div className={`p-3.5 rounded-xl ${card.color} group-hover:scale-110 transition-transform`}>
                      <Icon size={22} />
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Recent Movies */}
            <Card
              title="Recently Added Movies"
              subtitle="Latest titles in the catalog"
              footer={
                <Link
                  to="/admin/movies"
                  className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center space-x-1"
                >
                  <span>Go to full Movie Manager</span>
                  <ArrowRight size={13} />
                </Link>
              }
            >
              <Table
                headers={['Title', 'Type', 'Formats', 'Rating', 'Status']}
                data={stats?.recentMovies || []}
                emptyMessage="No movies added yet."
                renderRow={(movie) => (
                  <tr key={movie._id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-3.5 text-sm font-semibold text-slate-100">
                      {movie.title}
                    </td>
                    <td className="px-6 py-3.5 text-xs text-slate-300">
                      {movie.movieType || 'Feature Film'}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {(movie.formats || []).map((f) => (
                          <Badge key={f} variant="info" className="text-[10px]">{f}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-sm text-amber-400 font-bold">
                      {Number(movie.rating) > 0 ? `★ ${Number(movie.rating).toFixed(1)}` : '—'}
                    </td>
                    <td className="px-6 py-3.5">
                      <div className="flex gap-1">
                        {movie.isFeatured && <Badge variant="warning">Featured</Badge>}
                        {movie.isTrending && <Badge variant="danger">Trending</Badge>}
                        {!movie.isFeatured && !movie.isTrending && <Badge variant="secondary">Standard</Badge>}
                      </div>
                    </td>
                  </tr>
                )}
              />
            </Card>

            {/* Recent Bookings */}
            <Card title="Recent Seat Bookings" subtitle="Latest ticket reservations across auditoriums">
              <Table
                headers={['User', 'Movie', 'Format & Show', 'Seats', 'Amount', 'Status']}
                data={recentBookings}
                emptyMessage="No ticket bookings yet."
                renderRow={(b) => (
                  <tr key={b._id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="px-6 py-3.5 text-sm text-slate-200">{b.user?.name || 'User'}</td>
                    <td className="px-6 py-3.5 text-sm font-semibold text-slate-100">{b.movie?.title || 'Movie'}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-300">
                      {b.format} • {b.showDate} ({b.showtime})
                    </td>
                    <td className="px-6 py-3.5 text-xs font-bold text-indigo-300">
                      {b.seats.join(', ')}
                    </td>
                    <td className="px-6 py-3.5 text-sm font-bold text-emerald-400">
                      {formatINR(b.totalAmount)}
                    </td>
                    <td className="px-6 py-3.5">
                      <Badge variant={b.status === 'confirmed' ? 'success' : 'danger'} className="uppercase">
                        {b.status}
                      </Badge>
                    </td>
                  </tr>
                )}
              />
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
};

export default AdminDashboard;
