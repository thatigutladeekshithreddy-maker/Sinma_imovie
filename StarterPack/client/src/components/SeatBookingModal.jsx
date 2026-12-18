import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  X,
  Ticket,
  Sparkles,
  CheckCircle2,
  Calendar,
  Clock,
  Film,
  CreditCard,
  MapPin,
  Building2,
  Wallet,
  Plus,
  AlertCircle
} from 'lucide-react';
import { bookingService } from '../services/bookingService';
import { theatreService } from '../services/theatreService';
import { walletService } from '../services/walletService';
import { useAuth } from '../context/AuthContext';
import { formatINR } from '../utils/formatCurrency';
import PosterImage from './PosterImage';
import TheatreSeatMap from './TheatreSeatMap';
import Button from './Button';
import Badge from './Badge';
import Loader from './Loader';

const FORMAT_INFO = {
  IMAX: { perk: 'Laser Giant Screen', surcharge: 100 },
  '4DX': { perk: 'Motion & Wind FX', surcharge: 0 },
  '3D': { perk: 'RealD Depth', surcharge: 0 },
  'Dolby Atmos': { perk: '360° Spatial Audio', surcharge: 0 },
  '2D': { perk: 'Standard Digital', surcharge: 0 }
};

// Always generate Today, Tomorrow, and the next 2 days from the current local date
const getUpcomingDates = () => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const dates = [];
  for (let i = 0; i < 4; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    const label =
      i === 0
        ? 'Today'
        : i === 1
        ? 'Tomorrow'
        : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    dates.push({ iso, label });
  }
  return dates;
};

// Resolve seat unit price and seat count (Couple sofa = 2 seats) from a theatre's sections
const findSeatInfo = (theatre, seatCode) => {
  const clean = String(seatCode || '').trim().toUpperCase();
  const match = clean.match(/^([A-Z]+)(\d+)$/);
  if (!match || !theatre?.sections) return null;
  const [, rowLabel, numStr] = match;
  const seatNum = parseInt(numStr, 10);

  for (const sec of theatre.sections) {
    if ((sec.rowLabels || []).includes(rowLabel) && seatNum >= 1 && seatNum <= sec.seatsPerRow) {
      return {
        seat: clean,
        section: sec.name,
        seatCount: sec.type === 'couple' ? 2 : 1,
        basePrice: sec.price
      };
    }
  }
  return null;
};

