import React, { useState, useEffect } from 'react';
import {
  MonitorPlay,
  Calendar,
  MapPin,
  Users,
  IndianRupee,
  X,
  Film,
  Clock,
  Ticket,
  Plus,
  Edit3,
  RefreshCw,
  Ban,
  Trash2,
  Building2,
  AlertTriangle
} from 'lucide-react';
import { theatreService } from '../services/theatreService';
import { movieService } from '../services/movieService';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import Select from '../components/Select';
import Input from '../components/Input';
import Textarea from '../components/Textarea';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import PosterImage from '../components/PosterImage';
import TheatreSeatMap from '../components/TheatreSeatMap';
import SeatBookingModal from '../components/SeatBookingModal';
import { formatINR } from '../utils/formatCurrency';

const formatDisplayDate = (isoDate) => {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const getSectionColorDot = (secName = '', secType = '') => {
  const lower = secName.toLowerCase();
  if (secType === 'couple' || lower.includes('couple')) {
    return {
      dot: 'bg-pink-500 dark:bg-pink-400',
      text: 'text-[#BE185D] dark:text-pink-300',
      badge: 'border-[#F5B8D8] bg-[#FCE7F3] dark:border-pink-500/35 dark:bg-pink-500/10'
    };
  }
  if (lower.includes('gold') || lower.includes('vip') || lower.includes('premium')) {
    return {
      dot: 'bg-amber-500 dark:bg-yellow-400',
      text: 'text-[#B45309] dark:text-yellow-300',
      badge: 'border-[#F3D19E] bg-[#FEF3C7] dark:border-yellow-500/35 dark:bg-yellow-500/10'
    };
  }
  return {
    dot: 'bg-slate-500 dark:bg-slate-400',
    text: 'text-[#15132B] dark:text-slate-200',
    badge: 'border-[#D1D5DB] bg-[#E5E7EB]/80 dark:border-slate-500/35 dark:bg-slate-800/70'
  };
};

const getTodayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const SHOW_STATUS_BADGE = {
  scheduled: { label: 'Scheduled', variant: 'success' },
  rescheduled: { label: 'Rescheduled', variant: 'warning' },
  replaced: { label: 'Replaced', variant: 'info' },
  ended: { label: 'Ended', variant: 'secondary' },
  cancelled: { label: 'Cancelled', variant: 'danger' }
};

const AdminTheatreDashboard = () => {
  const { refreshWalletBalance } = useAuth();
  const [theatres, setTheatres] = useState([]);
  const [moviesList, setMoviesList] = useState([]);
  const [selectedTheatreId, setSelectedTheatreId] = useState('');
  const [selectedScreenName, setSelectedScreenName] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayLocal());

  const [dashboard, setDashboard] = useState({
    shows: [],
    conflicts: [],
    screensByTheatre: {},
    summary: { totalShows: 0, totalSeatsSold: 0, totalRevenue: 0 }
  });
  const [showToRemove, setShowToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const [activeShowModal, setActiveShowModal] = useState(null);
  const [bookingContext, setBookingContext] = useState(null);

  // Add Show Modal State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({
    movieId: '',
    theatreId: '',
    screenName: '',
    startDate: getTodayLocal(),
    endDate: getTodayLocal(),
    showtimes: '10:30 AM, 02:15 PM'
  });
  const [addError, setAddError] = useState('');
  const [addingShow, setAddingShow] = useState(false);

  // Edit Time Modal State
  const [editTimeTarget, setEditTimeTarget] = useState(null);
  const [editTimeForm, setEditTimeForm] = useState({ newDate: '', newShowtime: '', reason: '' });
  const [editTimeError, setEditTimeError] = useState('');
  const [savingTime, setSavingTime] = useState(false);

  // Replace Movie Modal State
  const [replaceTarget, setReplaceTarget] = useState(null);
  const [replaceForm, setReplaceForm] = useState({ newMovieId: '', reason: '' });
  const [replaceError, setReplaceError] = useState('');
  const [replacing, setReplacing] = useState(false);

  // Cancel Show Modal State (replaces Remove Show; requires reason)
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && activeShowModal) {
        setActiveShowModal(null);
      }
    };
    if (activeShowModal) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeShowModal]);

  useEffect(() => {
    theatreService
      .getTheatres()
      .then((res) => setTheatres(res.data || []))
      .catch(() => {});
    movieService
      .getMovies({ limit: 50, sort: 'latest' })
      .then((res) => setMoviesList(res.data?.items || []))
      .catch(() => {});
  }, []);

  const loadDashboard = async (overrideDate) => {
    setLoading(true);
    setError('');
    setActionError('');
    try {
      const targetDate = overrideDate || selectedDate;
      const params = { date: targetDate };
      if (selectedTheatreId) params.theatreId = selectedTheatreId;
      if (selectedTheatreId && selectedScreenName) params.screenName = selectedScreenName;
      const res = await theatreService.getDashboard(params);
      setDashboard(
        res.data || {
          shows: [],
          conflicts: [],
          screensByTheatre: {},
          summary: { totalShows: 0, totalSeatsSold: 0, totalRevenue: 0 }
        }
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load theatre dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmRemoveShow = async () => {
    if (!showToRemove) return;
    setRemoving(true);
    setActionError('');
    try {
      const res = await theatreService.hideShow({
        showId: showToRemove.showId,
        movieId: showToRemove.movie._id,
        theatreId: showToRemove.theatre._id,
        screenName: showToRemove.screenName || showToRemove.theatre.screenName,
        date: showToRemove.date,
        showtime: showToRemove.showtime
      });
      setShowToRemove(null);
      setActionSuccess(res.message || 'Show removed from dashboard.');
      await loadDashboard();
    } catch (err) {
      setShowToRemove(null);
      setActionError(err.response?.data?.message || 'Could not remove show.');
    } finally {
      setRemoving(false);
    }
  };

  const openAddShowModal = () => {
    const defaultTheatre = theatres.find((t) => t._id === selectedTheatreId) || theatres[0];
    const defaultMovie = moviesList[0];
    setAddForm({
      movieId: defaultMovie?._id || '',
      theatreId: defaultTheatre?._id || '',
      screenName: defaultTheatre?.screenName || '',
      startDate: selectedDate,
      endDate: selectedDate,
      showtimes: (defaultTheatre?.showtimes || ['10:30 AM', '02:15 PM']).slice(0, 2).join(', ')
    });
    setAddError('');
    setAddModalOpen(true);
  };

  const handleAddShowSubmit = async (e) => {
    e.preventDefault();
    setAddError('');
    setAddingShow(true);
    try {
      const res = await theatreService.addShows(addForm);
      setAddModalOpen(false);
      setActionSuccess(res.message || 'Shows added successfully.');
      if (selectedDate < addForm.startDate || selectedDate > (addForm.endDate || addForm.startDate)) {
        setSelectedDate(addForm.startDate);
      } else {
        await loadDashboard();
      }
    } catch (err) {
      setAddError(err.response?.data?.message || 'Failed to schedule shows.');
    } finally {
      setAddingShow(false);
    }
  };

  const openEditTimeModal = (show) => {
    setEditTimeTarget(show);
    setEditTimeForm({
      newDate: show.date,
      newShowtime: show.showtime,
      reason: ''
    });
    setEditTimeError('');
  };

  const handleEditTimeSubmit = async (e) => {
    e.preventDefault();
    if (!editTimeTarget) return;
    setEditTimeError('');
    setSavingTime(true);
    try {
      const res = await theatreService.editShowTime({
        showId: editTimeTarget.showId,
        movieId: editTimeTarget.movie._id,
        theatreId: editTimeTarget.theatre._id,
        screenName: editTimeTarget.screenName || editTimeTarget.theatre.screenName,
        date: editTimeTarget.date,
        showtime: editTimeTarget.showtime,
        newDate: editTimeForm.newDate,
        newShowtime: editTimeForm.newShowtime,
        reason: editTimeForm.reason
      });
      setEditTimeTarget(null);
      setActionSuccess(res.message || 'Show time updated.');
      if (editTimeForm.newDate !== selectedDate) {
        setSelectedDate(editTimeForm.newDate);
      } else {
        await loadDashboard();
      }
    } catch (err) {
      setEditTimeError(err.response?.data?.message || 'Could not reschedule show.');
    } finally {
      setSavingTime(false);
    }
  };

  const openReplaceMovieModal = (show) => {
    const candidate = moviesList.find((m) => m._id !== show.movie._id);
    setReplaceTarget(show);
    setReplaceForm({
      newMovieId: candidate?._id || '',
      reason: ''
    });
    setReplaceError('');
  };

  const handleReplaceMovieSubmit = async (e) => {
    e.preventDefault();
    if (!replaceTarget) return;
    setReplaceError('');
    setReplacing(true);
    try {
      const res = await theatreService.replaceShowMovie({
        showId: replaceTarget.showId,
        movieId: replaceTarget.movie._id,
        theatreId: replaceTarget.theatre._id,
        screenName: replaceTarget.screenName || replaceTarget.theatre.screenName,
        date: replaceTarget.date,
        showtime: replaceTarget.showtime,
        newMovieId: replaceForm.newMovieId,
        reason: replaceForm.reason
      });
      setReplaceTarget(null);
      setActionSuccess(res.message || 'Movie replaced successfully.');
      await loadDashboard();
    } catch (err) {
      setReplaceError(err.response?.data?.message || 'Could not replace movie.');
    } finally {
      setReplacing(false);
    }
  };

  const openCancelShowModal = (show) => {
    setCancelTarget(show);
    setCancelReason('');
    setCancelError('');
  };

  const handleCancelShowSubmit = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      setCancelError('Please enter a reason for cancelling this show.');
      return;
    }
    setCancelError('');
    setCancelling(true);
    try {
      const res = await theatreService.cancelShow({
        showId: cancelTarget.showId,
        movieId: cancelTarget.movie._id,
        theatreId: cancelTarget.theatre._id,
        screenName: cancelTarget.screenName || cancelTarget.theatre.screenName,
        date: cancelTarget.date,
        showtime: cancelTarget.showtime,
        reason: cancelReason.trim()
      });
      setCancelTarget(null);
      setActionSuccess(res.message || 'Show cancelled successfully.');
      refreshWalletBalance();
      await loadDashboard();
    } catch (err) {
      setCancelError(err.response?.data?.message || 'Could not cancel show.');
    } finally {
      setCancelling(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [selectedTheatreId, selectedScreenName, selectedDate]);

  const { shows = [], conflicts = [], screensByTheatre = {}, summary = {} } = dashboard;
  const selectedTheatreObj = theatres.find((t) => t._id === selectedTheatreId) || null;
  const screensForSelectedTheatre = selectedTheatreId
    ? screensByTheatre[selectedTheatreId] ||
      (selectedTheatreObj?.screens?.length > 0
        ? selectedTheatreObj.screens
        : selectedTheatreObj?.screenName
        ? [selectedTheatreObj.screenName]
        : [])
    : [];

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              Theatre Operations Dashboard
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Monitor live show occupancy, section-wise counts, revenue, and inspect seat maps.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="sm" onClick={openAddShowModal} className="gap-1.5">
              <Plus size={15} />
              <span>Add Show</span>
            </Button>
            <Button size="sm" variant="outline" onClick={() => loadDashboard()}>
              Refresh Live Data
            </Button>
          </div>
        </div>

        {/* Top Date Picker -> Theatre Cards -> Screen Cards */}
        <div className="space-y-4">
          <div className="glass rounded-2xl p-4 border border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex-1 max-w-xs">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Show Date
              </label>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full bg-[#FFFBF7] dark:bg-slate-800 border border-[#EFE3D6] dark:border-slate-700 text-[#15132B] dark:text-slate-100 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#5B2FD1] dark:focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelectedDate(getTodayLocal())}
              >
                Today
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedTheatreId('');
                  setSelectedScreenName('');
                  setSelectedDate(getTodayLocal());
                }}
              >
                Reset All
              </Button>
            </div>
          </div>

          {/* Theatre Cards */}
          <div>
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Select Theatre
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedTheatreId('');
                  setSelectedScreenName('');
                }}
                className={`glass rounded-xl p-4 border text-left transition-all ${
                  !selectedTheatreId
                    ? 'border-indigo-500 bg-indigo-600/10 ring-1 ring-indigo-500/40'
                    : 'border-slate-800 hover:border-indigo-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-100">All Theatres</span>
                  <Building2 size={16} className="text-indigo-400 shrink-0" />
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Combined view across {theatres.length} theatre(s)
                </p>
              </button>

              {theatres.map((th) => {
                const isSelected = selectedTheatreId === th._id;
                const scList = screensByTheatre[th._id] || th.screens || [th.screenName];
                return (
                  <button
                    key={th._id}
                    type="button"
                    onClick={() => {
                      setSelectedTheatreId(th._id);
                      setSelectedScreenName('');
                    }}
                    className={`glass rounded-xl p-4 border text-left transition-all ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-600/10 ring-1 ring-indigo-500/40'
                        : 'border-slate-800 hover:border-indigo-500/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-100 truncate">
                        {th.name}, {th.city}
                      </span>
                      <Badge variant="primary" className="text-[10px] shrink-0">
                        {scList.length} {scList.length === 1 ? 'Screen' : 'Screens'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 truncate">
                      {th.location} • {th.totalCapacity} seats/screen
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Screen Cards (revealed when a theatre card is clicked) */}
          {selectedTheatreId && screensForSelectedTheatre.length > 0 && (
            <div className="glass rounded-2xl p-4 border border-slate-800 space-y-2.5 animate-fade-in-up">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Screens in {selectedTheatreObj?.name}, {selectedTheatreObj?.city}
                </span>
                <span className="text-[11px] text-slate-400">
                  Click a screen to inspect its schedule
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedScreenName('')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                    !selectedScreenName
                      ? 'btn-primary bg-indigo-600 border-indigo-400 text-white shadow-md'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:border-indigo-500/40'
                  }`}
                >
                  All Screens
                </button>
                {screensForSelectedTheatre.map((scr) => {
                  const active = selectedScreenName === scr;
                  return (
                    <button
                      key={scr}
                      type="button"
                      onClick={() => setSelectedScreenName(scr)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                        active
                          ? 'btn-primary bg-indigo-600 border-indigo-400 text-white shadow-md'
                          : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:border-indigo-500/40'
                      }`}
                    >
                      {scr}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="glass stat-card-lavender rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Scheduled Shows</p>
              <p className="text-2xl font-extrabold text-slate-100 mt-1">{summary.totalShows || 0}</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-500/15 text-indigo-400">
              <MonitorPlay size={22} />
            </div>
          </div>

          <div className="glass stat-card-mint rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Seats Sold</p>
              <p className="text-2xl font-extrabold text-sky-300 mt-1">{summary.totalSeatsSold || 0}</p>
            </div>
            <div className="p-3 rounded-xl bg-sky-500/15 text-sky-400">
              <Users size={22} />
            </div>
          </div>

          <div className="glass stat-card-peach rounded-2xl p-5 border border-slate-800 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Day Revenue</p>
              <p className="text-2xl font-extrabold text-emerald-400 mt-1">
                {formatINR(summary.totalRevenue || 0)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/15 text-emerald-400">
              <IndianRupee size={22} />
            </div>
          </div>
        </div>

        {/* Feedback Alerts */}
        {actionSuccess && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm px-4 py-3 rounded-xl flex items-center justify-between gap-3">
            <span>{actionSuccess}</span>
            <button
              type="button"
              onClick={() => setActionSuccess('')}
              className="text-xs font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {actionError && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm px-4 py-3 rounded-xl flex items-center justify-between gap-3">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError('')}
              className="text-xs font-semibold text-red-300 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Overlapping Booked Shows Conflicts Notice */}
        {conflicts.length > 0 && (
          <div className="glass rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
              <AlertTriangle size={18} className="shrink-0" />
              <span>
                Overlapping Screen Conflicts Detected ({conflicts.length}) — Booked Shows Preserved
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Existing shows with customer bookings were never moved or deleted. Review the conflicts below and reschedule or cancel a slot if needed:
            </p>
            <ul className="space-y-1.5 text-xs">
              {conflicts.map((c) => (
                <li
                  key={c.key}
                  className="rounded-lg bg-slate-950/50 border border-amber-500/25 px-3 py-2 text-slate-200 flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    <strong className="text-amber-300">{c.theatreName}</strong> • {c.screenName} ({c.date}):{' '}
                    <strong>{c.showA.title}</strong> ({c.showA.showtime}, {c.showA.seatsSold} booked) overlaps{' '}
                    <strong>{c.showB.title}</strong> ({c.showB.showtime}, {c.showB.seatsSold} booked)
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Shows List */}
        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadDashboard}>Retry</Button>
          </div>
        ) : shows.length === 0 ? (
          <EmptyState
            icon={Calendar}
            title="No shows scheduled"
            description="Assign movies to theatres in Manage Movies to inspect showtimes and occupancy."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {shows.map((show, idx) => (
              <div
                key={show.key}
                role="button"
                tabIndex={0}
                onClick={() => setActiveShowModal(show)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveShowModal(show);
                  }
                }}
                className={`text-left glass show-card-accent-${idx % 4} rounded-2xl p-4 sm:p-5 border border-slate-800 hover:border-indigo-500/50 transition-all group cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500`}
              >
                <div className="grid grid-cols-[72px_1fr] sm:grid-cols-[90px_1fr] gap-x-3.5 sm:gap-x-4 gap-y-3 items-start">
                  {/* Left Movie Poster Thumbnail (~90px, 2:3 ratio) */}
                  <div className="w-[72px] sm:w-[90px] aspect-[2/3] sm:row-span-2 rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950 shrink-0 shadow-md preserve-dark">
                    <PosterImage
                      key={`${show.movie._id}-${show.movie.posterUrl || 'no-poster'}`}
                      src={show.movie.posterUrl}
                      title={show.movie.title}
                      language={show.movie.language}
                      compact
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Header: Movie Title, Badges, Theatre & Revenue */}
                  <div className="min-w-0 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <h3 className="text-base sm:text-lg font-extrabold text-slate-100 group-hover:text-indigo-300 transition-colors leading-snug">
                          {show.movie.title}
                        </h3>
                        <Badge variant="primary">{show.showtime}</Badge>
                        {(() => {
                          const statusKey = show.displayStatus || show.status;
                          const meta = SHOW_STATUS_BADGE[statusKey] || SHOW_STATUS_BADGE.scheduled;
                          return <Badge variant={meta.variant}>{meta.label}</Badge>;
                        })()}
                      </div>
                      <p className="text-xs text-slate-400 flex items-center space-x-1 mt-1">
                        <MapPin size={12} className="text-indigo-400 shrink-0" />
                        <span className="truncate">
                          {show.theatre.name}, {show.theatre.city} • {show.screenName || show.theatre.screenName}
                        </span>
                      </p>
                      {show.reason && (
                        <p className="text-[11px] text-amber-400 mt-1 line-clamp-1">
                          Note: {show.reason}
                        </p>
                      )}
                    </div>

                    <div className="sm:text-right shrink-0 flex sm:block items-baseline gap-2">
                      <span className="text-xs text-slate-400 block">Revenue</span>
                      <span className="text-base sm:text-lg font-extrabold text-emerald-400">
                        {formatINR(show.revenue)}
                      </span>
                    </div>
                  </div>

                  {/* Lower Section: Occupancy, Counts & Action Buttons */}
                  <div className="col-span-2 sm:col-span-1 sm:col-start-2 min-w-0 space-y-3">
                    {/* Occupancy Bar */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-300 font-semibold">
                          Sold: <strong className="text-white">{show.seatsSold}</strong> / {show.capacity} seats
                        </span>
                        <span className="text-slate-400">
                          Remaining: <strong className="text-indigo-300">{show.seatsRemaining}</strong> ({show.occupancyPercent}%)
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                          style={{ width: `${show.occupancyPercent}%` }}
                        />
                      </div>
                    </div>

                    {/* Section-wise counts */}
                    <div className="flex flex-wrap gap-2">
                      {(show.sectionCounts || []).map((sc) => (
                        <span
                          key={sc.name}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-800 text-slate-300"
                        >
                          <strong className="text-slate-100">{sc.name}:</strong> {sc.sold}/{sc.capacity} sold
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <p className="text-[11px] font-semibold text-indigo-400">
                        Click to view live seat map →
                      </p>
                      {show.displayStatus === 'ended' || show.status === 'cancelled' ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActionError('');
                            setShowToRemove(show);
                          }}
                          className="btn-remove-soft inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 transition-colors"
                        >
                          <Trash2 size={12} />
                          <span>Remove</span>
                        </button>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActionError('');
                              openEditTimeModal(show);
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/80 hover:bg-indigo-600/20 text-slate-200 hover:text-indigo-300 border border-slate-700 transition-colors"
                          >
                            <Edit3 size={12} />
                            <span>Edit Time</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActionError('');
                              openReplaceMovieModal(show);
                            }}
                            className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800/80 hover:bg-sky-600/20 text-slate-200 hover:text-sky-300 border border-slate-700 transition-colors"
                          >
                            <RefreshCw size={12} />
                            <span>Replace Movie</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActionError('');
                              openCancelShowModal(show);
                            }}
                            className="btn-remove-soft inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/30 transition-colors"
                          >
                            <Ban size={12} />
                            <span>Cancel Show</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Redesigned Wide Seat Map Popup — Theatre Operations Dashboard Theme */}
      {activeShowModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-[96vw] xl:max-w-[1440px] max-h-[95vh] rounded-2xl overflow-hidden flex flex-col glass bg-slate-900/95 border border-slate-800 shadow-2xl animate-fade-in-up">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-slate-900/90 border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 shrink-0">
                  <Film size={20} />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-xl font-extrabold text-slate-100 truncate">
                      {activeShowModal.movie.title}
                    </h3>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                      {activeShowModal.theatre.screenName}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                    <span className="inline-flex items-center gap-1 text-indigo-400 font-semibold">
                      <Clock size={12} />
                      {activeShowModal.showtime}
                    </span>
                    <span className="text-slate-500">•</span>
                    <span>{formatDisplayDate(activeShowModal.date)}</span>
                    <span className="text-slate-500 hidden sm:inline">•</span>
                    <span className="hidden sm:inline text-slate-400">
                      {activeShowModal.theatre.name}, {activeShowModal.theatre.city}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveShowModal(null)}
                aria-label="Close seat map popup"
                className="p-2 rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition-colors shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Top Row: Small Poster, Movie Metadata, and Revenue/Show Card */}
              <div className="rounded-2xl glass bg-slate-900/60 border border-slate-800 p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className="w-14 sm:w-16 h-20 sm:h-24 rounded-xl overflow-hidden border border-slate-700 bg-slate-950 shrink-0 shadow-lg">
                    <PosterImage
                      src={activeShowModal.movie.posterUrl}
                      title={activeShowModal.movie.title}
                      language={activeShowModal.movie.language}
                      compact
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base sm:text-lg font-extrabold text-slate-100 leading-tight">
                        {activeShowModal.movie.title}
                      </h4>
                      {activeShowModal.movie.certificate && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-extrabold uppercase tracking-wider bg-slate-800 border border-slate-700 text-indigo-300">
                          {activeShowModal.movie.certificate}
                        </span>
                      )}
                      {activeShowModal.movie.duration && (
                        <span className="text-xs font-semibold text-slate-300">
                          {activeShowModal.movie.duration} min
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(activeShowModal.movie.categories || []).map((cat) => (
                        <Badge key={cat._id || cat.name || cat} variant="primary" className="text-[10px]">
                          {cat.name || cat}
                        </Badge>
                      ))}
                      {activeShowModal.movie.language && (
                        <Badge variant="secondary" className="text-[10px]">
                          {activeShowModal.movie.language}
                        </Badge>
                      )}
                    </div>

                    {activeShowModal.movie.description && (
                      <p className="text-xs text-slate-300 leading-relaxed line-clamp-2 max-w-3xl">
                        {activeShowModal.movie.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Top-Right Revenue & Date/Time Card */}
                <div className="shrink-0 rounded-xl bg-slate-950/70 border border-slate-800 px-4 py-3 flex sm:flex-row md:flex-col items-center md:items-end justify-between gap-2 min-w-[210px]">
                  <div className="md:text-right">
                    <span className="text-[10px] uppercase tracking-widest text-slate-400 font-bold block">
                      Total Revenue
                    </span>
                    <span className="text-xl sm:text-2xl font-extrabold text-emerald-400">
                      {formatINR(activeShowModal.revenue)}
                    </span>
                  </div>
                  <div className="text-right text-[11px] text-slate-300 border-t border-slate-800 md:pt-1.5 md:w-full">
                    <span className="font-semibold text-slate-100">{activeShowModal.date}</span>
                    <span className="text-slate-500 mx-1.5">•</span>
                    <span className="font-bold text-indigo-300">{activeShowModal.showtime}</span>
                  </div>
                </div>
              </div>

              {/* Main Area (Left Seat Map) + Right Sidebar (Moves below on mobile) */}
              <div className="flex flex-col lg:flex-row gap-4 items-stretch">
                {/* Left Main Area: Curved Screen, Top Legend, Interactive/Inspectable Seat Map */}
                <div className="flex-1 min-w-0 rounded-2xl bg-slate-950/75 border border-slate-800 p-3 sm:p-5 flex flex-col justify-center">
                  <TheatreSeatMap
                    theatre={activeShowModal.theatre}
                    selectedFormat=""
                    occupiedSeats={activeShowModal.bookedSeats.map((b) => b.seat)}
                    bookedInfoMap={Object.fromEntries(
                      activeShowModal.bookedSeats.map((b) => [b.seat, b])
                    )}
                    readOnly
                    compact
                    legendPosition="top"
                  />
                </div>

                {/* Right Sidebar */}
                <aside className="w-full lg:w-[300px] xl:w-[320px] shrink-0 rounded-2xl glass bg-slate-900/60 border border-slate-800 p-4 flex flex-col gap-4">
                  {/* Large Poster */}
                  <div className="w-40 sm:w-44 lg:w-full mx-auto aspect-[2/3] max-h-[260px] rounded-xl overflow-hidden border border-slate-700 bg-slate-950 shadow-xl">
                    <PosterImage
                      src={activeShowModal.movie.posterUrl}
                      title={activeShowModal.movie.title}
                      language={activeShowModal.movie.language}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Show Details */}
                  <div className="rounded-xl bg-slate-950/65 border border-slate-800 p-3 space-y-1.5 text-xs">
                    <h5 className="text-[11px] font-extrabold uppercase tracking-widest text-indigo-400">
                      Show Details
                    </h5>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span className="text-slate-400">Date</span>
                      <span className="font-semibold text-slate-100">{activeShowModal.date}</span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span className="text-slate-400">Time</span>
                      <span className="font-semibold text-indigo-300">{activeShowModal.showtime}</span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span className="text-slate-400">Screen</span>
                      <span className="font-semibold text-slate-100 text-right">
                        {activeShowModal.theatre.screenName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 text-slate-300">
                      <span className="text-slate-400">Theatre</span>
                      <span className="font-medium text-slate-200 text-right">
                        {activeShowModal.theatre.name}, {activeShowModal.theatre.city}
                      </span>
                    </div>
                  </div>

                  {/* Seat Summary (per section) */}
                  <div className="rounded-xl bg-slate-950/65 border border-slate-800 p-3 space-y-2 text-xs">
                    <h5 className="text-[11px] font-extrabold uppercase tracking-widest text-indigo-400">
                      Seat Summary
                    </h5>
                    <div className="space-y-1.5">
                      {(activeShowModal.sectionCounts || []).map((sc) => {
                        const style = getSectionColorDot(sc.name, sc.type);
                        return (
                          <div
                            key={sc.name}
                            className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border ${style.badge}`}
                          >
                            <span className={`inline-flex items-center gap-2 font-bold ${style.text}`}>
                              <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                              {sc.name}
                            </span>
                            <span className="text-slate-200 font-semibold">
                              {sc.sold} / {sc.capacity}
                              <span className="text-[10px] text-slate-400 ml-1">
                                ({sc.remaining} left)
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Current Status (Sold & Remaining) */}
                  <div className="rounded-xl bg-slate-950/65 border border-slate-800 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <h5 className="text-[11px] font-extrabold uppercase tracking-widest text-indigo-400">
                        Current Status
                      </h5>
                      <span className="text-[11px] font-bold text-slate-300">
                        {activeShowModal.occupancyPercent}% Full
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-[#FDE4E4] dark:bg-red-950/40 border border-[#F5BDBD] dark:border-red-500/35 px-2.5 py-2 text-center">
                        <span className="text-[10px] uppercase tracking-wider text-[#C62828] dark:text-red-300 block">
                          Sold
                        </span>
                        <span className="text-lg font-extrabold text-[#C62828] dark:text-white">
                          {activeShowModal.seatsSold}
                        </span>
                      </div>
                      <div className="rounded-lg bg-[#E2F5E3] dark:bg-emerald-950/35 border border-[#BBE5BF] dark:border-emerald-500/35 px-2.5 py-2 text-center">
                        <span className="text-[10px] uppercase tracking-wider text-[#0B7A36] dark:text-emerald-300 block">
                          Remaining
                        </span>
                        <span className="text-lg font-extrabold text-[#0B7A36] dark:text-emerald-300">
                          {activeShowModal.seatsRemaining}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Total Revenue */}
                  <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-3.5 py-3 flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      Total Revenue
                    </span>
                    <span className="text-lg font-extrabold text-emerald-400">
                      {formatINR(activeShowModal.revenue)}
                    </span>
                  </div>
                </aside>
              </div>
            </div>

            {/* Bottom Bar */}
            <div className="px-4 sm:px-6 py-3.5 bg-slate-900/90 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
              <p className="text-xs text-slate-400">
                Live screen layout for <span className="font-semibold text-slate-100">{activeShowModal.theatre.name}</span> • Hover any red locked seat to view guest &amp; booking ID.
              </p>
              {activeShowModal.displayStatus !== 'ended' && activeShowModal.status !== 'cancelled' && (
                <Button
                  variant="primary"
                  onClick={() => {
                    const show = activeShowModal;
                    setActiveShowModal(null);
                    setBookingContext({
                      movie: show.movie,
                      theatreId: show.theatre._id,
                      date: show.date,
                      showtime: show.showtime
                    });
                  }}
                  className="gap-2 px-5 py-2.5 rounded-xl font-bold shrink-0"
                >
                  <Ticket size={16} />
                  <span>Book Tickets</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pre-selected Booking Popup opened from Dashboard */}
      {bookingContext && (
        <SeatBookingModal
          isOpen={Boolean(bookingContext)}
          onClose={() => setBookingContext(null)}
          movie={bookingContext.movie}
          initialTheatreId={bookingContext.theatreId}
          initialDate={bookingContext.date}
          initialShowtime={bookingContext.showtime}
          onBookingSuccess={() => loadDashboard()}
        />
      )}

      {/* Add Show Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Schedule New Shows"
        size="lg"
      >
        <form onSubmit={handleAddShowSubmit} className="space-y-4">
          {addError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
              {addError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Movie"
              value={addForm.movieId}
              onChange={(e) => setAddForm({ ...addForm, movieId: e.target.value })}
              options={moviesList.map((m) => ({
                value: m._id,
                label: `${m.title} (${m.duration} min)`
              }))}
              required
            />
            <Select
              label="Theatre"
              value={addForm.theatreId}
              onChange={(e) => {
                const th = theatres.find((t) => t._id === e.target.value);
                setAddForm({
                  ...addForm,
                  theatreId: e.target.value,
                  screenName: th?.screenName || addForm.screenName
                });
              }}
              options={theatres.map((t) => ({
                value: t._id,
                label: `${t.name}, ${t.city}`
              }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Screen Name"
              value={addForm.screenName}
              onChange={(e) => setAddForm({ ...addForm, screenName: e.target.value })}
              placeholder="Screen 1 - IMAX Laser"
              required
            />
            <Input
              label="Start Date"
              type="date"
              value={addForm.startDate}
              onChange={(e) => setAddForm({ ...addForm, startDate: e.target.value })}
              required
            />
            <Input
              label="End Date"
              type="date"
              min={addForm.startDate}
              value={addForm.endDate}
              onChange={(e) => setAddForm({ ...addForm, endDate: e.target.value })}
              required
            />
          </div>

          <Input
            label="Multiple Timings (comma-separated, 12h AM/PM or 24h)"
            value={addForm.showtimes}
            onChange={(e) => setAddForm({ ...addForm, showtimes: e.target.value })}
            placeholder="10:30 AM, 02:15 PM, 06:00 PM, 09:30 PM"
            required
          />

          <p className="text-xs text-slate-400">
            The server automatically blocks overlapping timings on the same screen using the selected movie&apos;s duration plus a 20-minute cleaning gap.
          </p>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
            <Button variant="outline" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={addingShow}>
              {addingShow ? 'Scheduling...' : 'Add Shows'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Time Modal */}
      <Modal
        isOpen={Boolean(editTimeTarget)}
        onClose={() => setEditTimeTarget(null)}
        title="Reschedule Show Time"
        size="md"
      >
        {editTimeTarget && (
          <form onSubmit={handleEditTimeSubmit} className="space-y-4">
            {editTimeError && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
                {editTimeError}
              </div>
            )}

            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-100 text-sm">{editTimeTarget.movie.title}</p>
              <p className="text-slate-400">
                Current: {editTimeTarget.date} • {editTimeTarget.showtime} ({editTimeTarget.screenName || editTimeTarget.theatre.screenName})
              </p>
              {editTimeTarget.seatsSold > 0 && (
                <p className="text-amber-400 font-semibold pt-1">
                  {editTimeTarget.seatsSold} seat(s) already sold — ticket holders will see a My Tickets notice to Accept or Cancel &amp; Refund.
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="New Date"
                type="date"
                value={editTimeForm.newDate}
                onChange={(e) => setEditTimeForm({ ...editTimeForm, newDate: e.target.value })}
                required
              />
              <Input
                label="New Showtime"
                value={editTimeForm.newShowtime}
                onChange={(e) => setEditTimeForm({ ...editTimeForm, newShowtime: e.target.value })}
                placeholder="06:30 PM"
                required
              />
            </div>

            <Input
              label="Reason (optional)"
              value={editTimeForm.reason}
              onChange={(e) => setEditTimeForm({ ...editTimeForm, reason: e.target.value })}
              placeholder="e.g. Technical maintenance adjustment"
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <Button variant="outline" onClick={() => setEditTimeTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingTime}>
                {savingTime ? 'Saving...' : 'Save New Time'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Replace Movie Modal */}
      <Modal
        isOpen={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title="Replace Movie in Slot"
        size="md"
      >
        {replaceTarget && (
          <form onSubmit={handleReplaceMovieSubmit} className="space-y-4">
            {replaceError && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
                {replaceError}
              </div>
            )}

            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-100 text-sm">
                Current: {replaceTarget.movie.title}
              </p>
              <p className="text-slate-400">
                Slot: {replaceTarget.date} • {replaceTarget.showtime} ({replaceTarget.screenName || replaceTarget.theatre.screenName})
              </p>
              {replaceTarget.seatsSold > 0 && (
                <p className="text-amber-400 font-semibold pt-1">
                  {replaceTarget.seatsSold} seat(s) already sold — ticket holders will see a My Tickets notice to Accept or Cancel &amp; Refund.
                </p>
              )}
            </div>

            <Select
              label="Replacement Movie"
              value={replaceForm.newMovieId}
              onChange={(e) => setReplaceForm({ ...replaceForm, newMovieId: e.target.value })}
              options={moviesList
                .filter((m) => m._id !== replaceTarget.movie._id)
                .map((m) => ({
                  value: m._id,
                  label: `${m.title} (${m.duration} min)`
                }))}
              required
            />

            <Input
              label="Reason (optional)"
              value={replaceForm.reason}
              onChange={(e) => setReplaceForm({ ...replaceForm, reason: e.target.value })}
              placeholder="e.g. Distributor print update"
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <Button variant="outline" onClick={() => setReplaceTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={replacing || !replaceForm.newMovieId}>
                {replacing ? 'Replacing...' : 'Replace Movie'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Cancel Show Modal (Reason Required) */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Scheduled Show"
        size="md"
      >
        {cancelTarget && (
          <form onSubmit={handleCancelShowSubmit} className="space-y-4">
            {cancelError && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
                {cancelError}
              </div>
            )}

            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-100 text-sm">{cancelTarget.movie.title}</p>
              <p className="text-slate-400">
                {cancelTarget.theatre.name}, {cancelTarget.theatre.city} • {cancelTarget.date} at {cancelTarget.showtime}
              </p>
              {cancelTarget.seatsSold > 0 && (
                <p className="text-red-400 font-semibold pt-1">
                  Warning: {cancelTarget.seatsSold} seat(s) are already booked. Cancelling will mark those bookings Cancelled and automatically refund 100% ({formatINR(cancelTarget.revenue)}) to the users&apos; wallets.
                </p>
              )}
            </div>

            <Textarea
              label="Cancellation Reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Explain why this show is being cancelled (required)..."
              rows={3}
              required
            />

            <div className="flex justify-end gap-3 pt-3 border-t border-slate-800">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>
                Keep Show
              </Button>
              <Button type="submit" variant="danger" disabled={cancelling}>
                {cancelling ? 'Cancelling...' : 'Confirm Cancel Show'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(showToRemove)}
        title="Remove Show from Dashboard?"
        message={
          showToRemove
            ? `Remove "${showToRemove.movie.title}" (${showToRemove.displayStatus === 'ended' ? 'Ended' : 'Cancelled'} • ${showToRemove.date} at ${showToRemove.showtime}) from the Theatre Dashboard view? Bookings, ticket history, and revenue records will remain preserved.`
            : ''
        }
        confirmText={removing ? 'Removing...' : 'Remove from Dashboard'}
        onConfirm={handleConfirmRemoveShow}
        onCancel={() => setShowToRemove(null)}
      />
    </DashboardLayout>
  );
};

export default AdminTheatreDashboard;
