import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Film, SlidersHorizontal } from 'lucide-react';
import { movieService } from '../services/movieService';
import { categoryService } from '../services/categoryService';
import { watchlistService } from '../services/watchlistService';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import MovieCard from '../components/MovieCard';
import SeatBookingModal from '../components/SeatBookingModal';
import MovieSearchDropdown from '../components/MovieSearchDropdown';
import Select from '../components/Select';
import Pagination from '../components/Pagination';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import Button from '../components/Button';

const FORMAT_FILTERS = ['', 'IMAX', '4DX', '3D', 'Dolby Atmos', '2D'];

const Categories = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Derive active filter values from URL search params so browser Back/Forward always restores them
  const activeSearch = searchParams.get('search') || '';
  const selectedCategory = searchParams.get('category') || '';
  const selectedFormat = searchParams.get('format') || '';
  const selectedStatus = searchParams.get('status') || '';
  const sort = searchParams.get('sort') || 'popular';
  const trending = searchParams.get('trending') === 'true';
  const page = Math.max(parseInt(searchParams.get('page'), 10) || 1, 1);

  const [searchInput, setSearchInput] = useState(activeSearch);

  const [categories, setCategories] = useState([]);
  const [moviesData, setMoviesData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [watchlistMap, setWatchlistMap] = useState({});
  const [bookingMovie, setBookingMovie] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  useEffect(() => {
    categoryService
      .getCategories({ activeOnly: true })
      .then((res) => setCategories(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setWatchlistMap({});
      return;
    }
    watchlistService
      .getMyWatchlist({ limit: 50 })
      .then((res) => {
        const map = {};
        (res.data?.items || []).forEach((entry) => {
          if (entry.movie?._id) map[entry.movie._id] = entry._id;
        });
        setWatchlistMap(map);
      })
      .catch(() => {});
  }, [user?._id]);

  // Keep the search input box synced when URL changes via Back/Forward or external links
  useEffect(() => {
    setSearchInput(activeSearch);
  }, [activeSearch]);

  const updateUrlFilters = (overrides = {}) => {
    const next = {
      search: activeSearch,
      category: selectedCategory,
      format: selectedFormat,
      status: selectedStatus,
      sort,
      trending: trending ? 'true' : '',
      page: String(page),
      ...overrides
    };

    const params = new URLSearchParams();
    if (next.search && next.search.trim()) params.set('search', next.search.trim());
    if (next.category) params.set('category', next.category);
    if (next.format) params.set('format', next.format);
    if (next.status) params.set('status', next.status);
    if (next.sort && next.sort !== 'popular') params.set('sort', next.sort);
    if (next.trending === 'true') params.set('trending', 'true');
    if (next.page && Number(next.page) > 1) params.set('page', String(next.page));

    setSearchParams(params);
  };

  const fetchMovies = async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        page,
        limit: 8,
        sort
      };
      if (activeSearch.trim()) params.search = activeSearch.trim();
      if (selectedCategory) params.category = selectedCategory;
      if (selectedFormat) params.format = selectedFormat;
      if (selectedStatus) params.status = selectedStatus;
      if (trending) params.trending = 'true';

      const res = await movieService.getMovies(params);
      setMoviesData(res.data || { items: [], total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load movies.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMovies();
  }, [searchParams]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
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
      showToast(err.response?.data?.message || 'Watchlist action failed');
    }
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams({});
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 glass border border-indigo-500/40 text-indigo-200 px-4 py-2.5 rounded-xl text-sm font-medium shadow-xl">
            {toast}
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Browse &amp; Filter Movies
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Filter by genre, screening format (IMAX, 4DX, 3D, Dolby Atmos), or search by title &amp; cast.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-400 bg-slate-800/70 px-3 py-1.5 rounded-full border border-slate-700 self-start">
            {moviesData.total} movie{moviesData.total === 1 ? '' : 's'} found
          </span>
        </div>

        {/* Search & Sort Bar */}
        <div className="glass rounded-2xl p-4 sm:p-5 border border-slate-800 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <MovieSearchDropdown
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onSearch={(val) => {
                  const q = (val ?? searchInput).trim();
                  updateUrlFilters({ search: q, page: '1' });
                }}
                onBookMovie={(movie) => setBookingMovie(movie)}
                placeholder="Search title, director, actor, genre, keyword..."
                align="left"
              />
            </div>
            <div className="md:col-span-3">
              <Select
                value={selectedStatus}
                onChange={(e) => {
                  updateUrlFilters({ status: e.target.value, page: '1' });
                }}
                placeholder="All Release Statuses"
                options={[
                  { value: 'now_showing', label: 'Now Showing' },
                  { value: 'coming_soon', label: 'Coming Soon (Advance)' }
                ]}
              />
            </div>
            <div className="md:col-span-2">
              <Select
                value={sort}
                onChange={(e) => {
                  updateUrlFilters({ sort: e.target.value || 'popular', page: '1' });
                }}
                placeholder="Sort by"
                options={[
                  { value: 'popular', label: 'Most Popular' },
                  { value: 'rating', label: 'Highest Rated' },
                  { value: 'latest', label: 'Latest Release' },
                  { value: 'title', label: 'Title (A–Z)' }
                ]}
              />
            </div>
            <div className="md:col-span-2">
              <Button variant="outline" className="w-full" onClick={handleResetFilters}>
                Reset
              </Button>
            </div>
          </div>

          {/* Genre Chips */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 flex items-center space-x-1.5">
              <SlidersHorizontal size={12} />
              <span>Genres</span>
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateUrlFilters({ category: '', page: '1' })}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  selectedCategory === ''
                    ? 'bg-indigo-600 border-indigo-400 text-white'
                    : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                All Genres
              </button>
              {categories.map((cat) => (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => updateUrlFilters({ category: cat.slug, page: '1' })}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    selectedCategory === cat.slug
                      ? 'bg-indigo-600 border-indigo-400 text-white'
                      : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Screening Format Pills */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-slate-500 block">
              Screening Format
            </span>
            <div className="flex flex-wrap gap-2">
              {FORMAT_FILTERS.map((fmt) => (
                <button
                  key={fmt || 'all'}
                  type="button"
                  onClick={() => updateUrlFilters({ format: fmt, page: '1' })}
                  className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                    selectedFormat === fmt
                      ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  {fmt || 'All Formats'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Results Grid */}
        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={fetchMovies}>Retry</Button>
          </div>
        ) : moviesData.items.length === 0 ? (
          <EmptyState
            icon={Film}
            title="No matching movies"
            description="Try clearing your search or choosing a different genre/format."
            actionText="Reset Filters"
            onAction={handleResetFilters}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {moviesData.items.map((movie) => (
                <MovieCard
                  key={movie._id}
                  movie={movie}
                  inWatchlist={Boolean(watchlistMap[movie._id])}
                  onToggleWatchlist={handleToggleWatchlist}
                  onBookClick={setBookingMovie}
                />
              ))}
            </div>

            <Pagination
              currentPage={moviesData.page}
              totalPages={moviesData.pages}
              onPageChange={(newPage) => updateUrlFilters({ page: String(newPage) })}
            />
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

export default Categories;
