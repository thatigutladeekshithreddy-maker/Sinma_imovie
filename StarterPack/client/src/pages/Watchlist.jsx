import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Heart, Edit3, Trash2, Star, Ticket } from 'lucide-react';
import { watchlistService } from '../services/watchlistService';
import DashboardLayout from '../layouts/DashboardLayout';
import SearchBar from '../components/SearchBar';
import Select from '../components/Select';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Modal from '../components/Modal';
import Textarea from '../components/Textarea';
import ConfirmDialog from '../components/ConfirmDialog';
import Pagination from '../components/Pagination';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import SeatBookingModal from '../components/SeatBookingModal';
import PosterImage from '../components/PosterImage';

const STATUS_LABELS = {
  plan_to_watch: { label: 'Plan to Watch', variant: 'info' },
  watching: { label: 'Watching', variant: 'warning' },
  watched: { label: 'Watched', variant: 'success' }
};

const Watchlist = () => {
  const navigate = useNavigate();

  const [data, setData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Edit notes / status modal
  const [editingItem, setEditingItem] = useState(null);
  const [editStatus, setEditStatus] = useState('plan_to_watch');
  const [editNotes, setEditNotes] = useState('');
  const [editFavorite, setEditFavorite] = useState(true);
  const [saving, setSaving] = useState(false);

  // Remove confirmation & booking
  const [itemToDelete, setItemToDelete] = useState(null);
  const [bookingMovie, setBookingMovie] = useState(null);

  const fetchWatchlist = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 8 };
      if (search.trim()) params.search = search.trim();
      if (statusFilter) params.status = statusFilter;
      if (favoriteOnly) params.favorite = 'true';

      const res = await watchlistService.getMyWatchlist(params);
      setData(res.data || { items: [], total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your watchlist.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWatchlist();
  }, [page, statusFilter, favoriteOnly]);

  const openEditModal = (entry) => {
    setEditingItem(entry);
    setEditStatus(entry.status);
    setEditNotes(entry.personalNotes || '');
    setEditFavorite(Boolean(entry.isFavorite));
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    try {
      await watchlistService.updateWatchlistItem(editingItem._id, {
        status: editStatus,
        personalNotes: editNotes,
        isFavorite: editFavorite
      });
      setEditingItem(null);
      await fetchWatchlist();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update watchlist entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFavorite = async (entry) => {
    try {
      await watchlistService.updateWatchlistItem(entry._id, {
        isFavorite: !entry.isFavorite
      });
      await fetchWatchlist();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not toggle favorite.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    try {
      await watchlistService.removeFromWatchlist(itemToDelete._id);
      setItemToDelete(null);
      await fetchWatchlist();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to remove item.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              My Watchlist &amp; Favorites
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Track movies you plan to watch, mark favorites, and keep personal notes.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate('/categories')}>
            Discover More Movies
          </Button>
        </div>

        {/* Filter Controls */}
        <div className="glass rounded-2xl p-4 border border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5">
            <SearchBar
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={() => {
                setPage(1);
                fetchWatchlist();
              }}
              placeholder="Search your saved movies..."
            />
          </div>
          <div className="md:col-span-4">
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              placeholder="All Watch Statuses"
              options={[
                { value: 'plan_to_watch', label: 'Plan to Watch' },
                { value: 'watching', label: 'Watching' },
                { value: 'watched', label: 'Watched' }
              ]}
            />
          </div>
          <div className="md:col-span-3 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setFavoriteOnly(!favoriteOnly);
                setPage(1);
              }}
              className={`w-full inline-flex items-center justify-center space-x-2 px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                favoriteOnly
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              <Heart size={15} className={favoriteOnly ? 'fill-rose-400' : ''} />
              <span>Favorites Only</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={fetchWatchlist}>Retry</Button>
          </div>
        ) : data.items.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="Your watchlist is empty"
            description="Browse featured or trending movies and click the bookmark icon to save them here."
            actionText="Explore Movies"
            onAction={() => navigate('/home')}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {data.items.map((entry) => {
                const movie = entry.movie;
                if (!movie) return null;
                const badgeInfo = STATUS_LABELS[entry.status] || STATUS_LABELS.plan_to_watch;

                return (
                  <div
                    key={entry._id}
                    className="glass rounded-2xl border border-slate-800 hover:border-indigo-500/40 overflow-hidden flex flex-col sm:flex-row transition-all"
                  >
                    <Link
                      to={`/movies/${movie._id}`}
                      className="sm:w-36 shrink-0 bg-slate-950 flex flex-col border-b sm:border-b-0 sm:border-r border-slate-800/80"
                    >
                      <div className="h-48 sm:h-44 overflow-hidden">
                        <PosterImage
                          src={movie.posterUrl}
                          title={movie.title}
                          language={movie.language}
                          compact
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="px-2.5 py-2 text-xs font-bold text-slate-200 text-center bg-slate-950/90 break-words">
                        {movie.title}
                      </span>
                    </Link>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/movies/${movie._id}`}
                            className="text-lg font-bold text-slate-100 hover:text-indigo-300 break-words"
                          >
                            {movie.title}
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(entry)}
                            title={entry.isFavorite ? 'Unfavorite' : 'Mark Favorite'}
                            className="p-1.5 rounded-lg hover:bg-slate-800 transition-colors shrink-0"
                          >
                            <Heart
                              size={17}
                              className={
                                entry.isFavorite
                                  ? 'text-rose-400 fill-rose-400'
                                  : 'text-slate-500'
                              }
                            />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-1.5">
                          <Badge variant={badgeInfo.variant}>{badgeInfo.label}</Badge>
                          {Number(movie.rating) > 0 && (
                            <span className="inline-flex items-center space-x-1 text-xs text-amber-400 font-semibold">
                              <Star size={12} className="fill-amber-400" />
                              <span>{Number(movie.rating).toFixed(1)}</span>
                            </span>
                          )}
                          {(movie.formats || []).slice(0, 2).map((fmt) => (
                            <span
                              key={fmt}
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/20"
                            >
                              {fmt}
                            </span>
                          ))}
                        </div>

                        {entry.personalNotes && (
                          <p className="text-xs text-slate-400 italic mt-2 line-clamp-2">
                            &ldquo;{entry.personalNotes}&rdquo;
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
                        <Button
                          size="sm"
                          onClick={() => setBookingMovie(movie)}
                          className="flex items-center space-x-1"
                        >
                          <Ticket size={13} />
                          <span>Book</span>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(entry)}
                          className="flex items-center space-x-1"
                        >
                          <Edit3 size={13} />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setItemToDelete(entry)}
                          className="flex items-center space-x-1 ml-auto"
                        >
                          <Trash2 size={13} />
                          <span>Remove</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <Pagination
              currentPage={data.page}
              totalPages={data.pages}
              onPageChange={(p) => setPage(p)}
            />
          </>
        )}
      </div>

      {/* Edit Watchlist Modal */}
      <Modal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title={`Update Watchlist — ${editingItem?.movie?.title || ''}`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <Select
            label="Watch Status"
            value={editStatus}
            onChange={(e) => setEditStatus(e.target.value)}
            options={[
              { value: 'plan_to_watch', label: 'Plan to Watch' },
              { value: 'watching', label: 'Watching' },
              { value: 'watched', label: 'Watched' }
            ]}
            required
          />

          <label className="flex items-center space-x-2.5 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={editFavorite}
              onChange={(e) => setEditFavorite(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Mark as Favorite</span>
          </label>

          <Textarea
            label="Personal Notes"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
            placeholder="Write a note, reminder, or theater format preference..."
            rows={3}
          />

          <div className="flex justify-end space-x-3 pt-2">
            <Button variant="outline" size="sm" onClick={() => setEditingItem(null)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(itemToDelete)}
        title="Remove from Watchlist?"
        message={`Remove "${itemToDelete?.movie?.title}" from your watchlist?`}
        confirmText="Remove"
        onConfirm={handleConfirmDelete}
        onCancel={() => setItemToDelete(null)}
      />

      <SeatBookingModal
        isOpen={Boolean(bookingMovie)}
        onClose={() => setBookingMovie(null)}
        movie={bookingMovie}
      />
    </DashboardLayout>
  );
};

export default Watchlist;
