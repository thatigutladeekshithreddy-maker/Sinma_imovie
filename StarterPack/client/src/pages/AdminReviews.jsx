import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Star, Trash2 } from 'lucide-react';
import { reviewService } from '../services/reviewService';
import { movieService } from '../services/movieService';
import DashboardLayout from '../layouts/DashboardLayout';
import Table from '../components/Table';
import Select from '../components/Select';
import Badge from '../components/Badge';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import PosterImage from '../components/PosterImage';

const AdminReviews = () => {
  const [reviews, setReviews] = useState([]);
  const [movies, setMovies] = useState([]);
  const [selectedMovieId, setSelectedMovieId] = useState('');
  const [selectedRating, setSelectedRating] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewToDelete, setReviewToDelete] = useState(null);

  useEffect(() => {
    movieService
      .getMovies({ limit: 50, sort: 'title' })
      .then((res) => setMovies(res.data?.items || []))
      .catch(() => {});
  }, []);

  const loadReviews = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (selectedMovieId) params.movieId = selectedMovieId;
      if (selectedRating) params.rating = selectedRating;
      const res = await reviewService.getAdminReviews(params);
      setReviews(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load reviews.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, [selectedMovieId, selectedRating]);

  const handleConfirmDelete = async () => {
    if (!reviewToDelete) return;
    try {
      await reviewService.deleteReview(reviewToDelete._id);
      setReviewToDelete(null);
      await loadReviews();
    } catch (err) {
      setReviewToDelete(null);
      setError(err.response?.data?.message || 'Failed to delete review.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Reviews Moderation
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Inspect verified audience ratings and comments, filter by movie or star rating, and moderate entries.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={loadReviews} className="self-start sm:self-auto">
            Refresh
          </Button>
        </div>

        {/* Filters */}
        <div className="glass rounded-2xl p-4 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-6">
            <Select
              label="Filter by Movie"
              value={selectedMovieId}
              onChange={(e) => setSelectedMovieId(e.target.value)}
              placeholder="All Movies"
              options={movies.map((m) => ({ value: m._id, label: m.title }))}
            />
          </div>
          <div className="sm:col-span-4">
            <Select
              label="Filter by Rating"
              value={selectedRating}
              onChange={(e) => setSelectedRating(e.target.value)}
              placeholder="All Ratings (1–5 Stars)"
              options={[5, 4, 3, 2, 1].map((n) => ({
                value: String(n),
                label: `${n} Star${n > 1 ? 's' : ''}`
              }))}
            />
          </div>
          <div className="sm:col-span-2">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setSelectedMovieId('');
                setSelectedRating('');
              }}
            >
              Reset
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadReviews}>Retry</Button>
          </div>
        ) : reviews.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title="No reviews found"
            description="No user reviews match the selected filters yet."
          />
        ) : (
          <Table
            headers={['Movie Name', 'User', 'Rating', 'Comment', 'Date', 'Actions']}
            data={reviews}
            renderRow={(rev) => (
              <tr key={rev._id} className="hover:bg-slate-800/30 transition-colors">
                <td className="px-6 py-4">
                  <Link
                    to={`/movies/${rev.movie?._id}`}
                    className="flex items-center space-x-3 group"
                  >
                    <div className="w-9 h-13 aspect-[2/3] overflow-hidden rounded-md bg-slate-950 border border-slate-700 shrink-0 preserve-dark">
                      <PosterImage
                        src={rev.movie?.posterUrl}
                        title={rev.movie?.title || 'Movie'}
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <span className="text-sm font-bold text-slate-100 group-hover:text-indigo-400 transition-colors">
                      {rev.movie?.title || 'Deleted Movie'}
                    </span>
                  </Link>
                </td>
                <td className="px-6 py-4">
                  <p className="text-sm font-semibold text-slate-100">
                    {rev.user?.name || 'User'}
                  </p>
                  <p className="text-xs text-slate-400">{rev.user?.email || ''}</p>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <Badge variant="warning" className="gap-1">
                    <Star size={12} className="fill-amber-400 text-amber-400" />
                    <span>{rev.rating} / 5</span>
                  </Badge>
                </td>
                <td className="px-6 py-4 text-sm text-slate-300 max-w-sm">
                  {rev.comment ? (
                    <p className="line-clamp-2">{rev.comment}</p>
                  ) : (
                    <span className="text-xs text-slate-500 italic">No comment</span>
                  )}
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-400">
                  {new Date(rev.updatedAt || rev.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric'
                  })}
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => setReviewToDelete(rev)}
                    title="Delete review"
                  >
                    <Trash2 size={14} />
                  </Button>
                </td>
              </tr>
            )}
          />
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(reviewToDelete)}
        title="Delete Review?"
        message={`Delete this ${reviewToDelete?.rating}-star review for "${reviewToDelete?.movie?.title}" by ${reviewToDelete?.user?.name}? The movie's average rating will be recalculated.`}
        confirmText="Delete Review"
        onConfirm={handleConfirmDelete}
        onCancel={() => setReviewToDelete(null)}
      />
    </DashboardLayout>
  );
};

export default AdminReviews;
