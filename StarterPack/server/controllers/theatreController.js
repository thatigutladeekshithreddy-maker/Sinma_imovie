import Theatre from '../models/Theatre.js';
import Movie from '../models/Movie.js';
import Show from '../models/Show.js';
import Booking from '../models/Booking.js';
import SeatReservation from '../models/SeatReservation.js';
import CancelledShow from '../models/CancelledShow.js';
import {
  CLEANING_GAP_MINUTES,
  parseTimeToMinutes,
  formatMinutesTo12h,
  normalizeShowtime,
  expandDateRange,
  intervalsOverlap
} from '../utils/timeUtils.js';
import { refundBookingToWallet } from '../utils/refundBooking.js';

const DASHBOARD_MOVIE_SELECT =
  'title posterUrl bannerUrl language duration description categories certificate formats status theatres';

const DASHBOARD_MOVIE_POPULATE = [
  { path: 'categories', select: 'name slug' },
  {
    path: 'theatres.theatre',
    select: 'name city location screenName formats showtimes sections totalCapacity isActive'
  }
];

const getTodayLocalStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

// A show becomes "Ended" once current local date/time passes startMinutes + movie.duration
const computeShowEnded = (dateStr, showtimeOrStartMins, duration) => {
  if (!dateStr) return false;
  const todayStr = getTodayLocalStr();
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;

  const startMins =
    typeof showtimeOrStartMins === 'number'
      ? showtimeOrStartMins
      : parseTimeToMinutes(showtimeOrStartMins);
  if (startMins === null) return false;

  const dur = Math.max(Number(duration) || 120, 1);
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();
  return nowMins >= startMins + dur;
};

const ensureMovieHasTheatre = async (movieId, theatreId, showtimesToAdd = []) => {
  const movie = await Movie.findById(movieId);
  if (!movie) return;

  const existingEntry = (movie.theatres || []).find(
    (t) => t.theatre.toString() === theatreId.toString()
  );
  if (!existingEntry) {
    await Movie.updateOne(
      { _id: movieId },
      {
        $push: {
          theatres: {
            theatre: theatreId,
            showtimes: showtimesToAdd.length > 0 ? showtimesToAdd : ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM']
          }
        }
      }
    );
  } else if (showtimesToAdd.length > 0) {
    const merged = [...new Set([...(existingEntry.showtimes || []), ...showtimesToAdd])];
    if (merged.length !== (existingEntry.showtimes || []).length) {
      await Movie.updateOne(
        { _id: movieId, 'theatres.theatre': theatreId },
        { $set: { 'theatres.$.showtimes': merged } }
      );
    }
  }
};

