import React, { useState, useEffect } from 'react';
import { Plus, Edit3, Trash2, Upload, Film, X } from 'lucide-react';
import { movieService } from '../services/movieService';
import { categoryService } from '../services/categoryService';
import { theatreService } from '../services/theatreService';
import DashboardLayout from '../layouts/DashboardLayout';
import Table from '../components/Table';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import SearchBar from '../components/SearchBar';
import Pagination from '../components/Pagination';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Input from '../components/Input';
import Select from '../components/Select';
import Textarea from '../components/Textarea';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import PosterImage from '../components/PosterImage';
import { formatINR } from '../utils/formatCurrency';

const ALL_FORMATS = ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos'];
const MOVIE_TYPES = [
  'Feature Film',
  'Blockbuster',
  'Indie',
  'Sci-Fi Epic',
  'Action Thriller',
  'Classic',
  'Animation'
];

const EMPTY_FORM = {
  title: '',
  description: '',
  categories: [],
  keywords: '',
  posterUrl: '',
  bannerUrl: '',
  status: 'now_showing',
  trailerUrl: '',
  releaseDate: '',
  duration: '120',
  language: 'Hindi',
  movieType: 'Feature Film',
  formats: ['2D', 'IMAX'],
  theatres: [],
  director: '',
  rating: '0',
  popularityScore: '70',
  isFeatured: true,
  isTrending: false,
  actorsText: '',
  cast: [{ name: '', character: '', role: 'Lead Actor' }]
};

