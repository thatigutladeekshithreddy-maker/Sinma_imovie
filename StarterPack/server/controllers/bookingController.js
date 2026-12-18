import crypto from 'crypto';
import Booking from '../models/Booking.js';
import Movie from '../models/Movie.js';
import Theatre, { resolveSeatInTheatre } from '../models/Theatre.js';
import Show from '../models/Show.js';
import User from '../models/User.js';
import SeatReservation from '../models/SeatReservation.js';
import CancelledShow from '../models/CancelledShow.js';
import WalletTransaction from '../models/WalletTransaction.js';
import { normalizeShowtime, parseTimeToMinutes, hasShowEnded } from '../utils/timeUtils.js';
import { refundBookingToWallet } from '../utils/refundBooking.js';

// Generates a unique booking ID formatted like CV-XXXXXXXX-XXXX
const generateBookingId = () => {
  const part1 = crypto.randomBytes(4).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CV-${part1}-${part2}`;
};

// @desc    Get occupied seats for a specific movie, theatre, date, showtime, and format
// @route   GET /api/bookings/seats
// @access  Public
export const getOccupiedSeats = async (req, res, next) => {
  try {
    const { movieId, theatreId, showDate, showtime, format } = req.query;

    if (!movieId || !theatreId || !showDate || !showtime || !format) {
      res.status(400);
      throw new Error('movieId, theatreId, showDate, showtime, and format are required');
    }

    const reservations = await SeatReservation.find({
      movie: movieId,
      theatreRef: theatreId,
      showDate,
      showtime: normalizeShowtime(showtime),
      format
    }).select('seat section seatCount');

    const occupiedSeats = reservations.map((r) => r.seat);

    res.json({
      success: true,
      message: 'Occupied seats retrieved successfully',
      data: { occupiedSeats, reservations }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get active Show dates >= today for a movie & theatre so admin-added future ranges appear in booking
// @route   GET /api/bookings/show-dates
// @access  Public
export const getMovieShowDates = async (req, res, next) => {
  try {
    const { movieId, theatreId } = req.query;
    if (!movieId || !theatreId) {
      return res.json({ success: true, message: 'No dates specified', data: [] });
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    const shows = await Show.find({
      movie: movieId,
      theatre: theatreId,
      date: { $gte: todayStr },
      status: { $ne: 'cancelled' }
    })
      .select('date')
      .lean();

    const uniqueDates = [...new Set(shows.map((s) => s.date))].sort();
    res.json({
      success: true,
      message: 'Show dates retrieved successfully',
      data: uniqueDates
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get seats remaining per active showtime for a movie at a theatre on a given date & format
// @route   GET /api/bookings/availability
// @access  Public
export const getShowtimesAvailability = async (req, res, next) => {
  try {
    const { movieId, theatreId, showDate, format } = req.query;

    if (!movieId || !theatreId || !showDate || !format) {
      res.status(400);
      throw new Error('movieId, theatreId, showDate, and format are required');
    }

    const [movie, theatre, cancelledShows, managedShowsOnDate, movedAwayShows] = await Promise.all([
      Movie.findById(movieId).select('theatres showtimes'),
      Theatre.findById(theatreId).select('totalCapacity showtimes screenName'),
      CancelledShow.find({ movie: movieId, theatre: theatreId, date: showDate }).select('showtime'),
      Show.find({ theatre: theatreId, date: showDate }).select(
        'movie originalMovie screenName showtime status reason previousDate previousShowtime'
      ),
      Show.find({
        theatre: theatreId,
        previousDate: showDate,
        $or: [{ movie: movieId }, { originalMovie: movieId }]
      }).select('movie originalMovie previousShowtime')
    ]);

    if (!movie || !theatre) {
      res.status(404);
      throw new Error('Movie or theatre not found');
    }

    const suppressedTimes = new Set(cancelledShows.map((c) => normalizeShowtime(c.showtime)));
    const slots = [];
    const seenManaged = new Set();

    // 1) Collect managed Show entries for this movie
    for (const ms of managedShowsOnDate) {
      const timeStr = normalizeShowtime(ms.showtime);
      const isForMovie = ms.movie.toString() === movieId.toString();
      const wasOriginallyMovie = ms.originalMovie?.toString() === movieId.toString();

      if (isForMovie || wasOriginallyMovie) {
        suppressedTimes.add(timeStr);
        if (ms.previousDate === showDate && ms.previousShowtime) {
          suppressedTimes.add(normalizeShowtime(ms.previousShowtime));
        }
      }

      if (isForMovie && ms.status !== 'cancelled') {
        const dedupKey = `${timeStr}|${ms.screenName}`;
        if (!seenManaged.has(dedupKey)) {
          seenManaged.add(dedupKey);
          slots.push({
            showId: ms._id,
            showtime: timeStr,
            screenName: ms.screenName || theatre.screenName,
            status: ms.status,
            reason: ms.reason || '',
            previousShowtime: ms.previousShowtime || ''
          });
        }
      }
    }

    for (const mv of movedAwayShows) {
      if (mv.previousShowtime) {
        suppressedTimes.add(normalizeShowtime(mv.previousShowtime));
      }
    }

    // 2) Add remaining legacy Movie.theatres showtimes that are neither cancelled nor moved/replaced
    const assignment = (movie.theatres || []).find(
      (t) => t.theatre.toString() === theatre._id.toString()
    );
    const rawShowtimes =
      assignment?.showtimes?.length > 0
        ? assignment.showtimes
        : theatre.showtimes?.length > 0
        ? theatre.showtimes
        : ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'];

    for (const rawTime of rawShowtimes) {
      const timeStr = normalizeShowtime(rawTime);
      if (suppressedTimes.has(timeStr)) continue;
      if (slots.some((s) => s.showtime === timeStr)) continue;
      slots.push({
        showId: null,
        showtime: timeStr,
        screenName: theatre.screenName,
        status: 'scheduled',
        reason: '',
        previousShowtime: ''
      });
    }

    slots.sort((a, b) => (parseTimeToMinutes(a.showtime) ?? 9999) - (parseTimeToMinutes(b.showtime) ?? 9999));

    const reservations = await SeatReservation.find({
      movie: movie._id,
      theatreRef: theatre._id,
      showDate,
      format
    }).select('showtime seatCount');

    const soldMap = new Map();
    for (const r of reservations) {
      const key = normalizeShowtime(r.showtime);
      soldMap.set(key, (soldMap.get(key) || 0) + (r.seatCount || 1));
    }

    const capacity = theatre.totalCapacity || 200;
    const availability = slots.map((slot) => {
      const seatsSold = soldMap.get(slot.showtime) || 0;
      return {
        ...slot,
        capacity,
        seatsSold,
        seatsRemaining: Math.max(capacity - seatsSold, 0)
      };
    });

    res.json({
      success: true,
      message: 'Showtime availability retrieved successfully',
      data: availability
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get logged-in user's ticket bookings
// @route   GET /api/bookings
// @access  Private
export const getMyBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate('movie', 'title posterUrl duration language movieType')
      .sort({ createdAt: -1 })
      .lean();

    const enriched = bookings.map((b) => ({
      ...b,
      showHasEnded:
        b.status === 'confirmed' &&
        b.paymentStatus === 'paid' &&
        hasShowEnded(b.showDate, b.showtime, b.movie?.duration)
    }));

    res.json({
      success: true,
      message: 'Bookings retrieved successfully',
      data: enriched
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a confirmed ticket & seat booking with atomic seat locking and optional wallet deduction
// @route   POST /api/bookings
// @access  Private
export const createBooking = async (req, res, next) => {
  let reservationKey = null;
  let debitedWalletAmount = 0;

  try {
    const {
      movieId,
      theatreId,
      format,
      showDate,
      showtime,
      seats,
      showId = null
    } = req.body;

    if (!movieId || !theatreId || !format || !showDate || !showtime || !Array.isArray(seats) || seats.length === 0) {
      res.status(400);
      throw new Error('movieId, theatreId, format, showDate, showtime, and at least one seat are required');
    }

    const normalizedShowtime = normalizeShowtime(showtime);

    const [movie, theatre, showDoc, isLegacyCancelled] = await Promise.all([
      Movie.findById(movieId),
      Theatre.findById(theatreId),
      showId
        ? Show.findById(showId)
        : Show.findOne({
            movie: movieId,
            theatre: theatreId,
            date: showDate,
            showtime: normalizedShowtime
          }),
      CancelledShow.exists({
        movie: movieId,
        theatre: theatreId,
        date: showDate,
        showtime: normalizedShowtime
      })
    ]);

    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }
    if (!theatre || !theatre.isActive) {
      res.status(404);
      throw new Error('Selected theatre is not available');
    }

    if ((showDoc && showDoc.status === 'cancelled') || isLegacyCancelled) {
      res.status(400);
      throw new Error('This showtime has been removed and is no longer available.');
    }

    if (showDoc && showDoc.movie.toString() !== movie._id.toString()) {
      res.status(400);
      throw new Error('This show slot has been replaced with a different movie. Please refresh showtimes.');
    }

    if (Array.isArray(movie.theatres) && movie.theatres.length > 0 && !showDoc) {
      const assignment = movie.theatres.find(
        (t) => t.theatre.toString() === theatre._id.toString()
      );
      if (!assignment) {
        res.status(400);
        throw new Error('This movie is not scheduled at the selected theatre');
      }
    }

    if (!theatre.formats.includes(format)) {
      res.status(400);
      throw new Error(`Format '${format}' is not supported by ${theatre.name}`);
    }

    const cleanSeats = [...new Set(seats.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
    if (cleanSeats.length === 0 || cleanSeats.length > 8) {
      res.status(400);
      throw new Error('Please select between 1 and 8 seats or sofas');
    }

    // Resolve every seat/sofa against the theatre's current section layout
    const imaxSurcharge = format === 'IMAX' ? 100 : 0;
    const resolvedItems = [];
    for (const seatCode of cleanSeats) {
      const info = resolveSeatInTheatre(theatre, seatCode);
      if (!info) {
        res.status(400);
        throw new Error(`Invalid seat code '${seatCode}' for ${theatre.name}`);
      }
      resolvedItems.push(info);
    }

    // Compute immutable booking snapshot strictly on the server (ignore any client-sent amount)
    const seatDetails = resolvedItems.map((item) => ({
      seat: item.seat,
      section: item.sectionName,
      seatCount: item.seatCount,
      unitPrice: item.unitPrice + imaxSurcharge
    }));

    const totalAmount = seatDetails.reduce((sum, d) => sum + d.unitPrice, 0);
    const seatsCount = seatDetails.reduce((sum, d) => sum + d.seatCount, 0);

    // Pre-check wallet balance before locking any seats
    const userBalanceDoc = await User.findById(req.user._id).select('walletBalance').lean();
    if (!userBalanceDoc) {
      res.status(404);
      throw new Error('User not found');
    }
    const availableBefore = Math.max(Number(userBalanceDoc.walletBalance) || 0, 0);
    if (availableBefore < totalAmount) {
      const shortfall = Math.max(totalAmount - availableBefore, 0);
      return res.status(400).json({
        success: false,
        message: `Insufficient balance. Current balance: ₹${availableBefore}, Required: ₹${totalAmount}, Shortfall: ₹${shortfall}`,
        data: {
          code: 'INSUFFICIENT_BALANCE',
          currentBalance: availableBefore,
          requiredAmount: totalAmount,
          shortfall
        }
      });
    }

    const effectiveShowtime = showDoc?.showtime || normalizedShowtime;
    const effectiveDate = showDoc?.date || showDate;
    const effectiveScreen = showDoc?.screenName || theatre.screenName;
    const theatreLabel = `${theatre.name}, ${theatre.city}`;
    reservationKey = crypto.randomUUID();

    const lockDocs = resolvedItems.map((item) => ({
      movie: movie._id,
      theatreRef: theatre._id,
      theatre: theatreLabel,
      showDate: effectiveDate,
      showtime: effectiveShowtime,
      format,
      seat: item.seat,
      section: item.sectionName,
      seatCount: item.seatCount,
      reservationKey
    }));

    // Atomically lock every requested seat/sofa via SeatReservation unique index
    try {
      await SeatReservation.insertMany(lockDocs, { ordered: true });
    } catch (lockError) {
      await SeatReservation.deleteMany({ reservationKey });
      if (lockError.code === 11000) {
        const existing = await SeatReservation.find({
          movie: movie._id,
          theatreRef: theatre._id,
          showDate: effectiveDate,
          showtime: effectiveShowtime,
          format,
          seat: { $in: cleanSeats }
        }).select('seat');
        const takenList = existing.map((e) => e.seat);
        res.status(400);
        throw new Error(
          takenList.length > 0
            ? `Seat(s) already booked: ${takenList.join(', ')}`
            : 'One or more selected seats were just booked by another user. Please choose different seats.'
        );
      }
      throw lockError;
    }

    // Atomically check wallet balance >= totalAmount and deduct in one database operation
    const debitedUser = await User.findOneAndUpdate(
      { _id: req.user._id, walletBalance: { $gte: totalAmount } },
      { $inc: { walletBalance: -totalAmount } },
      { new: true }
    );

    if (!debitedUser) {
      await SeatReservation.deleteMany({ reservationKey });
      const freshUser = await User.findById(req.user._id).select('walletBalance').lean();
      const freshBalance = Math.max(Number(freshUser?.walletBalance) || 0, 0);
      const shortfall = Math.max(totalAmount - freshBalance, 0);
      return res.status(400).json({
        success: false,
        message: `Insufficient balance. Current balance: ₹${freshBalance}, Required: ₹${totalAmount}, Shortfall: ₹${shortfall}`,
        data: {
          code: 'INSUFFICIENT_BALANCE',
          currentBalance: freshBalance,
          requiredAmount: totalAmount,
          shortfall
        }
      });
    }

    debitedWalletAmount = totalAmount;
    const walletAmountUsed = totalAmount;
    const remainingWalletBalance = debitedUser.walletBalance;
    const cardAmountPaid = 0;
    const bookingId = generateBookingId();

    let booking;
    try {
      booking = await Booking.create({
        user: req.user._id,
        movie: movie._id,
        theatreRef: theatre._id,
        show: showDoc?._id || null,
        theatre: theatreLabel,
        screenName: effectiveScreen,
        format,
        showDate: effectiveDate,
        showtime: effectiveShowtime,
        seats: cleanSeats,
        seatDetails,
        seatsCount,
        formatSurcharge: imaxSurcharge,
        totalAmount,
        walletAmountUsed,
        cardAmountPaid,
        paymentStatus: 'paid',
        bookingId,
        transactionId: bookingId,
        status: 'confirmed'
      });

      await WalletTransaction.create({
        user: req.user._id,
        booking: booking._id,
        type: 'debit',
        category: 'booking',
        amount: walletAmountUsed,
        reason: `Ticket payment (${movie.title} • ${effectiveDate} ${effectiveShowtime})`
      });

      await SeatReservation.updateMany({ reservationKey }, { booking: booking._id });
    } catch (createErr) {
      await SeatReservation.deleteMany({ reservationKey });
      if (booking?._id) {
        await Booking.findByIdAndDelete(booking._id).catch(() => {});
      }
      if (debitedWalletAmount > 0) {
        await User.findByIdAndUpdate(req.user._id, {
          $inc: { walletBalance: debitedWalletAmount }
        });
      }
      throw createErr;
    }

    await Movie.findByIdAndUpdate(movie._id, { $inc: { popularityScore: 2 } });
    await booking.populate('movie', 'title posterUrl duration language movieType');

    res.status(201).json({
      success: true,
      message: 'Tickets booked and paid successfully',
      data: {
        ...booking.toObject(),
        remainingWalletBalance
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel a booking and refund full paid amount to wallet atomically (never double-refunded)
// @route   PUT /api/bookings/:id/cancel
// @access  Private
export const cancelBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('movie', 'title');

    if (!booking) {
      res.status(404);
      throw new Error('Booking not found');
    }

    const isOwner = booking.user.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      res.status(403);
      throw new Error('Not authorized to cancel this booking');
    }

    if (booking.status === 'cancelled' || booking.paymentStatus === 'refunded') {
      res.status(400);
      throw new Error('Booking is already cancelled and refunded');
    }

    const refundReason = `Cancelled booking (${booking.movie?.title || 'Movie'} • ${booking.showDate} ${booking.showtime})`;
    const result = await refundBookingToWallet(booking._id, refundReason);

    if (result.status === 'already_refunded') {
      res.status(400);
      throw new Error('Booking has already been refunded');
    }

    await result.booking.populate('movie', 'title posterUrl duration language movieType');
    const updatedUser = await User.findById(req.user._id).select('walletBalance').lean();

    res.json({
      success: true,
      message:
        result.refundAmount > 0
          ? `Booking cancelled and ₹${result.refundAmount} credited to wallet`
          : 'Booking cancelled successfully (not paid via wallet)',
      data: {
        ...result.booking.toObject(),
        walletBalance: updatedUser?.walletBalance ?? 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    User responds to a rescheduled/replaced show notice in My Tickets (Accept or Cancel & Refund)
// @route   PUT /api/bookings/:id/schedule-response
// @access  Private
export const respondToScheduleNotice = async (req, res, next) => {
  try {
    const { action } = req.body;
    if (!['accept', 'cancel_refund'].includes(action)) {
      res.status(400);
      throw new Error("Invalid action. Use 'accept' or 'cancel_refund'.");
    }

    const booking = await Booking.findById(req.params.id).populate('movie', 'title');
    if (!booking) {
      res.status(404);
      throw new Error('Booking not found');
    }

    const isOwner = booking.user.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      res.status(403);
      throw new Error('Not authorized to update this booking');
    }

    if (booking.status !== 'confirmed') {
      res.status(400);
      throw new Error('Only confirmed bookings can respond to schedule changes');
    }

    if (action === 'accept') {
      booking.scheduleNoticeStatus = 'accepted';
      await booking.save();
      await booking.populate('movie', 'title posterUrl duration language movieType');

      return res.json({
        success: true,
        message: 'Updated show details accepted',
        data: booking
      });
    }

    // Cancel & full refund to wallet
    const reason = `Refunded after ${booking.scheduleNoticeType || 'schedule'} change (${
      booking.movie?.title || 'Movie'
    } • ${booking.showDate} ${booking.showtime})`;
    const result = await refundBookingToWallet(booking._id, reason);

    if (result.status === 'already_refunded') {
      res.status(400);
      throw new Error('Booking has already been refunded');
    }

    await result.booking.populate('movie', 'title posterUrl duration language movieType');
    const updatedUser = await User.findById(req.user._id).select('walletBalance').lean();

    res.json({
      success: true,
      message:
        result.refundAmount > 0
          ? `Booking cancelled and ₹${result.refundAmount} credited to wallet`
          : 'Booking cancelled successfully (not paid via wallet)',
      data: {
        ...result.booking.toObject(),
        walletBalance: updatedUser?.walletBalance ?? 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all bookings for admin overview
// @route   GET /api/bookings/admin/all
// @access  Private/Admin
export const getAllBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find()
      .populate('user', 'name email')
      .populate('movie', 'title posterUrl')
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      success: true,
      message: 'All bookings retrieved successfully',
      data: bookings
    });
  } catch (error) {
    next(error);
  }
};
