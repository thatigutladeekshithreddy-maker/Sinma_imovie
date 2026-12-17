import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Star,
  Clock,
  Calendar,
  Globe,
  UserCheck,
  Bookmark,
  Ticket,
  PlayCircle,
  Trash2,
  ArrowLeft,
  MessageSquarePlus
} from 'lucide-react';
import { movieService } from '../services/movieService';
import { watchlistService } from '../services/watchlistService';
import { reviewService } from '../services/reviewService';
import { bookingService } from '../services/bookingService';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import MovieCard from '../components/MovieCard';
import PosterImage from '../components/PosterImage';
import SeatBookingModal from '../components/SeatBookingModal';
import { formatINR } from '../utils/formatCurrency';
import { validateTrailerUrl, buildYouTubeEmbedUrl } from '../utils/trailerUtils';
import ConfirmDialog from '../components/ConfirmDialog';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Textarea from '../components/Textarea';
import Loader from '../components/Loader';
import Modal from '../components/Modal';

const MovieDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [movie, setMovie] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [watchlistEntry, setWatchlistEntry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showBooking, setShowBooking] = useState(false);
  const [bookingTarget, setBookingTarget] = useState(null);
  const [showTrailer, setShowTrailer] = useState(false);

  // Review state (1-5 stars, optional comment max 500 chars, requires confirmed ended booking)
  const [myRating, setMyRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [myComment, setMyComment] = useState('');
  const [canReviewMovie, setCanReviewMovie] = useState(false);
  const [savingReview, setSavingReview] = useState(false);
  const [reviewToDelete, setReviewToDelete] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const loadMovieData = async () => {
    setLoading(true);
    setError('');
    try {
      const [movieRes, reviewsRes] = await Promise.all([
        movieService.getMovieById(id),
        reviewService.getMovieReviews(id)
      ]);
      setMovie(movieRes.data);
      setReviews(reviewsRes.data || []);

      if (user) {
        const [watchRes, myBookingsRes] = await Promise.all([
          watchlistService.getMyWatchlist({ limit: 50 }),
          bookingService.getMyBookings().catch(() => ({ data: [] }))
        ]);
        const found = (watchRes.data?.items || []).find((w) => w.movie?._id === id);
        setWatchlistEntry(found || null);

        const eligible = (myBookingsRes.data || []).some(
          (b) => String(b.movie?._id || b.movie) === String(id) && b.status === 'confirmed' && b.paymentStatus === 'paid' && b.showHasEnded
        );
        setCanReviewMovie(eligible);

        const existingReview = (reviewsRes.data || []).find((r) => r.user?._id === user._id);
        if (existingReview) {
          setMyRating(Number(existingReview.rating) || 0);
          setMyComment(existingReview.comment || '');
        } else {
          setMyRating(0);
          setMyComment('');
        }
      } else {
        setCanReviewMovie(false);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load movie details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMovieData();
  }, [id, user?._id]);

  const handleToggleWatchlist = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    try {
      if (watchlistEntry) {
        await watchlistService.removeFromWatchlist(watchlistEntry._id);
        setWatchlistEntry(null);
        showToast('Removed from your watchlist');
      } else {
        const res = await watchlistService.addToWatchlist({ movieId: movie._id });
        setWatchlistEntry(res.data);
        showToast('Added to your watchlist');
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Watchlist update failed');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    if (Number(myRating) < 1 || Number(myRating) > 5) {
      showToast('Please select a 1 to 5 star rating');
      return;
    }
    if (myComment.trim().length > 500) {
      showToast('Comment cannot exceed 500 characters');
      return;
    }
    setSavingReview(true);
    try {
      await reviewService.upsertReview({
        movieId: movie._id,
        rating: Number(myRating),
        comment: myComment.trim()
      });
      await loadMovieData();
      showToast('Your review has been saved!');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save review');
    } finally {
      setSavingReview(false);
    }
  };

  const handleDeleteReview = async () => {
    if (!reviewToDelete) return;
    try {
      await reviewService.deleteReview(reviewToDelete._id);
      setReviewToDelete(null);
      await loadMovieData();
      showToast('Review deleted');
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete review');
    }
  };

  return (
    <DashboardLayout>
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 glass border border-indigo-500/40 text-indigo-200 px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl">
          {toast}
        </div>
      )}

      {loading ? (
        <div className="py-24">
          <Loader size="lg" />
        </div>
      ) : error || !movie ? (
        <div className="glass border border-red-500/30 rounded-xl p-8 text-center space-y-4">
          <p className="text-red-400">{error || 'Movie not found'}</p>
          <Button variant="outline" onClick={() => navigate('/home')}>
            Back to Home
          </Button>
        </div>
      ) : (
        <div className="space-y-10 animate-fade-in-up">
          <Link
            to="/home"
            className="inline-flex items-center space-x-1.5 text-sm text-slate-400 hover:text-indigo-400 transition-colors"
          >
            <ArrowLeft size={16} />
            <span>Back to Movies</span>
          </Link>

          {/* Hero Details Section */}
          <div className="glass rounded-3xl overflow-hidden border border-slate-800 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-4 space-y-3">
              <div className="aspect-[2/3] rounded-2xl overflow-hidden border border-slate-700/70 shadow-2xl bg-slate-950">
                <PosterImage
                  src={movie.posterUrl}
                  title={movie.title}
                  language={movie.language}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-center text-sm font-bold text-slate-200 break-words">
                {movie.title}
              </p>
            </div>

            <div className="lg:col-span-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={movie.status === 'coming_soon' ? 'warning' : 'success'}>
                    {movie.status === 'coming_soon' ? 'Coming Soon • Advance Booking' : 'Now Showing'}
                  </Badge>
                  <Badge variant="primary">{movie.movieType || 'Feature Film'}</Badge>
                  {(movie.formats || []).map((fmt) => (
                    <Badge key={fmt} variant="info">{fmt}</Badge>
                  ))}
                  {movie.isFeatured && <Badge variant="warning">Featured</Badge>}
                  {movie.isTrending && <Badge variant="danger">Trending</Badge>}
                </div>

                <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight break-words">
                  {movie.title}
                </h1>

                <div className="flex flex-wrap items-center gap-5 text-sm text-slate-300">
                  {Number(movie.rating) > 0 && (
                    <span className="inline-flex items-center space-x-1.5 text-amber-400 font-bold text-base">
                      <Star size={18} className="fill-amber-400" />
                      <span>{Number(movie.rating).toFixed(1)} / 5</span>
                      <span className="text-xs text-slate-400 font-normal">
                        ({movie.ratingsCount || 0} review{movie.ratingsCount === 1 ? '' : 's'})
                      </span>
                    </span>
                  )}
                  <span className="inline-flex items-center space-x-1.5 text-slate-400">
                    <Calendar size={15} />
                    <span>
                      {new Date(movie.releaseDate).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                  </span>
                  <span className="inline-flex items-center space-x-1.5 text-slate-400">
                    <Clock size={15} />
                    <span>{movie.duration} min</span>
                  </span>
                  <span className="inline-flex items-center space-x-1.5 text-slate-400">
                    <Globe size={15} />
                    <span>{movie.language}</span>
                  </span>
                </div>

                <p className="text-slate-300 leading-relaxed text-sm sm:text-base">
                  {movie.description}
                </p>

                {movie.director && (
                  <p className="text-sm text-slate-400">
                    <span className="font-semibold text-slate-200">Director:</span> {movie.director}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  {(movie.categories || []).map((cat) => (
                    <Link key={cat._id} to={`/categories?category=${cat.slug}`}>
                      <Badge variant="secondary" className="hover:border-indigo-400">
                        {cat.name}
                      </Badge>
                    </Link>
                  ))}
                  {(movie.keywords || []).map((kw) => (
                    <span
                      key={kw}
                      className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800/80 text-slate-400 border border-slate-700"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-800">
                <Button
                  onClick={() => {
                    setBookingTarget(movie);
                    setShowBooking(true);
                  }}
                  className="flex items-center space-x-2"
                >
                  <Ticket size={17} />
                  <span>
                    {movie.status === 'coming_soon' ? 'Book Advance Seats' : 'Book Tickets & Seats'} (from{' '}
                    {formatINR(
                      (() => {
                        const prices = (movie.theatres || []).flatMap((t) =>
                          (t?.theatre?.sections || []).map((s) => Number(s.price)).filter((p) => p > 0)
                        );
                        return prices.length > 0 ? Math.min(...prices) : movie.ticketPrice || 150;
                      })()
                    )})
                  </span>
                </Button>

                <Button
                  variant={watchlistEntry ? 'success' : 'secondary'}
                  onClick={handleToggleWatchlist}
                  className="flex items-center space-x-2"
                >
                  <Bookmark size={16} className={watchlistEntry ? 'fill-white' : ''} />
                  <span>{watchlistEntry ? 'Saved in Watchlist' : 'Add to Watchlist'}</span>
                </Button>

                {movie.trailerUrl && (
                  <Button
                    variant="outline"
                    onClick={() => setShowTrailer(true)}
                    className="flex items-center space-x-2"
                  >
                    <PlayCircle size={17} />
                    <span>Watch Trailer</span>
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Cast Grid */}
          {movie.cast && movie.cast.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-slate-100">Cast &amp; Crew</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {movie.cast.map((member, idx) => (
                  <div
                    key={`${member.name}-${idx}`}
                    className="glass rounded-xl p-4 border border-slate-800 flex items-center space-x-3"
                  >
                    <div className="h-11 w-11 rounded-full bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300 shrink-0">
                      <UserCheck size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-100 truncate">{member.name}</p>
                      <p className="text-xs text-indigo-300 truncate">
                        {member.character || member.role}
                      </p>
                      <p className="text-[11px] text-slate-500">{member.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Reviews & Ratings */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 glass rounded-2xl p-6 border border-slate-800 space-y-4 h-fit">
              <div className="flex items-center space-x-2">
                <MessageSquarePlus size={18} className="text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-100">Rate &amp; Review</h2>
              </div>

              {user ? (
                canReviewMovie ? (
                  <form onSubmit={handleSubmitReview} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                        Your Rating * (1–5 Stars)
                      </label>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const active = star <= (hoverRating || myRating);
                          return (
                            <button
                              key={star}
                              type="button"
                              onMouseEnter={() => setHoverRating(star)}
                              onMouseLeave={() => setHoverRating(0)}
                              onClick={() => setMyRating(star)}
                              aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                              className="p-1 rounded-lg hover:bg-slate-800/50 transition-transform hover:scale-110"
                            >
                              <Star
                                size={24}
                                className={
                                  active
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-slate-500 dark:text-slate-600'
                                }
                              />
                            </button>
                          );
                        })}
                        {myRating > 0 && (
                          <span className="ml-2 text-xs font-bold text-amber-400">
                            {myRating} / 5
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <Textarea
                        label="Review Comment (Optional, max 500 chars)"
                        value={myComment}
                        maxLength={500}
                        onChange={(e) => setMyComment(e.target.value)}
                        placeholder="Share your thoughts on cinematography, pacing, or cast..."
                        rows={3}
                      />
                      <span className="text-[11px] text-slate-400 block text-right mt-1">
                        {myComment.length} / 500
                      </span>
                    </div>
                    <Button type="submit" disabled={savingReview} className="w-full">
                      {savingReview ? 'Saving Review...' : 'Save Review'}
                    </Button>
                  </form>
                ) : (
                  <div className="text-sm text-slate-400 space-y-3">
                    <p>
                      Only guests with a confirmed booking whose show has ended can write or edit a review. Check{' '}
                      <Link to="/bookings" className="text-indigo-400 hover:underline font-semibold">
                        My Tickets
                      </Link>{' '}
                      after your show finishes.
                    </p>
                  </div>
                )
              ) : (
                <div className="text-sm text-slate-400 space-y-3">
                  <p>Sign in to rate this movie and share a review.</p>
                  <Button size="sm" onClick={() => navigate('/login')}>
                    Sign In
                  </Button>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-lg font-bold text-slate-100">
                Audience Reviews ({reviews.length})
              </h2>

              {reviews.length === 0 ? (
                <div className="glass rounded-2xl p-6 border border-slate-800 text-sm text-slate-400">
                  No reviews yet. Be the first to review {movie.title}!
                </div>
              ) : (
                <div className="space-y-3">
                  {reviews.map((rev) => {
                    const canDelete = user && (user._id === rev.user?._id || user.role === 'admin');
                    return (
                      <div
                        key={rev._id}
                        className="glass rounded-xl p-4 border border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center space-x-2">
                            <span className="text-sm font-bold text-slate-100">
                              {rev.user?.name || 'Viewer'}
                            </span>
                            <Badge variant="warning">★ {rev.rating} / 5</Badge>
                            <span className="text-[11px] text-slate-400">
                              {new Date(rev.updatedAt || rev.createdAt).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric'
                              })}
                            </span>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setReviewToDelete(rev)}
                              className="text-slate-500 hover:text-red-400 p-1 rounded transition-colors"
                              title="Delete review"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </div>
                        {rev.comment && (
                          <p className="text-sm text-slate-300 leading-relaxed">{rev.comment}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Similar Movies */}
          {movie.similar && movie.similar.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-slate-100">Similar Movies</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {movie.similar.map((sim) => (
                  <MovieCard
                    key={sim._id}
                    movie={sim}
                    onBookClick={(m) => {
                      setBookingTarget(m);
                      setShowBooking(true);
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Trailer Modal (Supports YouTube & MP4) */}
      <Modal
        isOpen={showTrailer}
        onClose={() => setShowTrailer(false)}
        title={`${movie?.title || 'Movie'} — Trailer Preview`}
        size="xl"
      >
        {(() => {
          const trailerCheck = validateTrailerUrl(movie?.trailerUrl);
          if (trailerCheck.type === 'youtube') {
            return (
              <div className="w-full aspect-video rounded-xl overflow-hidden bg-black">
                <iframe
                  src={buildYouTubeEmbedUrl(trailerCheck.youtubeId, { muted: false })}
                  title={`${movie?.title || 'Movie'} Trailer`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              </div>
            );
          }
          if (trailerCheck.type === 'mp4') {
            return (
              <video
                src={movie.trailerUrl}
                controls
                autoPlay
                className="w-full rounded-xl bg-black max-h-[65vh]"
              >
                Your browser does not support HTML5 video playback.
              </video>
            );
          }
          return <p className="text-sm text-slate-400">No trailer available.</p>;
        })()}
      </Modal>

      <SeatBookingModal
        isOpen={showBooking}
        onClose={() => setShowBooking(false)}
        movie={bookingTarget || movie}
      />

      <ConfirmDialog
        isOpen={Boolean(reviewToDelete)}
        title="Delete Review?"
        message="Are you sure you want to delete this review? The movie rating will be recalculated."
        confirmText="Delete"
        onConfirm={handleDeleteReview}
        onCancel={() => setReviewToDelete(null)}
      />
    </DashboardLayout>
  );
};

export default MovieDetails;
