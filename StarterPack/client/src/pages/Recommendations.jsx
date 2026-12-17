import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, SlidersHorizontal, Check } from 'lucide-react';
import { movieService } from '../services/movieService';
import { categoryService } from '../services/categoryService';
import { watchlistService } from '../services/watchlistService';
import { userService } from '../services/userService';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import MovieCard from '../components/MovieCard';
import SeatBookingModal from '../components/SeatBookingModal';
import Modal from '../components/Modal';
import Button from '../components/Button';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';

const Recommendations = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  const [recs, setRecs] = useState([]);
  const [basedOn, setBasedOn] = useState({ interestsCount: 0, watchlistCount: 0 });
  const [watchlistMap, setWatchlistMap] = useState({});
  const [categories, setCategories] = useState([]);
  const [selectedInterests, setSelectedInterests] = useState([]);
  const [showInterestsModal, setShowInterestsModal] = useState(false);
  const [savingInterests, setSavingInterests] = useState(false);

  const [bookingMovie, setBookingMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadRecommendations = async () => {
    setLoading(true);
    setError('');
    try {
      const [recRes, watchRes, catRes] = await Promise.all([
        movieService.getRecommendations(12),
        watchlistService.getMyWatchlist({ limit: 50 }),
        categoryService.getCategories({ activeOnly: true })
      ]);
      setRecs(recRes.data?.items || []);
      setBasedOn(recRes.data?.basedOn || { interestsCount: 0, watchlistCount: 0 });
      setCategories(catRes.data || []);

      const map = {};
      (watchRes.data?.items || []).forEach((entry) => {
        if (entry.movie?._id) map[entry.movie._id] = entry._id;
      });
      setWatchlistMap(map);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load recommendations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const ids = (user?.interests || []).map((c) => (typeof c === 'object' ? c._id : c));
    setSelectedInterests(ids);
  }, [user]);

  useEffect(() => {
    loadRecommendations();
  }, [user?._id]);

  const handleToggleWatchlist = async (movie) => {
    const existingId = watchlistMap[movie._id];
    try {
      if (existingId) {
        await watchlistService.removeFromWatchlist(existingId);
        setWatchlistMap((prev) => {
          const next = { ...prev };
          delete next[movie._id];
          return next;
        });
      } else {
        const res = await watchlistService.addToWatchlist({ movieId: movie._id });
        setWatchlistMap((prev) => ({ ...prev, [movie._id]: res.data._id }));
      }
      await loadRecommendations();
    } catch (err) {
      setError(err.response?.data?.message || 'Watchlist update failed');
    }
  };

  const handleSaveInterests = async () => {
    setSavingInterests(true);
    try {
      const res = await userService.updateMyProfile({ interests: selectedInterests });
      updateUser(res.data);
      setShowInterestsModal(false);
      await loadRecommendations();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update interests.');
    } finally {
      setSavingInterests(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2">
              <Sparkles size={24} className="text-violet-400" />
              <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
                Recommended For You
              </h1>
            </div>
            <p className="text-sm text-slate-400 mt-1">
              Personalized based on{' '}
              <span className="text-indigo-300 font-semibold">{basedOn.interestsCount}</span>{' '}
              favorite genre(s) and{' '}
              <span className="text-indigo-300 font-semibold">{basedOn.watchlistCount}</span>{' '}
              watchlist movie(s).
            </p>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowInterestsModal(true)}
            className="flex items-center space-x-2 self-start"
          >
            <SlidersHorizontal size={15} />
            <span>Tune My Genre Interests</span>
          </Button>
        </div>

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadRecommendations}>Retry</Button>
          </div>
        ) : recs.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title="No recommendations ready yet"
            description="Select your favorite genres or add movies to your watchlist to unlock tailored picks."
            actionText="Browse Movies"
            onAction={() => navigate('/categories')}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recs.map((movie) => (
              <MovieCard
                key={movie._id}
                movie={movie}
                inWatchlist={Boolean(watchlistMap[movie._id])}
                onToggleWatchlist={handleToggleWatchlist}
                onBookClick={setBookingMovie}
                recommendationReason={movie.recommendationReason}
              />
            ))}
          </div>
        )}
      </div>

      {/* Tune Interests Modal */}
      <Modal
        isOpen={showInterestsModal}
        onClose={() => setShowInterestsModal(false)}
        title="Tune Your Genre Interests"
      >
        <div className="space-y-5">
          <p className="text-sm text-slate-400">
            Select the genres you enjoy most. Your recommendation feed updates immediately.
          </p>
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const active = selectedInterests.includes(cat._id);
              return (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() =>
                    setSelectedInterests((prev) =>
                      prev.includes(cat._id)
                        ? prev.filter((id) => id !== cat._id)
                        : [...prev, cat._id]
                    )
                  }
                  className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-indigo-600/25 border-indigo-400 text-indigo-200'
                      : 'bg-slate-800 border-slate-700 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {active && <Check size={13} />}
                  <span>{cat.name}</span>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end space-x-3 pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowInterestsModal(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleSaveInterests} disabled={savingInterests}>
              {savingInterests ? 'Updating...' : 'Apply & Refresh'}
            </Button>
          </div>
        </div>
      </Modal>

      <SeatBookingModal
        isOpen={Boolean(bookingMovie)}
        onClose={() => setBookingMovie(null)}
        movie={bookingMovie}
      />
    </DashboardLayout>
  );
};

export default Recommendations;
