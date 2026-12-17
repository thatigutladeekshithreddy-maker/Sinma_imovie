import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  Ticket,
  Calendar,
  Clock,
  MapPin,
  Download,
  XCircle,
  AlertTriangle,
  Check,
  Wallet,
  Star,
  MessageSquarePlus
} from 'lucide-react';
import { bookingService } from '../services/bookingService';
import { reviewService } from '../services/reviewService';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from '../layouts/DashboardLayout';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Modal from '../components/Modal';
import Textarea from '../components/Textarea';
import ConfirmDialog from '../components/ConfirmDialog';
import Loader from '../components/Loader';
import EmptyState from '../components/EmptyState';
import PosterImage from '../components/PosterImage';
import { formatINR } from '../utils/formatCurrency';

const DEFAULT_THEATRE = 'PVR Cinemas, Kadapa';

const Bookings = () => {
  const navigate = useNavigate();
  const { isDark } = useTheme();
  const { updateWalletBalance, refreshWalletBalance } = useAuth();
  const ticketCardRefs = useRef({});
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [respondingId, setRespondingId] = useState(null);
  const [bookingToCancel, setBookingToCancel] = useState(null);
  const [myReviewsByMovie, setMyReviewsByMovie] = useState({});

  // Review modal state
  const [reviewBooking, setReviewBooking] = useState(null);
  const [reviewRating, setReviewRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const loadBookings = async () => {
    setLoading(true);
    setError('');
    try {
      const [bookingsRes, myReviewsRes] = await Promise.all([
        bookingService.getMyBookings(),
        reviewService.getMyReviews().catch(() => ({ data: [] }))
      ]);
      setBookings(bookingsRes.data || []);
      const reviewMap = {};
      for (const rev of myReviewsRes.data || []) {
        if (rev.movie) {
          reviewMap[String(rev.movie)] = rev;
        }
      }
      setMyReviewsByMovie(reviewMap);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load your ticket bookings.');
    } finally {
      setLoading(false);
    }
  };

  const openReviewModal = (booking) => {
    const existing = booking.movie?._id ? myReviewsByMovie[String(booking.movie._id)] : null;
    setReviewBooking(booking);
    setReviewRating(existing?.rating || 0);
    setHoverRating(0);
    setReviewComment(existing?.comment || '');
    setReviewError('');
  };

  const handleSaveReview = async (e) => {
    e.preventDefault();
    if (!reviewBooking?.movie?._id) return;
    if (reviewRating < 1 || reviewRating > 5) {
      setReviewError('Please select a star rating between 1 and 5.');
      return;
    }
    if (reviewComment.trim().length > 500) {
      setReviewError('Comment cannot exceed 500 characters.');
      return;
    }

    setSavingReview(true);
    setReviewError('');
    try {
      const res = await reviewService.upsertReview({
        movieId: reviewBooking.movie._id,
        rating: reviewRating,
        comment: reviewComment.trim()
      });
      setMyReviewsByMovie((prev) => ({
        ...prev,
        [String(reviewBooking.movie._id)]: res.data
      }));
      setReviewBooking(null);
      setActionMessage('Your review has been saved!');
    } catch (err) {
      setReviewError(err.response?.data?.message || 'Could not save review.');
    } finally {
      setSavingReview(false);
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  const handleDownloadTicket = async (booking) => {
    const node = ticketCardRefs.current[booking._id];
    if (!node) return;
    setDownloadingId(booking._id);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const canvas = await html2canvas(node, {
        backgroundColor: isDark ? '#0f172a' : '#FFFBF7',
        scale: 2,
        useCORS: true,
        logging: false
      });
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const code = booking.bookingId || booking.transactionId || booking._id;
      link.href = dataUrl;
      link.download = `Sinma-Ticket-${code}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      setError('Could not generate ticket PNG. Please try again.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleCancelTicket = async () => {
    if (!bookingToCancel) return;
    setError('');
    setActionMessage('');
    try {
      const res = await bookingService.cancelBooking(bookingToCancel._id);
      if (res.data?.walletBalance !== undefined) {
        updateWalletBalance(res.data.walletBalance);
      } else {
        refreshWalletBalance();
      }
      setBookingToCancel(null);
      setActionMessage(res.message || 'Booking cancelled and refunded to your wallet.');
      await loadBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not cancel booking.');
    }
  };

  const handleScheduleResponse = async (bookingId, action) => {
    setRespondingId(bookingId);
    setError('');
    setActionMessage('');
    try {
      const res = await bookingService.respondToScheduleNotice(bookingId, action);
      if (res.data?.walletBalance !== undefined) {
        updateWalletBalance(res.data.walletBalance);
      } else if (action === 'cancel_refund') {
        refreshWalletBalance();
      }
      setActionMessage(res.message || 'Booking updated.');
      await loadBookings();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update schedule response.');
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6 animate-fade-in-up">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-100 tracking-tight">
              My Tickets
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              View your confirmed passes, QR codes, seat numbers, and download tickets as PNG.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <Button size="sm" variant="outline" onClick={() => navigate('/wallet')} className="gap-1.5">
              <Wallet size={14} />
              <span>My Wallet</span>
            </Button>
            <Button size="sm" onClick={() => navigate('/home')}>
              Book New Movie
            </Button>
          </div>
        </div>

        {actionMessage && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm px-4 py-3 rounded-xl flex items-center justify-between gap-3">
            <span>{actionMessage}</span>
            <button
              type="button"
              onClick={() => setActionMessage('')}
              className="text-xs font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-16">
            <Loader size="lg" />
          </div>
        ) : error ? (
          <div className="glass border border-red-500/30 rounded-xl p-6 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <Button size="sm" onClick={loadBookings}>Retry</Button>
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={Ticket}
            title="No tickets booked yet"
            description="Select any movie and use the interactive seat map to reserve your seats."
            actionText="Book New Movie"
            onAction={() => navigate('/home')}
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            {bookings.map((booking) => {
              const isConfirmed = booking.status === 'confirmed';
              const ticketCode = booking.bookingId || booking.transactionId;
              const theatreName = booking.theatre || DEFAULT_THEATRE;
              const movieTitle = booking.movie?.title || 'Movie';
              const ticketSections = [
                ...new Set((booking.seatDetails || []).map((sd) => sd.section).filter(Boolean))
              ];
              const qrPayload = JSON.stringify({
                bookingId: ticketCode,
                movie: movieTitle,
                date: booking.showDate,
                time: booking.showtime,
                theatre: theatreName,
                screen: booking.screenName || '',
                sections: ticketSections,
                seats: booking.seats
              });

              return (
                <div
                  key={booking._id}
                  className={`glass rounded-2xl border overflow-hidden animate-ticket-pass flex flex-col ${
                    isConfirmed ? 'border-indigo-500/35' : 'border-slate-800 opacity-80'
                  }`}
                >
                  {/* Printable Ticket Pass Capture Area (Poster + Details + QR Code) */}
                  <div
                    ref={(el) => {
                      ticketCardRefs.current[booking._id] = el;
                    }}
                    className="bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60"
                  >
                    <div className="p-5 flex flex-col sm:flex-row gap-4 border-b border-dashed border-slate-700/90">
                      {/* Poster + Movie Name Below */}
                      <Link
                        to={`/movies/${booking.movie?._id}`}
                        className="w-28 shrink-0 flex flex-col items-center space-y-1.5 mx-auto sm:mx-0"
                      >
                        <div className="w-28 h-40 rounded-xl overflow-hidden bg-slate-950 border border-slate-800 shadow-lg">
                          <PosterImage
                            src={booking.movie?.posterUrl}
                            title={movieTitle}
                            language={booking.movie?.language}
                            compact
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-300 text-center leading-tight break-words">
                          {movieTitle}
                        </span>
                      </Link>

                      {/* Movie & Show Details */}
                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              to={`/movies/${booking.movie?._id}`}
                              className="text-lg font-extrabold text-white hover:text-indigo-300 break-words block"
                            >
                              {movieTitle}
                            </Link>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                              <Badge variant="primary">{booking.format}</Badge>
                              <Badge variant={isConfirmed ? 'success' : 'danger'} className="uppercase">
                                {booking.status}
                              </Badge>
                              <Badge variant={booking.paymentStatus === 'paid' ? 'info' : 'secondary'} className="uppercase">
                                {booking.paymentStatus}
                              </Badge>
                            </div>
                          </div>

                          <span className="text-xl font-extrabold text-emerald-400 shrink-0">
                            {formatINR(booking.totalAmount)}
                          </span>
                        </div>

                        <div className="space-y-1.5 text-xs text-slate-300 pt-1">
                          <div className="flex items-center space-x-1.5">
                            <MapPin size={13} className="text-indigo-400 shrink-0" />
                            <span className="font-medium">
                              {theatreName}
                              {booking.screenName ? ` • ${booking.screenName}` : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-4">
                            <span className="inline-flex items-center space-x-1">
                              <Calendar size={13} className="text-indigo-400" />
                              <span>{booking.showDate}</span>
                            </span>
                            <span className="inline-flex items-center space-x-1">
                              <Clock size={13} className="text-indigo-400" />
                              <span>{booking.showtime}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-xs text-slate-400 mr-1">
                            Seats ({booking.seatsCount || booking.seats.length}):
                          </span>
                          {booking.seatDetails && booking.seatDetails.length > 0
                            ? booking.seatDetails.map((sd) => (
                                <span
                                  key={sd.seat}
                                  className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-bold"
                                >
                                  {sd.seat} • {sd.section}
                                  {sd.seatCount === 2 ? ' (2)' : ''}
                                </span>
                              ))
                            : booking.seats.map((seat) => (
                                <span
                                  key={seat}
                                  className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-bold"
                                >
                                  {seat}
                                </span>
                              ))}
                        </div>
                      </div>

                      {/* QR Code — hidden on cancelled or refunded tickets */}
                      {isConfirmed && booking.paymentStatus === 'paid' && (
                        <div className="qr-box shrink-0 flex flex-col items-center justify-center bg-white p-2.5 rounded-xl border border-slate-700 shadow-lg self-center">
                          <QRCodeCanvas
                            value={qrPayload}
                            size={96}
                            bgColor="#ffffff"
                            fgColor="#0f172a"
                            includeMargin={false}
                          />
                          <span className="text-[9px] font-bold text-slate-800 tracking-wider mt-1">
                            SCAN PASS
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="px-5 py-3 bg-slate-950/75 flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] uppercase tracking-widest text-slate-500 block">
                          Booking ID
                        </span>
                        <span className="text-xs font-mono font-bold text-indigo-300">
                          {ticketCode}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {booking.walletAmountUsed > 0
                          ? `Paid via Wallet (${formatINR(booking.walletAmountUsed)})${
                              booking.cardAmountPaid > 0 ? ` + Mock (${formatINR(booking.cardAmountPaid)})` : ''
                            }`
                          : 'Sinma E-Ticket'}
                      </span>
                    </div>
                  </div>

                  {/* Schedule Change Notice Banner (Time Change or Movie Replacement) */}
                  {isConfirmed && booking.scheduleNoticeStatus === 'pending' && (
                    <div className="px-5 py-3.5 bg-amber-500/10 border-t border-amber-500/30 space-y-2.5">
                      <div className="flex items-start gap-2.5 text-xs text-amber-300">
                        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
                        <div className="space-y-0.5">
                          <p className="font-bold uppercase tracking-wider text-[11px]">
                            {booking.scheduleNoticeType === 'replaced'
                              ? 'Movie Replacement Notice'
                              : 'Showtime Rescheduled Notice'}
                          </p>
                          <p className="text-slate-200 leading-relaxed">
                            {booking.scheduleNoticeMessage ||
                              'The theatre updated this show. Please accept the updated show or cancel for a full wallet refund.'}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 pl-6">
                        <Button
                          size="sm"
                          variant="success"
                          disabled={respondingId === booking._id}
                          onClick={() => handleScheduleResponse(booking._id, 'accept')}
                          className="gap-1.5"
                        >
                          <Check size={13} />
                          <span>Accept</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={respondingId === booking._id}
                          onClick={() => handleScheduleResponse(booking._id, 'cancel_refund')}
                          className="gap-1.5"
                        >
                          <XCircle size={13} />
                          <span>Cancel &amp; Refund</span>
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Cancellation / Wallet Refund Info Banner */}
                  {!isConfirmed && (booking.cancellationReason || booking.refundedAmount > 0) && (
                    <div className="px-5 py-2.5 bg-red-500/10 border-t border-red-500/20 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="text-red-300">
                        {booking.cancellationReason || 'Booking cancelled'}
                      </span>
                      <span className="font-bold text-emerald-400">
                        Refunded to Wallet: {formatINR(booking.refundedAmount || booking.totalAmount)}
                      </span>
                    </div>
                  )}

                  {/* Card Action Bar (Hidden on cancelled tickets — hides Download Ticket & QR) */}
                  {isConfirmed && booking.paymentStatus === 'paid' && (
                    <div className="px-5 py-3 bg-slate-950/90 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleDownloadTicket(booking)}
                          disabled={downloadingId === booking._id}
                          className="flex items-center space-x-1.5"
                        >
                          <Download size={14} />
                          <span>
                            {downloadingId === booking._id ? 'Generating PNG...' : 'Download Ticket'}
                          </span>
                        </Button>

                        {booking.showHasEnded && booking.movie?._id && (() => {
                          const existingRev = myReviewsByMovie[String(booking.movie._id)];
                          return (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openReviewModal(booking)}
                              className="flex items-center space-x-1.5"
                            >
                              {existingRev ? (
                                <>
                                  <Star size={14} className="text-amber-400 fill-amber-400" />
                                  <span>Edit Review ({existingRev.rating}/5)</span>
                                </>
                              ) : (
                                <>
                                  <MessageSquarePlus size={14} />
                                  <span>Write Review</span>
                                </>
                              )}
                            </Button>
                          );
                        })()}
                      </div>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setBookingToCancel(booking)}
                        className="text-red-400 border-red-500/30 hover:bg-red-500/10 flex items-center space-x-1"
                      >
                        <XCircle size={13} />
                        <span>Cancel Ticket</span>
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Write / Edit Movie Review Modal */}
      <Modal
        isOpen={Boolean(reviewBooking)}
        onClose={() => !savingReview && setReviewBooking(null)}
        title={
          reviewBooking?.movie?._id && myReviewsByMovie[String(reviewBooking.movie._id)]
            ? `Edit Review — ${reviewBooking?.movie?.title}`
            : `Write Review — ${reviewBooking?.movie?.title || 'Movie'}`
        }
        size="md"
      >
        {reviewBooking && (
          <form onSubmit={handleSaveReview} className="space-y-4">
            {reviewError && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-xs px-4 py-3 rounded-lg">
                {reviewError}
              </div>
            )}

            <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-3 text-xs text-slate-300">
              Watched on <strong className="text-slate-100">{reviewBooking.showDate}</strong> at{' '}
              <strong className="text-slate-100">{reviewBooking.showtime}</strong> •{' '}
              {reviewBooking.theatre}
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Your Rating * (1 to 5 Stars)
              </label>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = star <= (hoverRating || reviewRating);
                  return (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => {
                        setReviewRating(star);
                        setReviewError('');
                      }}
                      aria-label={`Rate ${star} star${star > 1 ? 's' : ''}`}
                      className="p-1.5 rounded-lg hover:bg-slate-800/60 transition-transform hover:scale-110"
                    >
                      <Star
                        size={28}
                        className={
                          active
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-slate-500 dark:text-slate-600'
                        }
                      />
                    </button>
                  );
                })}
                {reviewRating > 0 && (
                  <span className="ml-2 text-sm font-bold text-amber-400">
                    {reviewRating} / 5
                  </span>
                )}
              </div>
            </div>

            <div>
              <Textarea
                label="Comment (Optional, max 500 characters)"
                value={reviewComment}
                maxLength={500}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share what you liked about the movie..."
                rows={4}
              />
              <span className="text-[11px] text-slate-400 block text-right mt-1">
                {reviewComment.length} / 500
              </span>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-800">
              <Button
                variant="outline"
                onClick={() => setReviewBooking(null)}
                disabled={savingReview}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingReview}>
                {savingReview ? 'Saving...' : 'Save Review'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(bookingToCancel)}
        title="Cancel Cinema Ticket?"
        message={`Cancel your ${bookingToCancel?.format} booking for "${bookingToCancel?.movie?.title}" (Seats: ${bookingToCancel?.seats?.join(', ')})? This will release your seats and refund ${formatINR(
          bookingToCancel?.totalAmount || 0
        )} to your Sinma Wallet.`}
        confirmText="Cancel & Refund"
        onConfirm={handleCancelTicket}
        onCancel={() => setBookingToCancel(null)}
      />
    </DashboardLayout>
  );
};

export default Bookings;