// Block overlapping shows on the same theatre + screen + date using movie duration + 20 min cleaning gap
const assertNoScreenOverlap = async ({
  theatreId,
  screenName,
  date,
  startMinutes,
  duration,
  excludeShowId = null
}) => {
  const dur = Math.max(Number(duration) || 120, 1);
  const newEnd = startMinutes + dur + CLEANING_GAP_MINUTES;

  const existingShows = await Show.find({
    theatre: theatreId,
    screenName: String(screenName).trim(),
    date,
    status: { $ne: 'cancelled' }
  })
    .populate('movie', 'title duration')
    .lean();

  for (const existing of existingShows) {
    if (excludeShowId && existing._id.toString() === excludeShowId.toString()) {
      continue;
    }
    const existingDur = Math.max(Number(existing.movie?.duration) || 120, 1);
    const existingEnd = existing.startMinutes + existingDur + CLEANING_GAP_MINUTES;

    if (intervalsOverlap(startMinutes, newEnd, existing.startMinutes, existingEnd)) {
      const err = new Error(
        `Screen conflict on ${screenName} (${date}): overlaps with "${
          existing.movie?.title || 'Another movie'
        }" at ${existing.showtime} (${existingDur}m + ${CLEANING_GAP_MINUTES}m cleaning gap until ${formatMinutesTo12h(
          existingEnd
        )}).`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  // Also check confirmed legacy bookings on that same screen/date that don't yet have a Show doc
  const legacyBookings = await Booking.find({
    theatreRef: theatreId,
    showDate: date,
    status: 'confirmed',
    show: null
  })
    .populate('movie', 'title duration')
    .lean();

  const managedKeySet = new Set(
    existingShows.map((s) => `${s.movie?._id?.toString()}|${s.showtime}`)
  );

  for (const lb of legacyBookings) {
    const lbScreen = String(lb.screenName || screenName).trim();
    if (lbScreen.toLowerCase() !== String(screenName).trim().toLowerCase()) continue;
    const lbTime = normalizeShowtime(lb.showtime);
    if (managedKeySet.has(`${lb.movie?._id?.toString()}|${lbTime}`)) continue;

    const lbStart = parseTimeToMinutes(lbTime);
    if (lbStart === null) continue;
    const lbDur = Math.max(Number(lb.movie?.duration) || 120, 1);
    const lbEnd = lbStart + lbDur + CLEANING_GAP_MINUTES;

    if (intervalsOverlap(startMinutes, newEnd, lbStart, lbEnd)) {
      const err = new Error(
        `Screen conflict on ${screenName} (${date}): overlaps with booked "${
          lb.movie?.title || 'Movie'
        }" at ${lbTime} (${lbDur}m + ${CLEANING_GAP_MINUTES}m cleaning gap until ${formatMinutesTo12h(
          lbEnd
        )}).`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  return { newEnd };
};

// Find an existing Show doc or materialize one from legacy Movie.theatres slot
const findOrMaterializeShow = async ({
  showId,
  movieId,
  theatreId,
  screenName,
  date,
  showtime,
  userId
}) => {
  if (showId) {
    const found = await Show.findById(showId);
    if (found) return found;
  }

  const normalizedTime = normalizeShowtime(showtime);
  const cleanScreen = screenName ? String(screenName).trim() : '';

  const query = {
    movie: movieId,
    theatre: theatreId,
    date,
    showtime: normalizedTime
  };
  if (cleanScreen) query.screenName = cleanScreen;

  let show = await Show.findOne(query);
  if (!show && cleanScreen) {
    show = await Show.findOne({
      movie: movieId,
      theatre: theatreId,
      date,
      showtime: normalizedTime
    });
  }
  if (show) return show;

  const [movie, theatre] = await Promise.all([
    Movie.findById(movieId).select('duration').lean(),
    Theatre.findById(theatreId).select('screenName').lean()
  ]);

  if (!movie || !theatre) {
    const err = new Error('Movie or theatre not found');
    err.statusCode = 404;
    throw err;
  }

  const startMinutes = parseTimeToMinutes(normalizedTime);
  if (startMinutes === null) {
    const err = new Error(`Invalid showtime format '${showtime}'`);
    err.statusCode = 400;
    throw err;
  }

  const dur = Math.max(Number(movie.duration) || 120, 1);
  return await Show.create({
    movie: movie._id,
    theatre: theatre._id,
    screenName: cleanScreen || theatre.screenName,
    date,
    showtime: normalizedTime,
    startMinutes,
    endMinutes: startMinutes + dur + CLEANING_GAP_MINUTES,
    status: 'scheduled',
    createdBy: userId || null
  });
};

const formatShowCardData = ({
  key,
  showId = null,
  status = 'scheduled',
  reason = '',
  previousDate = '',
  previousShowtime = '',
  movie,
  theatre,
  screenName,
  date,
  showtime,
  matchingBookings
}) => {
  const effectiveTheatre = screenName ? { ...theatre, screenName } : theatre;
  const sectionMap = new Map(
    (theatre.sections || []).map((sec) => [
      sec.name,
      {
        name: sec.name,
        type: sec.type,
        capacity: sec.rows * sec.seatsPerRow * (sec.type === 'couple' ? 2 : 1),
        sold: 0,
        remaining: sec.rows * sec.seatsPerRow * (sec.type === 'couple' ? 2 : 1)
      }
    ])
  );

  let seatsSold = 0;
  let revenue = 0;
  const bookedSeats = [];

  for (const b of matchingBookings) {
    revenue += Number(b.totalAmount) || 0;
    const count = Number(b.seatsCount) || (b.seats ? b.seats.length : 0);
    seatsSold += count;

    if (Array.isArray(b.seatDetails) && b.seatDetails.length > 0) {
      for (const sd of b.seatDetails) {
        bookedSeats.push({
          seat: sd.seat,
          section: sd.section,
          format: b.format,
          bookingId: b.bookingId || b._id,
          userName: b.user?.name || 'Guest'
        });
        const secEntry = sectionMap.get(sd.section);
        if (secEntry) {
          secEntry.sold += Number(sd.seatCount) || 1;
          secEntry.remaining = Math.max(secEntry.capacity - secEntry.sold, 0);
        }
      }
    } else {
      for (const seatCode of b.seats || []) {
        bookedSeats.push({
          seat: seatCode,
          section: 'General',
          format: b.format,
          bookingId: b.bookingId || b._id,
          userName: b.user?.name || 'Guest'
        });
      }
    }
  }

  const capacity = theatre.totalCapacity || 200;
  const seatsRemaining = Math.max(capacity - seatsSold, 0);
  const occupancyPercent = capacity > 0 ? Math.min(Math.round((seatsSold / capacity) * 100), 100) : 0;
  const startMins = parseTimeToMinutes(showtime) ?? 0;
  const durationMins = Math.max(Number(movie.duration) || 120, 1);
  const endWithGap = startMins + durationMins + CLEANING_GAP_MINUTES;
  const isEnded = status !== 'cancelled' && computeShowEnded(date, startMins, durationMins);
  const displayStatus = status === 'cancelled' ? 'cancelled' : isEnded ? 'ended' : status;

  return {
    key,
    showId,
    status,
    isEnded,
    displayStatus,
    startMinutes: startMins,
    endWithGap,
    reason,
    previousDate,
    previousShowtime,
    screenName: effectiveTheatre.screenName,
    movie: {
      _id: movie._id,
      title: movie.title,
      posterUrl: movie.posterUrl,
      bannerUrl: movie.bannerUrl || '',
      language: movie.language,
      duration: movie.duration,
      description: movie.description || '',
      categories: movie.categories || [],
      certificate: movie.certificate || '',
      formats: movie.formats || ['2D'],
      status: movie.status || 'now_showing',
      theatres: movie.theatres || []
    },
    theatre: effectiveTheatre,
    date,
    showtime,
    capacity,
    seatsSold,
    seatsRemaining,
    occupancyPercent,
    revenue,
    sectionCounts: Array.from(sectionMap.values()),
    bookedSeats
  };
};

// @desc    Get all theatres
// @route   GET /api/theatres
// @access  Public
export const getTheatres = async (req, res, next) => {
  try {
    const { search = '', city = '', activeOnly } = req.query;
    const filter = {};

    if (activeOnly === 'true') filter.isActive = true;
    if (city && city.trim()) filter.city = { $regex: city.trim(), $options: 'i' };

    if (search && search.trim()) {
      const term = search.trim();
      filter.$or = [
        { name: { $regex: term, $options: 'i' } },
        { city: { $regex: term, $options: 'i' } },
        { location: { $regex: term, $options: 'i' } },
        { screenName: { $regex: term, $options: 'i' } }
      ];
    }

    const theatres = await Theatre.find(filter).sort({ createdAt: 1 });

    res.json({
      success: true,
      message: 'Theatres retrieved successfully',
      data: theatres
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single theatre by ID
// @route   GET /api/theatres/:id
// @access  Public
export const getTheatreById = async (req, res, next) => {
  try {
    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) {
      res.status(404);
      throw new Error('Theatre not found');
    }

    res.json({
      success: true,
      message: 'Theatre retrieved successfully',
      data: theatre
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new theatre
// @route   POST /api/theatres
// @access  Private/Admin
export const createTheatre = async (req, res, next) => {
  try {
    const { name, city, location, screenName, formats, showtimes, sections, isActive } = req.body;

    if (!Array.isArray(sections) || sections.length === 0) {
      res.status(400);
      throw new Error('At least one seat section is required');
    }

    const cleanShowtimes = Array.isArray(showtimes)
      ? showtimes.map((s) => String(s).trim()).filter(Boolean)
      : ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'];

    const theatre = await Theatre.create({
      name,
      city,
      location,
      screenName,
      formats,
      showtimes: cleanShowtimes.length > 0 ? cleanShowtimes : ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'],
      sections,
      isActive: isActive !== undefined ? Boolean(isActive) : true
    });

    res.status(201).json({
      success: true,
      message: 'Theatre created successfully',
      data: theatre
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a theatre (does not alter existing booked tickets)
// @route   PUT /api/theatres/:id
// @access  Private/Admin
export const updateTheatre = async (req, res, next) => {
  try {
    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) {
      res.status(404);
      throw new Error('Theatre not found');
    }

    const fields = ['name', 'city', 'location', 'screenName'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) theatre[f] = req.body[f];
    });

    if (req.body.formats !== undefined) theatre.formats = req.body.formats;
    if (req.body.showtimes !== undefined) {
      const clean = Array.isArray(req.body.showtimes)
        ? req.body.showtimes.map((s) => String(s).trim()).filter(Boolean)
        : [];
      if (clean.length > 0) theatre.showtimes = clean;
    }
    if (req.body.sections !== undefined) {
      if (!Array.isArray(req.body.sections) || req.body.sections.length === 0) {
        res.status(400);
        throw new Error('At least one seat section is required');
      }
      theatre.sections = req.body.sections;
    }
    if (req.body.isActive !== undefined) theatre.isActive = Boolean(req.body.isActive);

    const updated = await theatre.save();

    res.json({
      success: true,
      message: 'Theatre updated successfully',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a theatre (blocked if upcoming confirmed bookings exist)
// @route   DELETE /api/theatres/:id
// @access  Private/Admin
export const deleteTheatre = async (req, res, next) => {
  try {
    const theatre = await Theatre.findById(req.params.id);
    if (!theatre) {
      res.status(404);
      throw new Error('Theatre not found');
    }

    const todayStr = getTodayLocalStr();
    const upcomingCount = await Booking.countDocuments({
      theatreRef: theatre._id,
      status: 'confirmed',
      showDate: { $gte: todayStr }
    });

    if (upcomingCount > 0) {
      res.status(400);
      throw new Error(
        `Cannot delete theatre: ${upcomingCount} upcoming confirmed booking(s) exist for this theatre.`
      );
    }

    // Remove this theatre from any movie schedules
    await Movie.updateMany(
      { 'theatres.theatre': theatre._id },
      { $pull: { theatres: { theatre: theatre._id } } }
    );
    await SeatReservation.deleteMany({ theatreRef: theatre._id });
    await CancelledShow.deleteMany({ theatre: theatre._id });
    await theatre.deleteOne();

    res.json({
      success: true,
      message: 'Theatre deleted successfully',
      data: { _id: theatre._id }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Admin Theatre Dashboard: screen-filtered shows, Ended status, conflict detection, and KPIs
// @route   GET /api/theatres/dashboard
// @access  Private/Admin
export const getTheatreDashboard = async (req, res, next) => {
  try {
    const { theatreId = '', screenName = '', date = getTodayLocalStr() } = req.query;

    const allTheatres = await Theatre.find().sort({ createdAt: 1 }).lean();
    const allTheatreIds = allTheatres.map((t) => t._id);
    const allShowScreens =
      allTheatreIds.length > 0
        ? await Show.find({ theatre: { $in: allTheatreIds } }).select('theatre screenName').lean()
        : [];

    const screensByTheatre = {};
    for (const t of allTheatres) {
      const set = new Set(
        [...(Array.isArray(t.screens) ? t.screens : []), t.screenName].filter(Boolean)
      );
      screensByTheatre[t._id.toString()] = Array.from(set);
    }
    for (const s of allShowScreens) {
      const tid = s.theatre?.toString();
      if (!tid || !s.screenName) continue;
      if (!screensByTheatre[tid]) screensByTheatre[tid] = [];
      if (!screensByTheatre[tid].includes(s.screenName)) {
        screensByTheatre[tid].push(s.screenName);
      }
    }

    const theatres = theatreId
      ? allTheatres.filter((t) => t._id.toString() === String(theatreId))
      : allTheatres;

    if (theatres.length === 0) {
      return res.json({
        success: true,
        message: 'Theatre dashboard retrieved',
        data: {
          date,
          shows: [],
          conflicts: [],
          screensByTheatre,
          summary: { totalShows: 0, totalSeatsSold: 0, totalRevenue: 0 }
        }
      });
    }

    const theatreIds = theatres.map((t) => t._id);
    const theatreMap = new Map(theatres.map((t) => [t._id.toString(), t]));

    const [movies, bookings, cancelledShows, managedShowsOnDate, movedFromDateShows] = await Promise.all([
      Movie.find({ 'theatres.theatre': { $in: theatreIds } })
        .select(DASHBOARD_MOVIE_SELECT)
        .populate(DASHBOARD_MOVIE_POPULATE)
        .lean(),
      Booking.find({
        theatreRef: { $in: theatreIds },
        showDate: date,
        status: 'confirmed'
      })
        .select('movie theatreRef show showtime screenName format seats seatsCount seatDetails totalAmount bookingId user')
        .populate('user', 'name email')
        .lean(),
      CancelledShow.find({
        theatre: { $in: theatreIds },
        date
      })
        .select('movie theatre showtime')
        .lean(),
      Show.find({
        theatre: { $in: theatreIds },
        date
      })
        .populate({
          path: 'movie',
          select: DASHBOARD_MOVIE_SELECT,
          populate: DASHBOARD_MOVIE_POPULATE
        })
        .lean(),
      Show.find({
        theatre: { $in: theatreIds },
        previousDate: date
      })
        .select('movie originalMovie theatre previousShowtime')
        .lean()
    ]);

    const cancelledKeys = new Set(
      cancelledShows.map(
        (c) => `${c.movie.toString()}|${c.theatre.toString()}|${c.showtime}`
      )
    );

    const suppressedLegacyKeys = new Set();
    for (const ms of managedShowsOnDate) {
      if (!ms.movie?._id) continue;
      suppressedLegacyKeys.add(`${ms.movie._id.toString()}|${ms.theatre.toString()}|${ms.showtime}`);
      if (ms.originalMovie) {
        suppressedLegacyKeys.add(`${ms.originalMovie.toString()}|${ms.theatre.toString()}|${ms.showtime}`);
      }
      if (ms.previousDate === date && ms.previousShowtime) {
        suppressedLegacyKeys.add(`${ms.movie._id.toString()}|${ms.theatre.toString()}|${ms.previousShowtime}`);
        if (ms.originalMovie) {
          suppressedLegacyKeys.add(`${ms.originalMovie.toString()}|${ms.theatre.toString()}|${ms.previousShowtime}`);
        }
      }
    }
    for (const mv of movedFromDateShows) {
      if (mv.previousShowtime) {
        suppressedLegacyKeys.add(`${mv.movie.toString()}|${mv.theatre.toString()}|${mv.previousShowtime}`);
        if (mv.originalMovie) {
          suppressedLegacyKeys.add(`${mv.originalMovie.toString()}|${mv.theatre.toString()}|${mv.previousShowtime}`);
        }
      }
    }

    const screenIntervals = new Map();
    const registerInterval = (tid, scr, startMins, endMins) => {
      const k = `${tid}|${String(scr).trim().toLowerCase()}`;
      if (!screenIntervals.has(k)) screenIntervals.set(k, []);
      screenIntervals.get(k).push({ startMins, endMins });
    };
    const hasIntervalOverlap = (tid, scr, startMins, endMins) => {
      const k = `${tid}|${String(scr).trim().toLowerCase()}`;
      const list = screenIntervals.get(k) || [];
      return list.some((it) => intervalsOverlap(startMins, endMins, it.startMins, it.endMins));
    };

    const allCards = [];

    // 1) Explicit managed Show documents for this date
    for (const ms of managedShowsOnDate) {
      if (!ms.movie) continue;
      const tIdStr = ms.theatre.toString();
      const theatre = theatreMap.get(tIdStr);
      if (!theatre) continue;

      const effectiveScreen = ms.screenName || theatre.screenName;
      const matchingBookings = bookings.filter((b) => {
        if (b.show && b.show.toString() === ms._id.toString()) return true;
        return (
          b.movie.toString() === ms.movie._id.toString() &&
          b.theatreRef?.toString() === tIdStr &&
          b.showtime === ms.showtime &&
          (!b.screenName || b.screenName === effectiveScreen)
        );
      });

      const card = formatShowCardData({
        key: `show-${ms._id}`,
        showId: ms._id,
        status: ms.status,
        reason: ms.reason || '',
        previousDate: ms.previousDate || '',
        previousShowtime: ms.previousShowtime || '',
        movie: ms.movie,
        theatre,
        screenName: effectiveScreen,
        date: ms.date,
        showtime: ms.showtime,
        matchingBookings
      });

      if (ms.status !== 'cancelled') {
        registerInterval(tIdStr, effectiveScreen, card.startMinutes, card.endWithGap);
      }
      if (!ms.isHidden) {
        allCards.push(card);
      }
    }

    // 2) Legacy Movie.theatres slots: prioritize booked shows (never drop/move booked shows), then fit non-overlapping unbooked shows
    const bookedLegacyCandidates = [];
    const unbookedLegacyCandidates = [];

    for (const movie of movies) {
      for (const assignment of movie.theatres || []) {
        const tIdStr = assignment.theatre?._id
          ? assignment.theatre._id.toString()
          : assignment.theatre?.toString();
        const theatre = tIdStr ? theatreMap.get(tIdStr) : null;
        if (!theatre) continue;

        const times =
          Array.isArray(assignment.showtimes) && assignment.showtimes.length > 0
            ? assignment.showtimes
            : theatre.showtimes;

        for (const showtime of times) {
          const normTime = normalizeShowtime(showtime);
          const tupleKey = `${movie._id.toString()}|${tIdStr}|${normTime}`;
          if (cancelledKeys.has(tupleKey) || suppressedLegacyKeys.has(tupleKey)) {
            continue;
          }
          const matchingBookings = bookings.filter(
            (b) =>
              b.movie.toString() === movie._id.toString() &&
              b.theatreRef?.toString() === tIdStr &&
              normalizeShowtime(b.showtime) === normTime
          );
          const card = formatShowCardData({
            key: `${movie._id}-${tIdStr}-${normTime}`,
            showId: null,
            status: 'scheduled',
            reason: '',
            movie,
            theatre,
            screenName: theatre.screenName,
            date,
            showtime: normTime,
            matchingBookings
          });

          if (matchingBookings.length > 0) {
            bookedLegacyCandidates.push(card);
          } else {
            unbookedLegacyCandidates.push(card);
          }
        }
      }
    }

    // Always keep every booked legacy show intact and reserve its screen interval
    for (const card of bookedLegacyCandidates) {
      registerInterval(card.theatre._id.toString(), card.screenName, card.startMinutes, card.endWithGap);
      allCards.push(card);
    }

    // Only keep unbooked legacy slots that do not overlap any managed or booked show on the same screen
    for (const card of unbookedLegacyCandidates) {
      const tid = card.theatre._id.toString();
      if (!hasIntervalOverlap(tid, card.screenName, card.startMinutes, card.endWithGap)) {
        registerInterval(tid, card.screenName, card.startMinutes, card.endWithGap);
        allCards.push(card);
      }
    }

    // Filter by selected screen if provided
    const targetScreen = String(screenName || '').trim().toLowerCase();
    const visibleShows = targetScreen
      ? allCards.filter((s) => String(s.screenName || '').trim().toLowerCase() === targetScreen)
      : allCards;

    visibleShows.sort((a, b) => a.startMinutes - b.startMinutes);

    // Detect any existing overlapping active shows on the same screen (e.g. booked legacy conflicts)
    const conflicts = [];
    const groupedByScreen = new Map();
    for (const s of visibleShows) {
      if (s.status === 'cancelled') continue;
      const gKey = `${s.theatre._id.toString()}|${String(s.screenName || '').trim().toLowerCase()}`;
      if (!groupedByScreen.has(gKey)) groupedByScreen.set(gKey, []);
      groupedByScreen.get(gKey).push(s);
    }

    for (const screenShows of groupedByScreen.values()) {
      for (let i = 0; i < screenShows.length; i += 1) {
        for (let j = i + 1; j < screenShows.length; j += 1) {
          const a = screenShows[i];
          const b = screenShows[j];
          if (intervalsOverlap(a.startMinutes, a.endWithGap, b.startMinutes, b.endWithGap)) {
            conflicts.push({
              key: `${a.key}|${b.key}`,
              theatreId: a.theatre._id,
              theatreName: `${a.theatre.name}, ${a.theatre.city}`,
              screenName: a.screenName,
              date,
              showA: {
                title: a.movie.title,
                showtime: a.showtime,
                endsAt: formatMinutesTo12h(a.endWithGap),
                seatsSold: a.seatsSold
              },
              showB: {
                title: b.movie.title,
                showtime: b.showtime,
                endsAt: formatMinutesTo12h(b.endWithGap),
                seatsSold: b.seatsSold
              }
            });
          }
        }
      }
    }

    const activeShowsCount = visibleShows.filter((s) => s.status !== 'cancelled').length;
    const totalSeatsSold = visibleShows.reduce((sum, s) => sum + s.seatsSold, 0);
    const totalRevenue = visibleShows.reduce((sum, s) => sum + s.revenue, 0);

    res.json({
      success: true,
      message: 'Theatre dashboard retrieved successfully',
      data: {
        date,
        shows: visibleShows,
        conflicts,
        screensByTheatre,
        summary: {
          totalShows: activeShowsCount,
          totalSeatsSold,
          totalRevenue
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add multiple shows across a date range on a screen (blocks overlaps with 20m cleaning gap)
// @route   POST /api/theatres/dashboard/shows
// @access  Private/Admin
export const addDashboardShows = async (req, res, next) => {
  try {
    const { movieId, theatreId, screenName, startDate, endDate, showtimes } = req.body;

    if (!movieId || !theatreId || !startDate) {
      res.status(400);
      throw new Error('movieId, theatreId, and startDate are required');
    }

    const [movie, theatre] = await Promise.all([
      Movie.findById(movieId).select('title duration'),
      Theatre.findById(theatreId).select('name screenName')
    ]);

    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }
    if (!theatre) {
      res.status(404);
      throw new Error('Theatre not found');
    }

    const targetScreen = String(screenName || theatre.screenName || '').trim();
    if (!targetScreen) {
      res.status(400);
      throw new Error('Screen name is required');
    }

    const dates = expandDateRange(startDate, endDate || startDate);
    if (dates.length === 0) {
      res.status(400);
      throw new Error('Invalid date range. Ensure end date is on or after start date.');
    }

    const rawTimings = Array.isArray(showtimes)
      ? showtimes
      : String(showtimes || '')
          .split(',')
          .map((s) => s.trim());

    const cleanTimings = [...new Set(rawTimings.map((t) => normalizeShowtime(t)).filter(Boolean))];
    if (cleanTimings.length === 0) {
      res.status(400);
      throw new Error('At least one valid show timing is required');
    }

    const duration = Math.max(Number(movie.duration) || 120, 1);
    const parsedSlots = [];
    for (const timeStr of cleanTimings) {
      const startMinutes = parseTimeToMinutes(timeStr);
      if (startMinutes === null) {
        res.status(400);
        throw new Error(`Invalid show timing '${timeStr}'. Use format like 10:30 AM or 14:15.`);
      }
      parsedSlots.push({
        showtime: timeStr,
        startMinutes,
        endMinutes: startMinutes + duration + CLEANING_GAP_MINUTES
      });
    }

    // Validate no self-overlap within the requested timings themselves
    parsedSlots.sort((a, b) => a.startMinutes - b.startMinutes);
    for (let i = 1; i < parsedSlots.length; i += 1) {
      const prev = parsedSlots[i - 1];
      const curr = parsedSlots[i];
      if (intervalsOverlap(prev.startMinutes, prev.endMinutes, curr.startMinutes, curr.endMinutes)) {
        res.status(400);
        throw new Error(
          `Selected timings overlap on ${targetScreen}: ${prev.showtime} needs ${duration}m + ${CLEANING_GAP_MINUTES}m cleaning gap until ${formatMinutesTo12h(
            prev.endMinutes
          )}, conflicting with ${curr.showtime}.`
        );
      }
    }

    // Validate against existing shows in MongoDB for every date in range
    const toCreate = [];
    for (const d of dates) {
      for (const slot of parsedSlots) {
        try {
          await assertNoScreenOverlap({
            theatreId: theatre._id,
            screenName: targetScreen,
            date: d,
            startMinutes: slot.startMinutes,
            duration
          });
        } catch (conflictErr) {
          res.status(conflictErr.statusCode || 400);
          throw conflictErr;
        }
        toCreate.push({
          movie: movie._id,
          theatre: theatre._id,
          screenName: targetScreen,
          date: d,
          showtime: slot.showtime,
          startMinutes: slot.startMinutes,
          endMinutes: slot.endMinutes,
          status: 'scheduled',
          createdBy: req.user._id
        });
      }
    }

    const created = await Show.insertMany(toCreate);
    await ensureMovieHasTheatre(movie._id, theatre._id, cleanTimings);

    res.status(201).json({
      success: true,
      message: `Added ${created.length} show(s) successfully`,
      data: created
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Edit a show's date and/or time (blocks screen overlaps & notifies booked users)
// @route   PUT /api/theatres/dashboard/shows/edit-time
// @access  Private/Admin
export const editDashboardShowTime = async (req, res, next) => {
  try {
    const {
      showId,
      movieId,
      theatreId,
      screenName,
      date,
      showtime,
      newDate,
      newShowtime,
      reason = ''
    } = req.body;

    if (!newDate || !newShowtime) {
      res.status(400);
      throw new Error('New date and new showtime are required');
    }

    const normalizedNewTime = normalizeShowtime(newShowtime);
    const newStart = parseTimeToMinutes(normalizedNewTime);
    if (newStart === null) {
      res.status(400);
      throw new Error(`Invalid new showtime '${newShowtime}'. Use format like 06:30 PM.`);
    }

    const show = await findOrMaterializeShow({
      showId,
      movieId,
      theatreId,
      screenName,
      date,
      showtime,
      userId: req.user._id
    });

    if (show.status === 'cancelled') {
      res.status(400);
      throw new Error('Cancelled shows cannot be rescheduled');
    }

    const movie = await Movie.findById(show.movie).select('title duration').lean();
    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }

    if (computeShowEnded(show.date, show.startMinutes, movie.duration)) {
      res.status(400);
      throw new Error('Cannot reschedule a show that has already ended');
    }

    const oldDate = show.date;
    const oldTime = show.showtime;
    if (oldDate === newDate && oldTime === normalizedNewTime) {
      res.status(400);
      throw new Error('New date and time must differ from the current schedule');
    }

    const duration = Math.max(Number(movie.duration) || 120, 1);
    try {
      await assertNoScreenOverlap({
        theatreId: show.theatre,
        screenName: show.screenName,
        date: newDate,
        startMinutes: newStart,
        duration,
        excludeShowId: show._id
      });
    } catch (conflictErr) {
      res.status(conflictErr.statusCode || 400);
      throw conflictErr;
    }

    const cleanReason = String(reason || '').trim();
    show.previousDate = oldDate;
    show.previousShowtime = oldTime;
    show.date = newDate;
    show.showtime = normalizedNewTime;
    show.startMinutes = newStart;
    show.endMinutes = newStart + duration + CLEANING_GAP_MINUTES;
    show.status = 'rescheduled';
    show.reason = cleanReason || `Rescheduled from ${oldDate} (${oldTime}) to ${newDate} (${normalizedNewTime})`;
    await show.save();

    // Update active SeatReservations so existing booked seats stay locked at the new slot
    await SeatReservation.updateMany(
      {
        movie: show.movie,
        theatreRef: show.theatre,
        showDate: oldDate,
        showtime: oldTime
      },
      {
        $set: {
          showDate: newDate,
          showtime: normalizedNewTime
        }
      }
    );

    // Notify existing confirmed ticket holders in My Tickets (Accept / Cancel & Refund)
    const noticeMsg = `Showtime for "${movie.title}" changed from ${oldDate} at ${oldTime} to ${newDate} at ${normalizedNewTime}.${
      cleanReason ? ` Reason: ${cleanReason}` : ''
    }`;

    const matchingBookings = await Booking.find({
      status: 'confirmed',
      $or: [
        { show: show._id },
        { movie: show.movie, theatreRef: show.theatre, showDate: oldDate, showtime: oldTime }
      ]
    }).select('_id showDate showtime previousShowDate previousShowtime');

    await Promise.all(
      matchingBookings.map((b) =>
        Booking.updateOne(
          { _id: b._id, status: 'confirmed' },
          {
            $set: {
              show: show._id,
              previousShowDate: b.previousShowDate || b.showDate,
              previousShowtime: b.previousShowtime || b.showtime,
              showDate: newDate,
              showtime: normalizedNewTime,
              scheduleNoticeStatus: 'pending',
              scheduleNoticeType: 'rescheduled',
              scheduleNoticeMessage: noticeMsg
            }
          }
        )
      )
    );

    res.json({
      success: true,
      message: `Show rescheduled to ${newDate} at ${normalizedNewTime}`,
      data: {
        show,
        notifiedBookings: matchingBookings.length
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Replace the movie running in an existing show slot (checks overlap with new movie duration + 20m gap)
// @route   PUT /api/theatres/dashboard/shows/replace-movie
// @access  Private/Admin
export const replaceDashboardShowMovie = async (req, res, next) => {
  try {
    const {
      showId,
      movieId,
      theatreId,
      screenName,
      date,
      showtime,
      newMovieId,
      reason = ''
    } = req.body;

    if (!newMovieId) {
      res.status(400);
      throw new Error('Replacement movie is required');
    }

    const show = await findOrMaterializeShow({
      showId,
      movieId,
      theatreId,
      screenName,
      date,
      showtime,
      userId: req.user._id
    });

    if (show.status === 'cancelled') {
      res.status(400);
      throw new Error('Cannot replace movie on a cancelled show');
    }

    if (show.movie.toString() === String(newMovieId)) {
      res.status(400);
      throw new Error('Select a different movie to replace the current show');
    }

    const [oldMovie, newMovie] = await Promise.all([
      Movie.findById(show.movie).select('title duration').lean(),
      Movie.findById(newMovieId).select('title duration').lean()
    ]);

    if (!newMovie) {
      res.status(404);
      throw new Error('Replacement movie not found');
    }

    if (computeShowEnded(show.date, show.startMinutes, oldMovie?.duration)) {
      res.status(400);
      throw new Error('Cannot replace movie on a show that has already ended');
    }

    const newDuration = Math.max(Number(newMovie.duration) || 120, 1);
    try {
      await assertNoScreenOverlap({
        theatreId: show.theatre,
        screenName: show.screenName,
        date: show.date,
        startMinutes: show.startMinutes,
        duration: newDuration,
        excludeShowId: show._id
      });
    } catch (conflictErr) {
      res.status(conflictErr.statusCode || 400);
      throw conflictErr;
    }

    const oldMovieId = show.movie;
    const oldTitle = oldMovie?.title || 'Previous Movie';
    const cleanReason = String(reason || '').trim();

    if (!show.originalMovie) {
      show.originalMovie = oldMovieId;
    }
    show.movie = newMovie._id;
    show.endMinutes = show.startMinutes + newDuration + CLEANING_GAP_MINUTES;
    show.status = 'replaced';
    show.reason = cleanReason || `Movie changed from "${oldTitle}" to "${newMovie.title}"`;
    await show.save();

    await ensureMovieHasTheatre(newMovie._id, show.theatre, [show.showtime]);

    // Transfer locked seats on this slot to the replacement movie
    await SeatReservation.updateMany(
      {
        movie: oldMovieId,
        theatreRef: show.theatre,
        showDate: show.date,
        showtime: show.showtime
      },
      { $set: { movie: newMovie._id } }
    );

    const noticeMsg = `Movie updated from "${oldTitle}" to "${newMovie.title}" for your ${show.date} at ${show.showtime} show.${
      cleanReason ? ` Reason: ${cleanReason}` : ''
    }`;

    const matchingBookings = await Booking.find({
      status: 'confirmed',
      $or: [
        { show: show._id },
        { movie: oldMovieId, theatreRef: show.theatre, showDate: show.date, showtime: show.showtime }
      ]
    }).select('_id previousMovieTitle');

    await Promise.all(
      matchingBookings.map((b) =>
        Booking.updateOne(
          { _id: b._id, status: 'confirmed' },
          {
            $set: {
              show: show._id,
              previousMovieTitle: b.previousMovieTitle || oldTitle,
              movie: newMovie._id,
              scheduleNoticeStatus: 'pending',
              scheduleNoticeType: 'replaced',
              scheduleNoticeMessage: noticeMsg
            }
          }
        )
      )
    );

    res.json({
      success: true,
      message: `Show replaced with "${newMovie.title}"`,
      data: {
        show,
        notifiedBookings: matchingBookings.length
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel a show with required reason; cancels confirmed bookings & refunds full amount to wallets
// @route   POST /api/theatres/dashboard/shows/cancel
// @access  Private/Admin
export const cancelDashboardShow = async (req, res, next) => {
  try {
    const { showId, movieId, theatreId, screenName, date, showtime, reason } = req.body;

    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      res.status(400);
      throw new Error('A cancellation reason is required');
    }

    const show = await findOrMaterializeShow({
      showId,
      movieId,
      theatreId,
      screenName,
      date,
      showtime,
      userId: req.user._id
    });

    if (show.status === 'cancelled') {
      res.status(400);
      throw new Error('Show is already cancelled');
    }

    const movie = await Movie.findById(show.movie).select('title duration').lean();
    if (computeShowEnded(show.date, show.startMinutes, movie?.duration)) {
      res.status(400);
      throw new Error('Cannot cancel a show that has already ended');
    }

    show.status = 'cancelled';
    show.reason = cleanReason;
    await show.save();

    await CancelledShow.findOneAndUpdate(
      { movie: show.movie, theatre: show.theatre, date: show.date, showtime: show.showtime },
      { movie: show.movie, theatre: show.theatre, date: show.date, showtime: show.showtime, cancelledBy: req.user._id },
      { upsert: true, new: true }
    );

    // Find all confirmed bookings for this show and refund each atomically to user wallet
    const matchingBookings = await Booking.find({
      status: 'confirmed',
      $or: [
        { show: show._id },
        {
          movie: show.movie,
          theatreRef: show.theatre,
          showDate: show.date,
          showtime: show.showtime
        }
      ]
    }).select('_id');

    let refundedCount = 0;
    const refundReason = `Show cancelled (${movie?.title || 'Movie'} • ${show.date} ${show.showtime}): ${cleanReason}`;
    for (const b of matchingBookings) {
      const result = await refundBookingToWallet(b._id, refundReason);
      if (result.status === 'refunded') {
        refundedCount += 1;
      }
    }

    res.json({
      success: true,
      message:
        refundedCount > 0
          ? `Show cancelled and ${refundedCount} booking(s) refunded to user wallets`
          : 'Show cancelled successfully',
      data: {
        show,
        refundedCount
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a show ONLY if it has zero bookings (strictly blocks deleting booked shows)
// @route   DELETE /api/theatres/dashboard/shows/:id
// @access  Private/Admin
export const deleteDashboardShow = async (req, res, next) => {
  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      res.status(404);
      throw new Error('Show not found');
    }

    const bookingsCount = await Booking.countDocuments({
      $or: [
        { show: show._id },
        {
          movie: show.movie,
          theatreRef: show.theatre,
          showDate: show.date,
          showtime: show.showtime
        }
      ]
    });

    if (bookingsCount > 0) {
      res.status(400);
      throw new Error('Cannot delete a show that has bookings');
    }

    await show.deleteOne();
    res.json({
      success: true,
      message: 'Show deleted successfully',
      data: { _id: show._id }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Soft-remove an Ended or Cancelled show from Admin Theatre Dashboard (preserves bookings & revenue)
// @route   POST /api/theatres/dashboard/shows/hide
// @access  Private/Admin
export const hideDashboardShow = async (req, res, next) => {
  try {
    const { showId, movieId, theatreId, screenName, date, showtime } = req.body;

    const show = await findOrMaterializeShow({
      showId,
      movieId,
      theatreId,
      screenName,
      date,
      showtime,
      userId: req.user._id
    });

    const movie = await Movie.findById(show.movie).select('duration').lean();
    const isEnded = computeShowEnded(show.date, show.startMinutes, movie?.duration);

    if (show.status !== 'cancelled' && !isEnded) {
      res.status(400);
      throw new Error('Only ended or cancelled shows can be removed from the dashboard');
    }

    show.isHidden = true;
    show.hiddenAt = new Date();
    await show.save();

    res.json({
      success: true,
      message: 'Show hidden from dashboard (bookings and revenue records preserved)',
      data: { _id: show._id, isHidden: true }
    });
  } catch (error) {
    next(error);
  }
};

// Legacy alias kept safe if called: never removes a show that has any confirmed bookings
export const removeDashboardShow = async (req, res, next) => {
  try {
    const { movieId, theatreId, date, showtime } = req.body;

    if (!movieId || !theatreId || !date || !showtime) {
      res.status(400);
      throw new Error('movieId, theatreId, date, and showtime are required');
    }

    const soldBookingsCount = await Booking.countDocuments({
      movie: movieId,
      theatreRef: theatreId,
      showDate: date,
      showtime,
      status: 'confirmed'
    });

    if (soldBookingsCount > 0) {
      res.status(400);
      throw new Error('Cannot remove: tickets already sold');
    }

    const cancelled = await CancelledShow.findOneAndUpdate(
      { movie: movieId, theatre: theatreId, date, showtime },
      { movie: movieId, theatre: theatreId, date, showtime, cancelledBy: req.user._id },
      { upsert: true, new: true }
    );

    res.json({
      success: true,
      message: 'Show removed successfully',
      data: cancelled
    });
  } catch (error) {
    next(error);
  }
};