const SeatBookingModal = ({
  isOpen,
  onClose,
  movie,
  initialTheatreId = '',
  initialDate = '',
  initialShowtime = '',
  onBookingSuccess
}) => {
  const { user, updateWalletBalance, refreshWalletBalance } = useAuth();
  const navigate = useNavigate();

  const [extraShowDates, setExtraShowDates] = useState([]);

  const dates = useMemo(() => {
    const base = getUpcomingDates();
    const map = new Map(base.map((d) => [d.iso, d]));
    const extraList = [...extraShowDates, ...(initialDate ? [initialDate] : [])].filter(Boolean);
    for (const dStr of extraList) {
      if (!map.has(dStr)) {
        const parsed = new Date(`${dStr}T00:00:00`);
        const label = Number.isNaN(parsed.getTime())
          ? dStr
          : parsed.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
        map.set(dStr, { iso: dStr, label });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.iso.localeCompare(b.iso));
  }, [isOpen, initialDate, extraShowDates]);

  const [fallbackTheatres, setFallbackTheatres] = useState([]);
  const [selectedTheatreId, setSelectedTheatreId] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('2D');
  const [selectedDate, setSelectedDate] = useState(getUpcomingDates()[0].iso);
  const [selectedShowtime, setSelectedShowtime] = useState('10:30 AM');
  const [showtimeAvailability, setShowtimeAvailability] = useState([]);
  const [availabilityLoaded, setAvailabilityLoaded] = useState(false);
  const [occupiedSeats, setOccupiedSeats] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [loadingSeats, setLoadingSeats] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmedTicket, setConfirmedTicket] = useState(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('');
  const [topUpError, setTopUpError] = useState('');
  const [topUpLoading, setTopUpLoading] = useState(false);

  // Extract theatres playing this movie
  const movieTheatres = useMemo(() => {
    const entries = (movie?.theatres || [])
      .filter((entry) => entry?.theatre && typeof entry.theatre === 'object' && entry.theatre.isActive !== false)
      .map((entry) => ({
        ...entry.theatre,
        scheduledShowtimes:
          Array.isArray(entry.showtimes) && entry.showtimes.length > 0
            ? entry.showtimes
            : entry.theatre.showtimes
      }));

    if (entries.length > 0) return entries;
    return fallbackTheatres.map((t) => ({
      ...t,
      scheduledShowtimes: t.showtimes || ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM']
    }));
  }, [movie, fallbackTheatres]);

  // Fallback load only if movie has no populated theatre objects
  useEffect(() => {
    if (!isOpen || !movie) return;
    const hasPopulated = (movie.theatres || []).some(
      (entry) => entry?.theatre && typeof entry.theatre === 'object'
    );
    if (!hasPopulated) {
      theatreService
        .getTheatres({ activeOnly: true })
        .then((res) => setFallbackTheatres(res.data || []))
        .catch(() => {});
    }
  }, [isOpen, movie]);

  const selectedTheatre = useMemo(
    () => movieTheatres.find((t) => t._id === selectedTheatreId) || movieTheatres[0] || null,
    [movieTheatres, selectedTheatreId]
  );

  // Available formats: intersection of movie formats and selected theatre formats
  const availableFormats = useMemo(() => {
    const mFmts = movie?.formats?.length > 0 ? movie.formats : ['2D'];
    const tFmts = selectedTheatre?.formats?.length > 0 ? selectedTheatre.formats : mFmts;
    const common = mFmts.filter((f) => tFmts.includes(f));
    return common.length > 0 ? common : tFmts;
  }, [movie, selectedTheatre]);

  const availableShowtimes = useMemo(() => {
    if (availabilityLoaded) {
      return showtimeAvailability.map((a) => a.showtime);
    }
    if (selectedTheatre?.scheduledShowtimes?.length > 0) {
      return selectedTheatre.scheduledShowtimes;
    }
    return ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'];
  }, [availabilityLoaded, showtimeAvailability, selectedTheatre]);

  // Load user wallet balance and any future Show dates for the active theatre
  useEffect(() => {
    if (!isOpen || !user) {
      setWalletBalance(0);
      return;
    }
    walletService
      .getWallet()
      .then((res) => {
        const bal = Number(res.data?.walletBalance) || 0;
        setWalletBalance(bal);
        updateWalletBalance(bal);
      })
      .catch(() => setWalletBalance(Number(user?.walletBalance) || 0));
  }, [isOpen, user?._id]);

  useEffect(() => {
    if (!isOpen || !movie?._id || !selectedTheatre?._id) {
      setExtraShowDates([]);
      return;
    }
    bookingService
      .getShowDates({ movieId: movie._id, theatreId: selectedTheatre._id })
      .then((res) => setExtraShowDates(res.data || []))
      .catch(() => setExtraShowDates([]));
  }, [isOpen, movie?._id, selectedTheatre?._id]);

  // Initialize selections when modal opens or movie / pre-selected show changes
  useEffect(() => {
    if (!isOpen || !movie) return;
    const targetTheatre =
      movieTheatres.find((t) => String(t._id) === String(initialTheatreId)) || movieTheatres[0];
    if (targetTheatre) {
      setSelectedTheatreId(targetTheatre._id);
      const mFmts = movie.formats?.length > 0 ? movie.formats : ['2D'];
      const common = mFmts.filter((f) => (targetTheatre.formats || []).includes(f));
      setSelectedFormat(common[0] || targetTheatre.formats?.[0] || '2D');
      const theatreTimes =
        targetTheatre.scheduledShowtimes?.length > 0
          ? targetTheatre.scheduledShowtimes
          : targetTheatre.showtimes || ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'];
      setSelectedShowtime(
        initialShowtime && theatreTimes.includes(initialShowtime)
          ? initialShowtime
          : theatreTimes[0] || '10:30 AM'
      );
    }
    setSelectedDate(initialDate || getUpcomingDates()[0].iso);
    setSelectedSeats([]);
    setConfirmedTicket(null);
    setTopUpOpen(false);
    setTopUpError('');
    setError('');
  }, [isOpen, movie?._id, movieTheatres.length, initialTheatreId, initialDate, initialShowtime]);

  // Keep format & showtime valid when theatre changes
  useEffect(() => {
    if (!selectedTheatre) return;
    if (!availableFormats.includes(selectedFormat)) {
      setSelectedFormat(availableFormats[0] || '2D');
    }
    const theatreTimes =
      selectedTheatre.scheduledShowtimes?.length > 0
        ? selectedTheatre.scheduledShowtimes
        : selectedTheatre.showtimes || ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'];
    if (
      String(selectedTheatre._id) === String(initialTheatreId) &&
      initialShowtime &&
      theatreTimes.includes(initialShowtime)
    ) {
      setSelectedShowtime(initialShowtime);
    } else if (!theatreTimes.includes(selectedShowtime)) {
      setSelectedShowtime(theatreTimes[0] || '10:30 AM');
    }
    setSelectedSeats([]);
  }, [selectedTheatre?._id]);

  // Fetch per-showtime remaining seats (and exclude cancelled shows) whenever movie, theatre, date, or format changes
  useEffect(() => {
    const fetchAvailability = async () => {
      if (!isOpen || !movie?._id || !selectedTheatre?._id || !selectedDate || !selectedFormat) return;
      setAvailabilityLoaded(false);
      try {
        const res = await bookingService.getShowtimesAvailability({
          movieId: movie._id,
          theatreId: selectedTheatre._id,
          showDate: selectedDate,
          format: selectedFormat
        });
        const list = res.data || [];
        setShowtimeAvailability(list);
        setAvailabilityLoaded(true);
        const validTimes = list.map((a) => a.showtime);
        setSelectedShowtime((prev) => (validTimes.includes(prev) ? prev : validTimes[0] || ''));
      } catch {
        setShowtimeAvailability([]);
        setAvailabilityLoaded(false);
      }
    };
    fetchAvailability();
  }, [isOpen, movie?._id, selectedTheatre?._id, selectedDate, selectedFormat, confirmedTicket]);

  // Fetch occupied seats for the active screening
  useEffect(() => {
    const fetchSeats = async () => {
      if (!isOpen || !movie?._id || !selectedTheatre?._id || !selectedFormat || !selectedDate || !selectedShowtime) {
        return;
      }
      setLoadingSeats(true);
      setError('');
      try {
        const res = await bookingService.getOccupiedSeats({
          movieId: movie._id,
          theatreId: selectedTheatre._id,
          format: selectedFormat,
          showDate: selectedDate,
          showtime: selectedShowtime
        });
        const taken = res.data?.occupiedSeats || [];
        setOccupiedSeats(taken);
        setSelectedSeats((prev) => prev.filter((s) => !taken.includes(s)));
      } catch (err) {
        setError(err.response?.data?.message || 'Unable to load seat availability');
      } finally {
        setLoadingSeats(false);
      }
    };

    fetchSeats();
  }, [isOpen, movie?._id, selectedTheatre?._id, selectedFormat, selectedDate, selectedShowtime]);

  if (!isOpen || !movie) return null;

  const imaxSurcharge = selectedFormat === 'IMAX' ? 100 : 0;

  const resolvedSelections = selectedSeats
    .map((code) => findSeatInfo(selectedTheatre, code))
    .filter(Boolean);

  const totalAmount = resolvedSelections.reduce(
    (sum, item) => sum + item.basePrice + imaxSurcharge,
    0
  );
  const totalHeadcount = resolvedSelections.reduce((sum, item) => sum + item.seatCount, 0);
  const shortfallAmount = Math.max(totalAmount - walletBalance, 0);
  const hasInsufficientBalance = Boolean(
    user && selectedSeats.length > 0 && walletBalance < totalAmount
  );
  const activeAvailabilitySlot = showtimeAvailability.find((a) => a.showtime === selectedShowtime);

  const handleOpenTopUp = () => {
    const suggested = shortfallAmount > 0 ? Math.min(Math.ceil(shortfallAmount), 10000) : 500;
    setTopUpAmount(String(suggested));
    setTopUpError('');
    setTopUpOpen(true);
  };

  const handleTopUpSubmit = async (e) => {
    e.preventDefault();
    const numeric = Number(topUpAmount);
    if (!Number.isFinite(numeric) || numeric < 1 || numeric > 10000) {
      setTopUpError('Please enter an amount between ₹1 and ₹10,000.');
      return;
    }
    setTopUpLoading(true);
    setTopUpError('');
    try {
      const res = await walletService.addMoney(numeric);
      const nextBal = Number(res.data?.walletBalance) || 0;
      setWalletBalance(nextBal);
      updateWalletBalance(nextBal);
      setTopUpOpen(false);
      setError('');
    } catch (err) {
      setTopUpError(err.response?.data?.message || 'Failed to add money to wallet.');
    } finally {
      setTopUpLoading(false);
    }
  };

  const toggleSeat = (seatId) => {
    if (occupiedSeats.includes(seatId)) return;
    setError('');
    setSelectedSeats((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((s) => s !== seatId);
      }
      if (prev.length >= 8) {
        setError('Maximum 8 seats/sofas per booking');
        return prev;
      }
      return [...prev, seatId];
    });
  };

  const handleConfirmPayment = async () => {
    if (!user) {
      onClose();
      navigate('/login');
      return;
    }
    if (!selectedTheatre?._id) {
      setError('No theatre selected for this movie.');
      return;
    }
    if (selectedSeats.length === 0) {
      setError('Please select at least one seat.');
      return;
    }
    if (walletBalance < totalAmount) {
      setError(
        `Insufficient balance. Current balance: ${formatINR(walletBalance)}, Required: ${formatINR(
          totalAmount
        )}, Shortfall: ${formatINR(Math.max(totalAmount - walletBalance, 0))}`
      );
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await bookingService.createBooking({
        movieId: movie._id,
        theatreId: selectedTheatre._id,
        format: selectedFormat,
        showDate: selectedDate,
        showtime: selectedShowtime,
        seats: selectedSeats,
        showId: activeAvailabilitySlot?.showId || null
      });
      setConfirmedTicket(res.data);
      if (
        res.data?.remainingWalletBalance !== null &&
        res.data?.remainingWalletBalance !== undefined
      ) {
        const nextBal = Number(res.data.remainingWalletBalance) || 0;
        setWalletBalance(nextBal);
        updateWalletBalance(nextBal);
      } else {
        refreshWalletBalance();
      }
      if (onBookingSuccess) {
        onBookingSuccess(res.data);
      }
    } catch (err) {
      const errData = err.response?.data?.data;
      if (errData?.code === 'INSUFFICIENT_BALANCE') {
        const freshBal = Number(errData.currentBalance) || 0;
        setWalletBalance(freshBal);
        updateWalletBalance(freshBal);
      }
      setError(err.response?.data?.message || 'Booking failed. Please choose different seats.');
      try {
        const seatRes = await bookingService.getOccupiedSeats({
          movieId: movie._id,
          theatreId: selectedTheatre._id,
          format: selectedFormat,
          showDate: selectedDate,
          showtime: selectedShowtime
        });
        const taken = seatRes.data?.occupiedSeats || [];
        setOccupiedSeats(taken);
        setSelectedSeats((prev) => prev.filter((s) => !taken.includes(s)));
      } catch {
        // Ignore secondary refresh error
      }
    } finally {
      setSubmitting(false);
    }
  };

  const ticketCode = confirmedTicket?.bookingId || confirmedTicket?.transactionId || '';
  const ticketSections = [
    ...new Set((confirmedTicket?.seatDetails || []).map((sd) => sd.section).filter(Boolean))
  ];
  const qrPayload = confirmedTicket
    ? JSON.stringify({
        bookingId: ticketCode,
        movie: movie.title,
        date: confirmedTicket.showDate,
        time: confirmedTicket.showtime,
        theatre: confirmedTicket.theatre,
        screen: confirmedTicket.screenName || '',
        sections: ticketSections,
        seats: confirmedTicket.seats
      })
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md">
      <div className="w-full max-w-7xl glass rounded-2xl overflow-hidden shadow-2xl border border-slate-700/80 flex flex-col max-h-[94vh] animate-fade-in-up">
        {/* Header: Movie Name, Language, Duration, Close */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4 bg-slate-900/80">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 shrink-0">
              <Ticket size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-100 leading-tight truncate">
                  {movie.title}
                </h3>
                {movie.status === 'coming_soon' && (
                  <Badge variant="warning">Advance Booking</Badge>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {movie.language} • {movie.duration} min
                {selectedTheatre ? ` • ${selectedTheatre.name}, ${selectedTheatre.city}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking popup"
            className="text-slate-400 hover:text-slate-100 hover:bg-slate-800 p-2 rounded-lg transition-colors shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          {confirmedTicket ? (
            /* Booking Success Screen with Ticket & QR Code */
            <div className="max-w-2xl mx-auto py-2 animate-ticket-pass">
              <div className="flex flex-col items-center text-center mb-6">
                <div className="p-3 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 mb-3">
                  <CheckCircle2 size={32} />
                </div>
                <h4 className="text-2xl font-extrabold text-slate-100">Booking Confirmed!</h4>
                <p className="text-sm text-slate-400 mt-1">
                  Show this QR pass at {confirmedTicket.theatre}.
                </p>
              </div>

              <div className="bg-gradient-to-br from-slate-800/90 via-slate-900 to-indigo-950/90 rounded-2xl border border-indigo-500/40 overflow-hidden shadow-2xl">
                <div className="p-5 sm:p-6 flex flex-col sm:flex-row gap-5 items-center sm:items-stretch border-b border-dashed border-slate-700">
                  <div className="w-28 shrink-0 flex flex-col items-center space-y-1.5">
                    <div className="w-28 h-40 rounded-xl overflow-hidden border border-slate-700 bg-slate-950">
                      <PosterImage
                        src={movie.posterUrl}
                        title={movie.title}
                        language={movie.language}
                        compact
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>

                  <div className="flex-1 w-full space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          <Badge variant="primary">{confirmedTicket.format}</Badge>
                          <Badge variant="success" className="uppercase">CONFIRMED</Badge>
                          <Badge variant="info" className="uppercase">PAID</Badge>
                        </div>
                        <h5 className="text-xl font-extrabold text-white">{movie.title}</h5>
                        <p className="text-xs text-slate-300 flex items-center space-x-1 mt-1">
                          <MapPin size={12} className="text-indigo-400" />
                          <span>
                            {confirmedTicket.theatre}
                            {confirmedTicket.screenName ? ` (${confirmedTicket.screenName})` : ''}
                          </span>
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-[11px] text-slate-400 block">Total Paid</span>
                        <span className="text-2xl font-extrabold text-emerald-400">
                          {formatINR(confirmedTicket.totalAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-xs">
                      <div className="bg-slate-950/65 p-2.5 rounded-lg border border-slate-800">
                        <span className="text-slate-500 block">Date</span>
                        <span className="font-semibold text-slate-100">{confirmedTicket.showDate}</span>
                      </div>
                      <div className="bg-slate-950/65 p-2.5 rounded-lg border border-slate-800">
                        <span className="text-slate-500 block">Time</span>
                        <span className="font-semibold text-slate-100">{confirmedTicket.showtime}</span>
                      </div>
                      <div className="bg-slate-950/65 p-2.5 rounded-lg border border-slate-800">
                        <span className="text-slate-500 block">Seats ({confirmedTicket.seatsCount || confirmedTicket.seats.length})</span>
                        <span className="font-bold text-indigo-300">{confirmedTicket.seats.join(', ')}</span>
                      </div>
                    </div>

                    {confirmedTicket.seatDetails?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {confirmedTicket.seatDetails.map((sd) => (
                          <span
                            key={sd.seat}
                            className="text-[11px] px-2 py-0.5 rounded bg-slate-950/70 border border-slate-700 text-slate-300"
                          >
                            {sd.seat} • {sd.section}
                            {sd.seatCount === 2 ? ' (2 seats)' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* QR Code */}
                  <div className="shrink-0 flex flex-col items-center justify-center bg-white p-2.5 rounded-xl border border-slate-700 shadow-lg self-center">
                    <QRCodeCanvas
                      value={qrPayload}
                      size={112}
                      bgColor="#ffffff"
                      fgColor="#0f172a"
                      includeMargin={false}
                    />
                    <span className="text-[9px] font-bold text-slate-800 tracking-wider mt-1">
                      SCAN ENTRY
                    </span>
                  </div>
                </div>

                <div className="px-6 py-3.5 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-widest text-slate-500 block">
                      Booking ID
                    </span>
                    <span className="text-xs font-mono font-bold text-indigo-300">{ticketCode}</span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {confirmedTicket.walletAmountUsed > 0
                      ? `Wallet: ${formatINR(confirmedTicket.walletAmountUsed)} • Mock Pay: ${formatINR(
                          confirmedTicket.cardAmountPaid || 0
                        )}`
                      : 'Mock payment verified • Sinma E-Ticket ready'}
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 mt-6 justify-center">
                <Button
                  onClick={() => {
                    onClose();
                    navigate('/bookings');
                  }}
                >
                  View My Tickets
                </Button>
                <Button variant="outline" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          ) : (
            /* Two-Panel Booking Layout */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* LEFT PANEL: Poster, Genres, Description, Theatre, Format, Date, Showtimes */}
              <div className="lg:col-span-4 space-y-4 bg-slate-900/50 rounded-2xl border border-slate-800 p-4">
                <div className="flex gap-3.5 items-start">
                  <div className="w-20 sm:w-24 shrink-0 aspect-[2/3] rounded-xl overflow-hidden border border-slate-700 bg-slate-950 shadow-lg">
                    <PosterImage
                      src={movie.posterUrl}
                      title={movie.title}
                      language={movie.language}
                      compact
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex flex-wrap gap-1">
                      {(movie.categories || []).map((cat) => (
                        <Badge key={cat._id || cat} variant="secondary" className="text-[10px]">
                          {cat.name || cat}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-4">
                      {movie.description}
                    </p>
                  </div>
                </div>

                {/* Theatre Selector (only theatres playing this movie) */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-widest text-slate-400 flex items-center space-x-1.5 mb-2">
                    <Building2 size={13} className="text-indigo-400" />
                    <span>Select Theatre</span>
                  </label>
                  {movieTheatres.length === 0 ? (
                    <p className="text-xs text-amber-400">No theatres assigned to this movie yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {movieTheatres.map((th) => {
                        const active = selectedTheatre?._id === th._id;
                        return (
                          <button
                            key={th._id}
                            type="button"
                            onClick={() => setSelectedTheatreId(th._id)}
                            className={`w-full p-2.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'border-indigo-400 bg-indigo-600/20 shadow-md shadow-indigo-500/15'
                                : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-slate-100">
                                {th.name}, {th.city}
                              </span>
                              <span className="text-[10px] font-semibold text-indigo-300">
                                {th.totalCapacity} seats
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5">
                              {th.screenName} • {th.location}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Screening Formats */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-widest text-slate-400 flex items-center space-x-1.5 mb-2">
                    <Film size={13} className="text-indigo-400" />
                    <span>Screening Format</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {availableFormats.map((fmt) => {
                      const info = FORMAT_INFO[fmt] || FORMAT_INFO['2D'];
                      const active = selectedFormat === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setSelectedFormat(fmt)}
                          className={`p-2 rounded-xl border text-left transition-all ${
                            active
                              ? 'border-indigo-400 bg-indigo-600/20 shadow-md shadow-indigo-500/15'
                              : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-extrabold text-slate-100">{fmt}</span>
                            <span className="text-[10px] font-semibold text-indigo-300">
                              {info.surcharge > 0 ? `+${formatINR(info.surcharge)}` : 'Base'}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate">{info.perk}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Date Buttons */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-widest text-slate-400 flex items-center space-x-1.5 mb-2">
                    <Calendar size={13} className="text-indigo-400" />
                    <span>Select Date</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {dates.map((d) => (
                      <button
                        key={d.iso}
                        type="button"
                        onClick={() => setSelectedDate(d.iso)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all text-center ${
                          selectedDate === d.iso
                            ? 'bg-indigo-600 border-indigo-400 text-white shadow-md shadow-indigo-600/30'
                            : 'bg-slate-950/60 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Showtimes with Live Seats Remaining */}
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-widest text-slate-400 flex items-center space-x-1.5 mb-2">
                    <Clock size={13} className="text-indigo-400" />
                    <span>Select Showtime</span>
                  </label>
                  {availableShowtimes.length === 0 ? (
                    <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                      No shows available for this date.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {availableShowtimes.map((time) => {
                        const avail = showtimeAvailability.find((a) => a.showtime === time);
                        const remaining = avail ? avail.seatsRemaining : selectedTheatre?.totalCapacity;
                        const active = selectedShowtime === time;
                        return (
                          <button
                            key={time}
                            type="button"
                            onClick={() => setSelectedShowtime(time)}
                            className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-all text-left ${
                              active
                                ? 'bg-violet-600 border-violet-400 text-white shadow-md shadow-violet-600/30'
                                : 'bg-slate-950/60 border-slate-700 text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <span className="block font-bold">{time}</span>
                            {avail?.status === 'rescheduled' && (
                              <span className={`text-[9px] font-bold uppercase block ${active ? 'text-amber-200' : 'text-amber-400'}`}>
                                Rescheduled{avail.previousShowtime ? ` (was ${avail.previousShowtime})` : ''}
                              </span>
                            )}
                            {avail?.status === 'replaced' && (
                              <span className={`text-[9px] font-bold uppercase block ${active ? 'text-sky-200' : 'text-sky-400'}`}>
                                Updated Show
                              </span>
                            )}
                            {avail?.screenName && avail.screenName !== selectedTheatre?.screenName && (
                              <span className={`text-[9px] block ${active ? 'text-violet-100' : 'text-slate-400'}`}>
                                {avail.screenName}
                              </span>
                            )}
                            {remaining !== undefined && (
                              <span className={`text-[10px] block ${active ? 'text-violet-100' : 'text-emerald-400'}`}>
                                {remaining} seats left
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT PANEL: Dynamic Theatre Seat Map (Silver, Gold, Couple) */}
              <div className="lg:col-span-8 bg-slate-950/75 rounded-2xl border border-slate-800 p-4 sm:p-5 space-y-4">
                {loadingSeats ? (
                  <div className="py-20">
                    <Loader />
                  </div>
                ) : (
                  <TheatreSeatMap
                    theatre={selectedTheatre}
                    selectedFormat={selectedFormat}
                    occupiedSeats={occupiedSeats}
                    selectedSeats={selectedSeats}
                    onToggleSeat={toggleSeat}
                  />
                )}

                {error && (
                  <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
                    {error}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Booking Summary & Pay */}
        {!confirmedTicket && (
          <div className="border-t border-slate-800 px-5 py-4 bg-slate-900/90 space-y-3">
            {hasInsufficientBalance && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3">
                <div className="flex items-start gap-2.5 text-xs">
                  <AlertCircle size={16} className="text-red-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <p className="font-bold text-red-400">Insufficient balance</p>
                    <p className="text-slate-300">
                      Current balance: <span className="font-bold">{formatINR(walletBalance)}</span>
                      {' • '}
                      Required: <span className="font-bold">{formatINR(totalAmount)}</span>
                      {' • '}
                      Shortfall: <span className="font-bold text-red-400">{formatINR(shortfallAmount)}</span>
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleOpenTopUp}
                  className="shrink-0 gap-1.5 self-start sm:self-center"
                >
                  <Plus size={14} />
                  <span>Add Money</span>
                </Button>
              </div>
            )}

            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs text-slate-400 block">
                  {resolvedSelections.length > 0
                    ? `${totalHeadcount} Seat(s): ${resolvedSelections
                        .map((s) => `${s.seat} (${s.section})`)
                        .join(', ')}`
                    : 'Select seats or couple sofas on the map to continue'}
                </span>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-xl font-extrabold text-slate-100">
                    Total: <span className="text-indigo-400">{formatINR(totalAmount)}</span>
                  </span>
                  {user && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                      <Wallet size={13} className="text-indigo-400" />
                      <span>
                        Wallet Balance:{' '}
                        <span
                          className={
                            hasInsufficientBalance ? 'text-red-400 font-bold' : 'text-emerald-400 font-bold'
                          }
                        >
                          {formatINR(walletBalance)}
                        </span>
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {user && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleOpenTopUp}
                    className="gap-1.5"
                  >
                    <Plus size={14} />
                    <span>Add Money</span>
                  </Button>
                )}

                <Button variant="outline" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  onClick={handleConfirmPayment}
                  disabled={
                    submitting ||
                    selectedSeats.length === 0 ||
                    !selectedTheatre ||
                    !selectedShowtime ||
                    hasInsufficientBalance
                  }
                  className="flex items-center space-x-2"
                >
                  {user ? (
                    <>
                      <CreditCard size={16} />
                      <span>
                        {submitting
                          ? 'Processing Payment...'
                          : `Pay ${formatINR(totalAmount)} via Wallet & Book`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>Sign In to Pay {formatINR(totalAmount)} &amp; Book</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Inline Quick Add Money Popup */}
        {topUpOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
            <div className="w-full max-w-md glass rounded-2xl border border-slate-700 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Wallet size={18} className="text-indigo-400" />
                  <h3 className="text-base font-bold text-slate-100">Add Money to Sinma Wallet</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setTopUpOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Current Balance</span>
                  <span className="font-bold text-slate-100">{formatINR(walletBalance)}</span>
                </div>
                {shortfallAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Booking Shortfall</span>
                    <span className="font-bold text-amber-400">{formatINR(shortfallAmount)}</span>
                  </div>
                )}
              </div>

              <form onSubmit={handleTopUpSubmit} className="space-y-4">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Quick Amounts
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[200, 500, 1000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setTopUpAmount(String(amt));
                          setTopUpError('');
                        }}
                        className={`py-2 rounded-lg text-xs font-bold border transition-all ${
                          Number(topUpAmount) === amt
                            ? 'bg-indigo-600 border-indigo-400 text-white'
                            : 'bg-slate-950/60 border-slate-700 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        +{formatINR(amt)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                    Custom Amount (₹1 – ₹10,000)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    step="1"
                    value={topUpAmount}
                    onChange={(e) => {
                      setTopUpAmount(e.target.value);
                      setTopUpError('');
                    }}
                    className="w-full rounded-xl bg-slate-950/70 border border-slate-700 px-3.5 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-indigo-500"
                    placeholder="Enter amount"
                    required
                  />
                </div>

                {topUpError && (
                  <p className="text-xs text-red-400 font-medium">{topUpError}</p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTopUpOpen(false)}
                    disabled={topUpLoading}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" disabled={topUpLoading} className="gap-1.5">
                    <CreditCard size={14} />
                    <span>
                      {topUpLoading
                        ? 'Processing...'
                        : `Pay ${formatINR(Number(topUpAmount) || 0)} & Add`}
                    </span>
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SeatBookingModal;