const AdminMovies = () => {
  const [moviesData, setMoviesData] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [categories, setCategories] = useState([]);
  const [theatres, setTheatres] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [trailerError, setTrailerError] = useState('');
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  // Delete confirmation
  const [movieToDelete, setMovieToDelete] = useState(null);

  const loadMovies = async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 8, sort: 'latest' };
      if (search.trim()) params.search = search.trim();
      const res = await movieService.getMovies(params);
      setMoviesData(res.data || { items: [], total: 0, page: 1, pages: 1 });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load movies.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    categoryService
      .getCategories()
      .then((res) => setCategories(res.data || []))
      .catch(() => {});
    theatreService
      .getTheatres({ activeOnly: true })
      .then((res) => setTheatres(res.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadMovies();
  }, [page]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      releaseDate: new Date().toISOString().split('T')[0],
      categories: categories[0] ? [categories[0]._id] : [],
      theatres: theatres[0]
        ? [{ theatre: theatres[0]._id, showtimes: (theatres[0].showtimes || []).join(', ') }]
        : []
    });
    setFormError('');
    setTrailerError('');
    setVideoProgress(0);
    setModalOpen(true);
  };

  const openEditModal = (movie) => {
    setEditingId(movie._id);
    setForm({
      title: movie.title || '',
      description: movie.description || '',
      categories: (movie.categories || []).map((c) => c._id || c),
      keywords: (movie.keywords || []).join(', '),
      posterUrl: movie.posterUrl || '',
      bannerUrl: movie.bannerUrl || '',
      status: movie.status || 'now_showing',
      trailerUrl: movie.trailerUrl || '',
      releaseDate: movie.releaseDate ? new Date(movie.releaseDate).toISOString().split('T')[0] : '',
      duration: String(movie.duration || 120),
      language: movie.language || 'Hindi',
      movieType: movie.movieType || 'Feature Film',
      formats: movie.formats?.length > 0 ? movie.formats : ['2D'],
      theatres: (movie.theatres || []).map((entry) => ({
        theatre: entry.theatre?._id || entry.theatre,
        showtimes: (entry.showtimes || entry.theatre?.showtimes || []).join(', ')
      })),
      director: movie.director || '',
      rating: String(movie.rating ?? 0),
      popularityScore: String(movie.popularityScore ?? 50),
      isFeatured: Boolean(movie.isFeatured),
      isTrending: Boolean(movie.isTrending),
      actorsText: (movie.cast || []).map((c) => c.name).filter(Boolean).join(', '),
      cast: movie.cast?.length > 0 ? movie.cast : [{ name: '', character: '', role: 'Lead Actor' }]
    });
    setFormError('');
    setTrailerError('');
    setVideoProgress(0);
    setModalOpen(true);
  };

  const handlePosterUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPoster(true);
    setFormError('');
    try {
      const res = await movieService.uploadPoster(file);
      setForm((prev) => ({ ...prev, posterUrl: res.data.posterUrl }));
    } catch (err) {
      setFormError(err.response?.data?.message || 'Poster upload failed');
    } finally {
      setUploadingPoster(false);
    }
  };

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const extOk = /\.(mp4|webm)$/i.test(file.name);
    const mimeOk = file.type === 'video/mp4' || file.type === 'video/webm';
    if (!extOk || !mimeOk) {
      setTrailerError('Unsupported video type. Please select an MP4 or WebM file.');
      e.target.value = '';
      return;
    }

    if (file.size > 100 * 1024 * 1024) {
      setTrailerError('Video file is too large. Maximum allowed size is 100MB.');
      e.target.value = '';
      return;
    }

    setUploadingVideo(true);
    setVideoProgress(0);
    setTrailerError('');
    setFormError('');
    try {
      const res = await movieService.uploadVideo(file, (pct) => setVideoProgress(pct));
      setForm((prev) => ({
        ...prev,
        trailerUrl: res.data.trailerUrl,
        isFeatured: true
      }));
      setVideoProgress(100);
    } catch (err) {
      setTrailerError(err.response?.data?.message || 'Video upload failed.');
    } finally {
      setUploadingVideo(false);
      e.target.value = '';
    }
  };

  const toggleCategory = (catId) => {
    setForm((prev) => ({
      ...prev,
      categories: prev.categories.includes(catId)
        ? prev.categories.filter((id) => id !== catId)
        : [...prev.categories, catId]
    }));
  };

  const toggleFormat = (fmt) => {
    setForm((prev) => ({
      ...prev,
      formats: prev.formats.includes(fmt)
        ? prev.formats.filter((f) => f !== fmt)
        : [...prev.formats, fmt]
    }));
  };

  const toggleTheatre = (theatreObj) => {
    setForm((prev) => {
      const exists = prev.theatres.some((t) => t.theatre === theatreObj._id);
      if (exists) {
        return { ...prev, theatres: prev.theatres.filter((t) => t.theatre !== theatreObj._id) };
      }
      return {
        ...prev,
        theatres: [
          ...prev.theatres,
          {
            theatre: theatreObj._id,
            showtimes: (theatreObj.showtimes || ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM']).join(', ')
          }
        ]
      };
    });
  };

  const updateTheatreShowtimes = (theatreId, value) => {
    setForm((prev) => ({
      ...prev,
      theatres: prev.theatres.map((t) =>
        t.theatre === theatreId ? { ...t, showtimes: value } : t
      )
    }));
  };

  const handleActorsTextChange = (val) => {
    const names = val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setForm((prev) => {
      const existingMap = new Map(
        (prev.cast || [])
          .filter((c) => c.name && c.name.trim())
          .map((c) => [c.name.trim().toLowerCase(), c])
      );
      const syncedCast = names.map((name) => {
        const match = existingMap.get(name.toLowerCase());
        return match ? { ...match, name } : { name, character: '', role: 'Actor' };
      });
      return {
        ...prev,
        actorsText: val,
        cast: syncedCast.length > 0 ? syncedCast : [{ name: '', character: '', role: 'Lead Actor' }]
      };
    });
  };

  const updateCastRow = (index, field, value) => {
    setForm((prev) => {
      const updated = [...prev.cast];
      updated[index] = { ...updated[index], [field]: value };
      return {
        ...prev,
        cast: updated,
        actorsText: updated.map((c) => c.name).filter((n) => n && n.trim()).join(', ')
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setTrailerError('');

    if (form.categories.length === 0) {
      setFormError('Please select at least one category.');
      return;
    }
    if (form.formats.length === 0) {
      setFormError('Please select at least one screening format.');
      return;
    }
    if (form.theatres.length === 0) {
      setFormError('Please assign at least one theatre for this movie.');
      return;
    }

    const parsedTheatres = form.theatres.map((entry) => ({
      theatre: entry.theatre,
      showtimes: String(entry.showtimes || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }));
    if (parsedTheatres.some((t) => t.showtimes.length === 0)) {
      setFormError('Each selected theatre must have at least one showtime.');
      return;
    }

    const payload = {
      ...form,
      theatres: parsedTheatres,
      trailerUrl: form.trailerUrl ? form.trailerUrl.trim() : '',
      duration: Number(form.duration),
      rating: Number(form.rating),
      popularityScore: Number(form.popularityScore),
      cast: form.cast.filter((c) => c.name.trim())
    };
    delete payload.actorsText;

    setSaving(true);
    try {
      if (editingId) {
        await movieService.updateMovie(editingId, payload);
      } else {
        await movieService.createMovie(payload);
      }
      setModalOpen(false);
      await loadMovies();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save movie.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!movieToDelete) return;
    try {
      await movieService.deleteMovie(movieToDelete._id);
      setMovieToDelete(null);
      await loadMovies();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete movie.');
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Manage Movies
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Create, edit, upload posters, configure formats, and manage cast info.
            </p>
          </div>
          <Button onClick={openCreateModal} className="flex items-center space-x-2 self-start">
            <Plus size={16} />
            <span>Add Movie</span>
          </Button>
        </div>

        <SearchBar
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onSearch={() => {
            setPage(1);
            loadMovies();
          }}
          placeholder="Search movies by title, director, keyword..."
          className="max-w-md"
        />

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadMovies}>Retry</Button>
          </div>
        ) : moviesData.items.length === 0 ? (
          <EmptyState
            icon={Film}
            title="No movies found"
            description="Create a new movie entry or adjust your search query."
            actionText="Add Movie"
            onAction={openCreateModal}
          />
        ) : (
          <>
            <Table
              headers={['Movie', 'Genres', 'Type & Formats', 'Rating', 'Flags', 'Actions']}
              data={moviesData.items}
              renderRow={(movie) => (
                <tr key={movie._id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-3">
                      <div className="w-10 h-14 overflow-hidden rounded-md bg-slate-950 border border-slate-700 shrink-0">
                        <PosterImage
                          src={movie.posterUrl}
                          title={movie.title}
                          language={movie.language}
                          compact
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-100">{movie.title}</p>
                        <p className="text-xs text-slate-400">
                          {new Date(movie.releaseDate).getFullYear()} • {movie.duration}m • {(movie.theatres || []).length} theatre(s)
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1 max-w-[180px]">
                      {(movie.categories || []).map((c) => (
                        <Badge key={c._id} variant="secondary" className="text-[10px]">
                          {c.name}
                        </Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 space-y-1">
                    <span className="text-xs font-semibold text-indigo-300 block">
                      {movie.movieType || 'Feature Film'}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {(movie.formats || []).map((fmt) => (
                        <Badge key={fmt} variant="info" className="text-[10px]">{fmt}</Badge>
                      ))}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {Number(movie.ratingsCount) > 0 && Number(movie.rating) > 0 ? (
                      <div className="space-y-0.5">
                        <span className="font-bold text-amber-400 inline-flex items-center gap-1">
                          ★ {Number(movie.rating).toFixed(1)} / 5
                        </span>
                        <span className="block text-xs text-slate-400">
                          ({movie.ratingsCount} {movie.ratingsCount === 1 ? 'review' : 'reviews'})
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-xs">No reviews</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1 items-start">
                      <Badge variant={movie.status === 'coming_soon' ? 'warning' : 'success'}>
                        {movie.status === 'coming_soon' ? 'Coming Soon' : 'Now Showing'}
                      </Badge>
                      {movie.isFeatured && <Badge variant="primary">Featured</Badge>}
                      {movie.isTrending && <Badge variant="danger">Trending</Badge>}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center space-x-2">
                      <Button variant="secondary" size="sm" onClick={() => openEditModal(movie)}>
                        <Edit3 size={14} />
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setMovieToDelete(movie)}>
                        <Trash2 size={14} />
                      </Button>
                    </div>
                  </td>
                </tr>
              )}
            />

            <Pagination
              currentPage={moviesData.page}
              totalPages={moviesData.pages}
              onPageChange={(p) => setPage(p)}
            />
          </>
        )}
      </div>

      {/* Create / Edit Movie Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Movie' : 'Add New Movie'}
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Movie Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
            />
            <Input
              label="Director"
              value={form.director}
              onChange={(e) => setForm({ ...form, director: e.target.value })}
              placeholder="e.g. Nadia Thorne"
            />
          </div>

          <Textarea
            label="Synopsis / Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            rows={3}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Release Date"
              type="date"
              value={form.releaseDate}
              onChange={(e) => setForm({ ...form, releaseDate: e.target.value })}
              required
            />
            <Input
              label="Duration (min)"
              type="number"
              min="1"
              value={form.duration}
              onChange={(e) => setForm({ ...form, duration: e.target.value })}
              required
            />
            <Select
              label="Movie Type"
              value={form.movieType}
              onChange={(e) => setForm({ ...form, movieType: e.target.value })}
              options={MOVIE_TYPES.map((t) => ({ value: t, label: t }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Language"
              value={form.language}
              onChange={(e) => setForm({ ...form, language: e.target.value })}
            />
            <Select
              label="Release Status"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              options={[
                { value: 'now_showing', label: 'Now Showing' },
                { value: 'coming_soon', label: 'Coming Soon (Advance)' }
              ]}
            />
            <Input
              label="Popularity Score"
              type="number"
              min="0"
              value={form.popularityScore}
              onChange={(e) => setForm({ ...form, popularityScore: e.target.value })}
            />
          </div>

          {/* Theatres & Per-Theatre Showtimes (Required Multi-Select) */}
          <div className="space-y-2.5 border border-slate-800 bg-slate-900/50 rounded-xl p-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
              Theatres &amp; Showtimes * (Ticket prices come from each theatre&apos;s sections; IMAX +₹100)
            </label>
            {theatres.length === 0 ? (
              <p className="text-xs text-amber-400">
                No active theatres found. Create a theatre first in Manage Theatres.
              </p>
            ) : (
              <div className="space-y-2.5">
                {theatres.map((th) => {
                  const selectedEntry = form.theatres.find((t) => t.theatre === th._id);
                  const isChecked = Boolean(selectedEntry);
                  return (
                    <div
                      key={th._id}
                      className={`rounded-xl p-3 border transition-all ${
                        isChecked
                          ? 'bg-indigo-600/10 border-indigo-500/40'
                          : 'bg-slate-950/50 border-slate-800'
                      }`}
                    >
                      <label className="flex flex-wrap items-center justify-between gap-2 cursor-pointer">
                        <div className="flex items-center space-x-2.5">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleTheatre(th)}
                            className="rounded border-slate-600 bg-slate-800 text-indigo-600"
                          />
                          <div>
                            <span className="text-sm font-bold text-slate-100">
                              {th.name}, {th.city}
                            </span>
                            <span className="text-xs text-slate-400 ml-2">
                              ({th.screenName} • {th.totalCapacity} seats)
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                          {(th.sections || []).map((sec) => (
                            <span
                              key={sec.name}
                              className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700"
                            >
                              {sec.name}: {formatINR(sec.price)}
                            </span>
                          ))}
                        </div>
                      </label>

                      {isChecked && (
                        <div className="mt-2.5 pl-6">
                          <Input
                            label="Showtimes for this theatre (comma-separated)"
                            value={selectedEntry.showtimes}
                            onChange={(e) => updateTheatreShowtimes(th._id, e.target.value)}
                            placeholder="10:30 AM, 02:15 PM, 06:00 PM, 09:30 PM"
                            required
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Poster URL + File Upload */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <Input
                label="Poster URL (or upload image)"
                value={form.posterUrl}
                onChange={(e) => setForm({ ...form, posterUrl: e.target.value })}
                placeholder="/posters/ramayana.jpg"
                required
              />
            </div>
            <div className="md:col-span-4">
              <Input
                label="Banner URL (optional)"
                value={form.bannerUrl}
                onChange={(e) => setForm({ ...form, bannerUrl: e.target.value })}
                placeholder="/posters/ramayana.jpg"
              />
            </div>
            <div className="md:col-span-3">
              <label className="w-full inline-flex items-center justify-center space-x-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 cursor-pointer transition-colors">
                <Upload size={14} />
                <span>{uploadingPoster ? 'Uploading...' : 'Upload Poster'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePosterUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Actors + Keywords */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Actors (comma-separated)"
              value={form.actorsText}
              onChange={(e) => handleActorsTextChange(e.target.value)}
              placeholder="Ranbir Kapoor, Sai Pallavi, Yash"
            />
            <Input
              label="Keywords (comma-separated)"
              value={form.keywords}
              onChange={(e) => setForm({ ...form, keywords: e.target.value })}
              placeholder="space, heist, imax, survival"
            />
          </div>

          {/* Video File Upload */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-8 text-xs text-slate-400">
                Upload a local MP4 or WebM trailer video (max 100 MB) to play as the Home hero background.
              </div>
              <div className="md:col-span-4">
                <label className="w-full inline-flex items-center justify-center space-x-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-slate-200 cursor-pointer transition-colors">
                  <Upload size={14} />
                  <span>{uploadingVideo ? `Uploading ${videoProgress}%` : 'Upload Video'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    onChange={handleVideoUpload}
                    disabled={uploadingVideo}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {uploadingVideo && (
              <div className="w-full bg-slate-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-indigo-500 h-full transition-all duration-200"
                  style={{ width: `${videoProgress}%` }}
                />
              </div>
            )}

            {trailerError && (
              <span className="text-xs text-red-500 block">{trailerError}</span>
            )}

            {form.trailerUrl && (
              <div className="flex items-center justify-between gap-2 bg-slate-900/70 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-300">
                <span className="truncate">
                  <strong className="text-indigo-300">Trailer video:</strong> {form.trailerUrl}
                </span>
                <button
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, trailerUrl: '' }))}
                  className="text-slate-400 hover:text-red-400 shrink-0"
                  title="Remove trailer video"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Categories */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Categories / Genres *
            </label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => {
                const active = form.categories.includes(cat._id);
                return (
                  <button
                    key={cat._id}
                    type="button"
                    onClick={() => toggleCategory(cat._id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      active
                        ? 'bg-indigo-600 border-indigo-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Formats */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Screening Formats *
            </label>
            <div className="flex flex-wrap gap-2">
              {ALL_FORMATS.map((fmt) => {
                const active = form.formats.includes(fmt);
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => toggleFormat(fmt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      active
                        ? 'bg-sky-600/30 border-sky-400 text-sky-200'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    {fmt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Featured / Trending Flags */}
          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex items-center space-x-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                className="rounded border-slate-600 bg-slate-800 text-indigo-600"
              />
              <span>Show in Home Banner</span>
            </label>
            <label className="flex items-center space-x-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isTrending}
                onChange={(e) => setForm({ ...form, isTrending: e.target.checked })}
                className="rounded border-slate-600 bg-slate-800 text-indigo-600"
              />
              <span>Trending Now</span>
            </label>
          </div>

          {/* Cast Editor */}
          <div className="space-y-2.5 border-t border-slate-800 pt-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Cast Information
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    cast: [...prev.cast, { name: '', character: '', role: 'Actor' }]
                  }))
                }
              >
                + Add Cast Member
              </Button>
            </div>
            {form.cast.map((member, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Actor Name"
                  value={member.name}
                  onChange={(e) => updateCastRow(idx, 'name', e.target.value)}
                  className="sm:col-span-4 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Character"
                  value={member.character}
                  onChange={(e) => updateCastRow(idx, 'character', e.target.value)}
                  className="sm:col-span-4 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Role"
                  value={member.role}
                  onChange={(e) => updateCastRow(idx, 'role', e.target.value)}
                  className="sm:col-span-3 bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-100"
                />
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => {
                      const remaining = prev.cast.filter((_, i) => i !== idx);
                      return {
                        ...prev,
                        cast: remaining,
                        actorsText: remaining.map((c) => c.name).filter((n) => n && n.trim()).join(', ')
                      };
                    })
                  }
                  className="sm:col-span-1 p-1.5 text-slate-400 hover:text-red-400 justify-self-center"
                >
                  <X size={16} />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end space-x-3 pt-4 border-t border-slate-800">
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Movie' : 'Create Movie'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(movieToDelete)}
        title="Delete Movie?"
        message={`Delete "${movieToDelete?.title}"? This also removes related watchlist entries, reviews, and bookings.`}
        confirmText="Delete Movie"
        onConfirm={handleConfirmDelete}
        onCancel={() => setMovieToDelete(null)}
      />
    </DashboardLayout>
  );
};

export default AdminMovies;
