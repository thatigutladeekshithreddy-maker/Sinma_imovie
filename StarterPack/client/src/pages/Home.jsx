import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Flame,
  CalendarClock,
  Sparkles,
  Ticket,
  Bookmark,
  Star,
  Clock,
  ChevronRight,
  Film,
  Clapperboard,
  Volume2,
  VolumeX
} from 'lucide-react';
import { movieService } from '../services/movieService';
import { categoryService } from '../services/categoryService';
import { watchlistService } from '../services/watchlistService';
import { useAuth } from '../context/AuthContext';
import { validateTrailerUrl, buildYouTubeEmbedUrl } from '../utils/trailerUtils';
import DashboardLayout from '../layouts/DashboardLayout';
import MovieCard from '../components/MovieCard';
import PosterImage from '../components/PosterImage';
import SeatBookingModal from '../components/SeatBookingModal';
import MovieSearchDropdown from '../components/MovieSearchDropdown';
import Button from '../components/Button';
import Badge from '../components/Badge';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';

const Home = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [homeData, setHomeData] = useState({
    featured: [],
    trending: [],
    popular: [],
    nowShowing: [],
    comingSoon: []
  });
  const [categories, setCategories] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [watchlistMap, setWatchlistMap] = useState({});
  const [heroIndex, setHeroIndex] = useState(0);
  const [slideResetKey, setSlideResetKey] = useState(0);
  const [isHeroMuted, setIsHeroMuted] = useState(true);
  const [heroVideoError, setHeroVideoError] = useState(false);
  const heroVideoRef = useRef(null);
  const hasAdvancedRef = useRef(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [bookingMovie, setBookingMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [homeRes, catRes] = await Promise.all([
        movieService.getHomeMovies(),
        categoryService.getCategories({ activeOnly: true })
      ]);
      setHomeData(
        homeRes.data || { featured: [], trending: [], popular: [], nowShowing: [], comingSoon: [] }
      );
      setHeroIndex(0);
      setCategories(catRes.data || []);

      if (user) {
        const [watchRes, recRes] = await Promise.all([
          watchlistService.getMyWatchlist({ limit: 50 }),
          movieService.getRecommendations(4)
        ]);
        const map = {};
        (watchRes.data?.items || []).forEach((entry) => {
          if (entry.movie?._id) {
            map[entry.movie._id] = entry._id;
          }
        });
        setWatchlistMap(map);
        setRecommendations(recRes.data?.items || []);
      } else {
        setWatchlistMap({});
        setRecommendations([]);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load movies.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user?._id]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const handleToggleWatchlist = async (movie) => {
    if (!user) {
      navigate('/login');
      return;
    }

    const existingId = watchlistMap[movie._id];
    try {
      if (existingId) {
        await watchlistService.removeFromWatchlist(existingId);
        setWatchlistMap((prev) => {
          const next = { ...prev };
          delete next[movie._id];
          return next;
        });
        showToast(`Removed "${movie.title}" from Watchlist`);
      } else {
        const res = await watchlistService.addToWatchlist({ movieId: movie._id });
        setWatchlistMap((prev) => ({ ...prev, [movie._id]: res.data._id }));
        showToast(`Added "${movie.title}" to Watchlist`);
      }
    } catch (err) {
      showToast(err.response?.data?.message || 'Could not update watchlist');
    }
  };

  const handleSearchSubmit = (val) => {
    const q = (val ?? searchQuery).trim();
    navigate(q ? `/categories?search=${encodeURIComponent(q)}` : '/categories');
  };

  const spotlight = homeData.featured[heroIndex] || homeData.nowShowing[0] || homeData.popular[0];
  const isSpotlightComingSoon = spotlight?.status === 'coming_soon';
  const spotlightTrailer = validateTrailerUrl(spotlight?.trailerUrl);
  const hasFullBgVideo = spotlightTrailer.type === 'mp4' && !heroVideoError;
  const hasYouTubeTrailer = spotlightTrailer.type === 'youtube';

  const goToNextSlide = () => {
    if (hasAdvancedRef.current) return;
    if (homeData.featured.length <= 1) {
      if (heroVideoRef.current) {
        heroVideoRef.current.currentTime = 0;
        heroVideoRef.current.play().catch(() => {});
      }
      return;
    }
    hasAdvancedRef.current = true;
    setHeroIndex((prev) => (prev + 1) % homeData.featured.length);
  };

  // Reset video state and advance guard whenever the active slide changes
  useEffect(() => {
    hasAdvancedRef.current = false;
    setHeroVideoError(false);
    if (heroVideoRef.current) {
      heroVideoRef.current.currentTime = 0;
      heroVideoRef.current.muted = isHeroMuted;
      heroVideoRef.current.play().catch(() => {});
    }
  }, [spotlight?._id, spotlight?.trailerUrl, slideResetKey]);

  // 15-second timer for image-only or YouTube slides (cleared on unmount or slide change)
  useEffect(() => {
    if (homeData.featured.length <= 1) return undefined;
    if (hasFullBgVideo) return undefined;

    const timer = setTimeout(() => {
      goToNextSlide();
    }, 15000);

    return () => clearTimeout(timer);
  }, [homeData.featured.length, heroIndex, slideResetKey, hasFullBgVideo]);

  // Keep native HTML video element mute state synced with Unmute button
  useEffect(() => {
    if (heroVideoRef.current) {
      heroVideoRef.current.muted = isHeroMuted;
    }
  }, [isHeroMuted]);

  const handleToggleHeroMute = () => {
    setIsHeroMuted((prev) => {
      const next = !prev;
      if (heroVideoRef.current) {
        heroVideoRef.current.muted = next;
      }
      return next;
    });
  };

  const handleVideoTimeUpdate = (e) => {
    if (e.currentTarget.currentTime >= 15) {
      goToNextSlide();
    }
  };

  const handleSelectSlide = (idx) => {
    hasAdvancedRef.current = false;
    setHeroIndex(idx);
    setSlideResetKey((k) => k + 1);
    if (heroVideoRef.current) {
      heroVideoRef.current.currentTime = 0;
      heroVideoRef.current.play().catch(() => {});
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-10">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 glass border border-indigo-500/40 text-indigo-200 px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl animate-fade-in-up">
            {toast}
          </div>
        )}

        {/* Top Search */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Now Showing &amp; Advance Booking
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Explore movies by genre and format, curate your watchlist, and book theater seats in ₹.
            </p>
          </div>
          <MovieSearchDropdown
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onSearch={handleSearchSubmit}
            onBookMovie={(movie) => setBookingMovie(movie)}
            placeholder="Search movies, genres, actors, directors, keywords..."
            className="w-full lg:w-96"
            align="right"
          />
        </div>

        {loading ? (
          <div className="py-20">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-red-400 text-sm">{error}</p>
            <Button size="sm" onClick={loadData}>Retry</Button>
          </div>
        ) : !spotlight ? (
          <EmptyState
            icon={Film}
            title="No movies available yet"
            description="Ask an administrator to add movies or run the database seed script."
          />
        ) : (
          <>
            {/* Featured Spotlight Hero — Constant Banner Size, Full-Bleed Video & 15s Auto-Slide */}
            <section className="relative rounded-3xl overflow-hidden border border-slate-800 bg-slate-950 shadow-2xl animate-fade-in-up preserve-dark">
              {hasFullBgVideo ? (
                <div className="relative grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[380px] lg:min-h-[430px]">
                  {/* Full-Banner Background Poster (prevents black box) + Absolute Cover Video */}
                  <div className="absolute inset-0 z-0">
                    <PosterImage
                      src={spotlight.bannerUrl || spotlight.posterUrl}
                      title={spotlight.title}
                      language={spotlight.language}
                      className="w-full h-full object-cover object-center"
                    />
                    <video
                      ref={heroVideoRef}
                      key={spotlight._id}
                      src={spotlight.trailerUrl.trim()}
                      autoPlay
                      muted={isHeroMuted}
                      playsInline
                      onTimeUpdate={handleVideoTimeUpdate}
                      onEnded={goToNextSlide}
                      onError={() => setHeroVideoError(true)}
                      className="hero-banner-video absolute inset-0 w-full h-full object-cover object-center"
                    />
                    <div className="hero-video-overlay absolute inset-0 pointer-events-none" />
                  </div>

                  {/* Unmute / Mute Button */}
                  <button
                    type="button"
                    onClick={handleToggleHeroMute}
                    className="absolute top-4 right-4 z-20 inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-950/85 hover:bg-slate-900 text-slate-100 border border-slate-700/80 backdrop-blur-md shadow-lg transition-colors"
                  >
                    {isHeroMuted ? (
                      <VolumeX size={14} className="text-amber-400" />
                    ) : (
                      <Volume2 size={14} className="text-emerald-400" />
                    )}
                    <span>{isHeroMuted ? 'Unmute' : 'Mute'}</span>
                  </button>

                  {/* Left Foreground Content (keeps identical padding & sizing as no-video slide) */}
                  <div className="lg:col-span-7 p-6 sm:p-10 space-y-5 relative z-10 flex flex-col justify-center">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning" className="uppercase tracking-wider">
                        {isSpotlightComingSoon ? 'Coming Soon • Advance Booking' : 'Now Showing'}
                      </Badge>
                      <Badge variant="primary">{spotlight.language}</Badge>
                      {(spotlight.formats || []).map((fmt) => (
                        <span
                          key={fmt}
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30"
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>

                    <h2 className="hero-text-shadow text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight break-words">
                      {spotlight.title}
                    </h2>

                    <p className="hero-text-shadow text-sm sm:text-base text-slate-100 dark:text-slate-300 leading-relaxed max-w-2xl">
                      {spotlight.description}
                    </p>

                    <div className="hero-text-shadow flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-100 dark:text-slate-300">
                      {Number(spotlight.rating) > 0 && (
                        <span className="inline-flex items-center space-x-1.5 text-amber-400 font-bold">
                          <Star size={16} className="fill-amber-400" />
                          <span>{Number(spotlight.rating).toFixed(1)} / 5</span>
                        </span>
                      )}
                      <span className="inline-flex items-center space-x-1.5 text-slate-100 dark:text-slate-300">
                        <Clock size={15} />
                        <span>{spotlight.duration} min</span>
                      </span>
                      <span className="text-slate-100 dark:text-slate-300">
                        {new Date(spotlight.releaseDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(spotlight.categories || []).map((cat) => (
                          <Badge key={cat._id} variant="secondary">{cat.name}</Badge>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <Button
                        onClick={() => setBookingMovie(spotlight)}
                        className="flex items-center space-x-2 !text-white"
                      >
                        <Ticket size={16} />
                        <span>
                          {isSpotlightComingSoon ? 'Book Advance Seats' : 'Book Tickets & Seats'}
                        </span>
                      </Button>
                      <Link to={`/movies/${spotlight._id}`}>
                        <Button
                          variant="secondary"
                          className="!bg-slate-800/80 hover:!bg-slate-700/90 !text-white !border-slate-600/70 backdrop-blur-sm"
                        >
                          Movie Details
                        </Button>
                      </Link>
                      <Button
                        variant="outline"
                        onClick={() => handleToggleWatchlist(spotlight)}
                        className="flex items-center space-x-1.5 !bg-slate-900/65 hover:!bg-slate-800/85 !text-white !border-slate-500/70 backdrop-blur-sm"
                      >
                        <Bookmark
                          size={15}
                          className={watchlistMap[spotlight._id] ? 'fill-emerald-400 text-emerald-400' : ''}
                        />
                        <span>{watchlistMap[spotlight._id] ? 'In Watchlist' : 'Watchlist'}</span>
                      </Button>
                    </div>

                    {homeData.featured.length > 1 && (
                      <div className="flex items-center space-x-2 pt-2">
                        {homeData.featured.map((item, idx) => (
                          <button
                            key={item._id}
                            type="button"
                            aria-label={`Spotlight ${item.title}`}
                            onClick={() => handleSelectSlide(idx)}
                            className={`h-2 rounded-full transition-all duration-300 ${
                              idx === heroIndex ? 'w-8 bg-indigo-500' : 'w-2 bg-slate-700 hover:bg-slate-500'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                  <div
                    className={`${
                      hasYouTubeTrailer ? 'lg:col-span-6' : 'lg:col-span-7'
                    } p-6 sm:p-10 space-y-5 relative z-10 flex flex-col justify-center`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="warning" className="uppercase tracking-wider">
                        {isSpotlightComingSoon ? 'Coming Soon • Advance Booking' : 'Now Showing'}
                      </Badge>
                      <Badge variant="primary">{spotlight.language}</Badge>
                      {(spotlight.formats || []).map((fmt) => (
                        <span
                          key={fmt}
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30"
                        >
                          {fmt}
                        </span>
                      ))}
                    </div>

                    <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight break-words">
                      {spotlight.title}
                    </h2>

                    <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                      {spotlight.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-300">
                      {Number(spotlight.rating) > 0 && (
                        <span className="inline-flex items-center space-x-1.5 text-amber-400 font-bold">
                          <Star size={16} className="fill-amber-400" />
                          <span>{Number(spotlight.rating).toFixed(1)} / 5</span>
                        </span>
                      )}
                      <span className="inline-flex items-center space-x-1.5 text-slate-400">
                        <Clock size={15} />
                        <span>{spotlight.duration} min</span>
                      </span>
                      <span className="text-slate-400">
                        {new Date(spotlight.releaseDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric'
                        })}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(spotlight.categories || []).map((cat) => (
                          <Badge key={cat._id} variant="secondary">{cat.name}</Badge>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <Button
                        onClick={() => setBookingMovie(spotlight)}
                        className="flex items-center space-x-2"
                      >
                        <Ticket size={16} />
                        <span>
                          {isSpotlightComingSoon ? 'Book Advance Seats' : 'Book Tickets & Seats'}
                        </span>
                      </Button>
                      <Link to={`/movies/${spotlight._id}`}>
                        <Button
                          variant="secondary"
                          className="!bg-slate-800/80 hover:!bg-slate-700/90 !text-white !border-slate-600/70"
                        >
                          Movie Details
                        </Button>
                      </Link>
                      <Button
                        variant="outline"
                        onClick={() => handleToggleWatchlist(spotlight)}
                        className="flex items-center space-x-1.5 !bg-slate-900/65 hover:!bg-slate-800/85 !text-white !border-slate-500/70"
                      >
                        <Bookmark
                          size={15}
                          className={watchlistMap[spotlight._id] ? 'fill-emerald-400 text-emerald-400' : ''}
                        />
                        <span>{watchlistMap[spotlight._id] ? 'In Watchlist' : 'Watchlist'}</span>
                      </Button>
                    </div>

                    {homeData.featured.length > 1 && (
                      <div className="flex items-center space-x-2 pt-2">
                        {homeData.featured.map((item, idx) => (
                          <button
                            key={item._id}
                            type="button"
                            aria-label={`Spotlight ${item.title}`}
                            onClick={() => handleSelectSlide(idx)}
                            className={`h-2 rounded-full transition-all duration-300 ${
                              idx === heroIndex ? 'w-8 bg-indigo-500' : 'w-2 bg-slate-700 hover:bg-slate-500'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right Side: YouTube Trailer Embed or Banner Image Fallback */}
                  {hasYouTubeTrailer ? (
                    <div className="lg:col-span-6 p-4 sm:p-6 flex items-center justify-center bg-slate-950/90">
                      <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-800 bg-black shadow-2xl">
                        <iframe
                          key={`${spotlight._id}-${spotlightTrailer.youtubeId}-${isHeroMuted ? 'muted' : 'unmuted'}`}
                          src={buildYouTubeEmbedUrl(spotlightTrailer.youtubeId, { muted: isHeroMuted })}
                          title={`${spotlight.title} Trailer`}
                          allow="autoplay; encrypted-media; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />

                        <button
                          type="button"
                          onClick={handleToggleHeroMute}
                          className="absolute top-3 right-3 z-20 inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-slate-950/85 hover:bg-slate-900 text-slate-100 border border-slate-700/80 backdrop-blur-md shadow-lg transition-colors"
                        >
                          {isHeroMuted ? (
                            <VolumeX size={14} className="text-amber-400" />
                          ) : (
                            <Volume2 size={14} className="text-emerald-400" />
                          )}
                          <span>{isHeroMuted ? 'Unmute' : 'Mute'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="lg:col-span-5 min-h-[280px] sm:min-h-[360px] lg:min-h-[430px] relative overflow-hidden bg-slate-950">
                      <PosterImage
                        src={spotlight.bannerUrl || spotlight.posterUrl}
                        title={spotlight.title}
                        language={spotlight.language}
                        className="w-full h-full object-cover object-center transition-transform duration-700 hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-slate-950 via-slate-950/30 to-transparent pointer-events-none" />
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Quick Category Pills with live DB counts */}
            {categories.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400">
                    Browse by Genre
                  </h3>
                  <Link
                    to="/categories"
                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                  >
                    <span>All Genres</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="flex flex-wrap gap-2">
                  {categories.map((cat) => (
                    <Link
                      key={cat._id}
                      to={`/categories?category=${cat.slug}`}
                      className="px-4 py-2 rounded-xl text-xs font-semibold glass border border-slate-800 hover:border-indigo-500/50 text-slate-300 hover:text-indigo-300 transition-all"
                    >
                      {cat.name} <span className="text-slate-500 ml-1">({cat.movieCount || 0})</span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Now Showing */}
            {homeData.nowShowing && homeData.nowShowing.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Clapperboard size={20} className="text-indigo-400" />
                    <h2 className="text-xl font-bold text-slate-100">Now Showing</h2>
                  </div>
                  <Link
                    to="/categories?status=now_showing"
                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                  >
                    <span>Explore all</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {homeData.nowShowing.map((movie) => (
                    <MovieCard
                      key={movie._id}
                      movie={movie}
                      inWatchlist={Boolean(watchlistMap[movie._id])}
                      onToggleWatchlist={handleToggleWatchlist}
                      onBookClick={setBookingMovie}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Coming Soon — Advance Booking */}
            {homeData.comingSoon && homeData.comingSoon.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <CalendarClock size={20} className="text-amber-400" />
                    <h2 className="text-xl font-bold text-slate-100">
                      Coming Soon — Advance Booking Open
                    </h2>
                  </div>
                  <Link
                    to="/categories?status=coming_soon"
                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                  >
                    <span>See upcoming</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {homeData.comingSoon.map((movie) => (
                    <MovieCard
                      key={movie._id}
                      movie={movie}
                      inWatchlist={Boolean(watchlistMap[movie._id])}
                      onToggleWatchlist={handleToggleWatchlist}
                      onBookClick={setBookingMovie}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Personalized Recommendations Preview (Logged-in Users) */}
            {user && recommendations.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Sparkles size={20} className="text-violet-400" />
                    <h2 className="text-xl font-bold text-slate-100">Recommended For You</h2>
                  </div>
                  <Link
                    to="/recommendations"
                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                  >
                    <span>See all picks</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {recommendations.map((movie) => (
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
              </section>
            )}

            {/* Trending Now */}
            {homeData.trending.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <Flame size={20} className="text-rose-400" />
                    <h2 className="text-xl font-bold text-slate-100">Trending Now</h2>
                  </div>
                  <Link
                    to="/categories?trending=true"
                    className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 inline-flex items-center"
                  >
                    <span>Explore all</span>
                    <ChevronRight size={14} />
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {homeData.trending.slice(0, 4).map((movie) => (
                    <MovieCard
                      key={movie._id}
                      movie={movie}
                      inWatchlist={Boolean(watchlistMap[movie._id])}
                      onToggleWatchlist={handleToggleWatchlist}
                      onBookClick={setBookingMovie}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <SeatBookingModal
        isOpen={Boolean(bookingMovie)}
        onClose={() => setBookingMovie(null)}
        movie={bookingMovie}
      />
    </DashboardLayout>
  );
};

export default Home;
