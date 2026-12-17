import mongoose from 'mongoose';
import Movie from '../models/Movie.js';
import Category from '../models/Category.js';
import Theatre from '../models/Theatre.js';
import Watchlist from '../models/Watchlist.js';
import Review from '../models/Review.js';
import Booking from '../models/Booking.js';
import SeatReservation from '../models/SeatReservation.js';
import CancelledShow from '../models/CancelledShow.js';
import { isValidTrailerUrl } from '../utils/trailerUtils.js';

// Helper to normalize comma-separated or array keywords
const parseKeywords = (keywords) => {
  if (Array.isArray(keywords)) {
    return keywords.map((k) => String(k).trim()).filter(Boolean);
  }
  if (typeof keywords === 'string') {
    return keywords
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
  }
  return [];
};

// Escape special characters for safe case-insensitive partial regex search
const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Helper to normalize cast array (and optional comma-separated actors fallback)
const parseCast = (cast, actors) => {
  const normalized = Array.isArray(cast)
    ? cast
        .filter((member) => member && member.name && String(member.name).trim())
        .map((member) => ({
          name: String(member.name).trim(),
          character: member.character ? String(member.character).trim() : '',
          role: member.role ? String(member.role).trim() : 'Actor'
        }))
    : [];

  if (normalized.length > 0 || !actors) {
    return normalized;
  }

  const actorNames = Array.isArray(actors)
    ? actors
    : String(actors)
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);

  return actorNames.map((name) => ({ name, character: '', role: 'Actor' }));
};

// Helper to validate and normalize theatre assignments with per-theatre showtimes
const parseTheatres = async (rawTheatres) => {
  if (!Array.isArray(rawTheatres) || rawTheatres.length === 0) {
    return [];
  }
  const theatreIds = rawTheatres
    .map((t) => (typeof t === 'string' ? t : t?.theatre?._id || t?.theatre))
    .filter(Boolean);
  const found = await Theatre.find({ _id: { $in: theatreIds } }).select('_id showtimes');
  const foundMap = new Map(found.map((t) => [t._id.toString(), t]));

  const seen = new Set();
  const normalized = [];
  for (const entry of rawTheatres) {
    const id = String(typeof entry === 'string' ? entry : entry?.theatre?._id || entry?.theatre || '');
    const doc = foundMap.get(id);
    if (!doc || seen.has(id)) continue;
    seen.add(id);

    const rawTimes = Array.isArray(entry?.showtimes)
      ? entry.showtimes.map((s) => String(s).trim()).filter(Boolean)
      : [];
    normalized.push({
      theatre: doc._id,
      showtimes: rawTimes.length > 0 ? rawTimes : doc.showtimes
    });
  }
  return normalized;
};

const MOVIE_POPULATE = [
  { path: 'categories', select: 'name slug' },
  {
    path: 'theatres.theatre',
    select: 'name city location screenName formats showtimes sections totalCapacity isActive'
  }
];

// @desc    Get featured, trending, and popular movies for Home Page
// @route   GET /api/movies/home
// @access  Public
export const getHomeMovies = async (req, res, next) => {
  try {
    const [featured, trending, popular, nowShowing, comingSoon] = await Promise.all([
      Movie.find({ isFeatured: true })
        .populate(MOVIE_POPULATE)
        .sort({ createdAt: -1, releaseDate: -1 })
        .limit(10),
      Movie.find({ isTrending: true })
        .populate(MOVIE_POPULATE)
        .sort({ popularityScore: -1, createdAt: -1 })
        .limit(8),
      Movie.find()
        .populate(MOVIE_POPULATE)
        .sort({ popularityScore: -1, rating: -1 })
        .limit(8),
      Movie.find({ status: 'now_showing' })
        .populate(MOVIE_POPULATE)
        .sort({ releaseDate: -1, popularityScore: -1 }),
      Movie.find({ status: 'coming_soon' })
        .populate(MOVIE_POPULATE)
        .sort({ releaseDate: 1 })
    ]);

    res.json({
      success: true,
      message: 'Home movies retrieved successfully',
      data: {
        featured,
        trending,
        popular,
        nowShowing,
        comingSoon
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get personalized movie recommendations based on user interests & watchlist
// @route   GET /api/movies/recommendations
// @access  Private
export const getRecommendedMovies = async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 24);

    // Gather category IDs from user's explicit interests
    const interestCategoryIds = (req.user.interests || []).map((cat) =>
      typeof cat === 'object' ? cat._id.toString() : cat.toString()
    );

    // Gather categories and keywords from user's watchlist movies
    const watchlistItems = await Watchlist.find({ user: req.user._id }).populate(
      'movie',
      'categories keywords'
    );

    const watchedMovieIds = new Set();
    const watchlistCategoryIds = new Set();
    const watchlistKeywords = new Set();

    watchlistItems.forEach((item) => {
      if (item.movie) {
        watchedMovieIds.add(item.movie._id.toString());
        (item.movie.categories || []).forEach((catId) =>
          watchlistCategoryIds.add(catId.toString())
        );
        (item.movie.keywords || []).forEach((kw) =>
          watchlistKeywords.add(kw.toLowerCase())
        );
      }
    });

    const preferredCategoryIds = new Set([...interestCategoryIds, ...watchlistCategoryIds]);

    // Fetch all movies populated with categories and theatres and score them in memory
    const allMovies = await Movie.find()
      .populate(MOVIE_POPULATE)
      .lean();

    const candidates = allMovies.filter((m) => !watchedMovieIds.has(m._id.toString()));
    const pool = candidates.length > 0 ? candidates : allMovies;

    const scored = pool.map((movie) => {
      let score = 0;
      const matchedReasons = [];

      // Weight explicit user interests highest
      const movieCatIds = (movie.categories || []).map((c) => c._id.toString());
      const interestHits = movieCatIds.filter((id) => interestCategoryIds.includes(id));
      if (interestHits.length > 0) {
        score += interestHits.length * 10;
        matchedReasons.push('Matches your favorite genres');
      }

      // Weight categories inferred from watchlist
      const watchlistCatHits = movieCatIds.filter((id) => watchlistCategoryIds.has(id));
      if (watchlistCatHits.length > 0) {
        score += watchlistCatHits.length * 6;
        if (!matchedReasons.includes('Matches your favorite genres')) {
          matchedReasons.push('Similar to your watchlist');
        }
      }

      // Weight keyword overlap from watchlist
      const keywordHits = (movie.keywords || []).filter((kw) =>
        watchlistKeywords.has(kw.toLowerCase())
      );
      if (keywordHits.length > 0) {
        score += keywordHits.length * 4;
      }

      // Fallback quality signal
      score += (movie.rating || 0) * 0.5 + (movie.popularityScore || 0) * 0.02;

      return {
        ...movie,
        recommendationScore: Number(score.toFixed(2)),
        recommendationReason:
          matchedReasons[0] ||
          (preferredCategoryIds.size === 0 ? 'Top rated & popular pick' : 'Highly rated pick')
      };
    });

    scored.sort((a, b) => b.recommendationScore - a.recommendationScore);

    res.json({
      success: true,
      message: 'Recommendations retrieved successfully',
      data: {
        items: scored.slice(0, limit),
        basedOn: {
          interestsCount: interestCategoryIds.length,
          watchlistCount: watchlistItems.length
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Search, filter, sort and paginate movies
// @route   GET /api/movies
// @access  Public
export const getMovies = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 50);
    const {
      search = '',
      category = '',
      keyword = '',
      format = '',
      movieType = '',
      status = '',
      featured,
      trending,
      sort = 'popular'
    } = req.query;

    const filter = {};

    if (status && ['now_showing', 'coming_soon'].includes(status.trim())) {
      filter.status = status.trim();
    }

    if (format && format.trim()) {
      filter.formats = format.trim();
    }

    if (movieType && movieType.trim()) {
      filter.movieType = movieType.trim();
    }

    // Category filter accepts ObjectId or slug
    if (category && category.trim()) {
      const catVal = category.trim();
      if (mongoose.Types.ObjectId.isValid(catVal)) {
        filter.categories = catVal;
      } else {
        const catDoc = await Category.findOne({ slug: catVal.toLowerCase() });
        if (catDoc) {
          filter.categories = catDoc._id;
        } else {
          // Unknown category slug returns empty paginated list
          return res.json({
            success: true,
            message: 'Movies retrieved successfully',
            data: { items: [], total: 0, page, pages: 0 }
          });
        }
      }
    }

    if (keyword && keyword.trim()) {
      filter.keywords = { $regex: escapeRegex(keyword.trim()), $options: 'i' };
    }

    if (featured === 'true') filter.isFeatured = true;
    if (trending === 'true') filter.isTrending = true;

    // Text search matches title, description, director, keywords, cast, or matching category names
    if (search && search.trim()) {
      const term = escapeRegex(search.trim());
      const matchingCats = await Category.find({
        name: { $regex: term, $options: 'i' }
      }).select('_id');
      const matchingCatIds = matchingCats.map((c) => c._id);

      const orConditions = [
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } },
        { director: { $regex: term, $options: 'i' } },
        { keywords: { $regex: term, $options: 'i' } },
        { 'cast.name': { $regex: term, $options: 'i' } }
      ];

      if (matchingCatIds.length > 0) {
        orConditions.push({ categories: { $in: matchingCatIds } });
      }

      filter.$or = orConditions;
    }

    const sortOptions = {
      popular: { popularityScore: -1, rating: -1 },
      rating: { rating: -1, ratingsCount: -1 },
      latest: { releaseDate: -1 },
      oldest: { releaseDate: 1 },
      title: { title: 1 }
    };
    const sortQuery = sortOptions[sort] || sortOptions.popular;

    const [total, items] = await Promise.all([
      Movie.countDocuments(filter),
      Movie.find(filter)
        .populate(MOVIE_POPULATE)
        .sort(sortQuery)
        .skip((page - 1) * limit)
        .limit(limit)
    ]);

    res.json({
      success: true,
      message: 'Movies retrieved successfully',
      data: {
        items,
        total,
        page,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single movie details (plus similar movies)
// @route   GET /api/movies/:id
// @access  Public
export const getMovieById = async (req, res, next) => {
  try {
    const movie = await Movie.findById(req.params.id).populate(MOVIE_POPULATE);

    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }

    const categoryIds = movie.categories.map((c) => c._id);
    const similar = await Movie.find({
      _id: { $ne: movie._id },
      categories: { $in: categoryIds }
    })
      .populate(MOVIE_POPULATE)
      .sort({ rating: -1, popularityScore: -1 })
      .limit(4);

    res.json({
      success: true,
      message: 'Movie retrieved successfully',
      data: {
        ...movie.toObject(),
        similar
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new movie
// @route   POST /api/movies
// @access  Private/Admin
export const createMovie = async (req, res, next) => {
  try {
    const {
      title,
      description,
      categories,
      keywords,
      posterUrl,
      bannerUrl,
      status,
      trailerUrl,
      releaseDate,
      duration,
      language,
      movieType,
      formats,
      showtimes,
      theatres,
      ticketPrice,
      director,
      cast,
      actors,
      rating,
      isFeatured,
      isTrending,
      popularityScore
    } = req.body;

    if (!Array.isArray(categories) || categories.length === 0) {
      res.status(400);
      throw new Error('Please select at least one category');
    }

    const validCategories = await Category.find({ _id: { $in: categories } }).select('_id');
    if (validCategories.length === 0) {
      res.status(400);
      throw new Error('Provided categories are invalid');
    }

    const validTheatres = await parseTheatres(theatres);
    if (validTheatres.length === 0) {
      res.status(400);
      throw new Error('Please assign at least one theatre for this movie');
    }

    if (trailerUrl && !isValidTrailerUrl(trailerUrl)) {
      res.status(400);
      throw new Error('Invalid trailer URL. Provide a valid YouTube link or direct MP4 video URL.');
    }

    const movie = await Movie.create({
      title,
      description,
      categories: validCategories.map((c) => c._id),
      keywords: parseKeywords(keywords),
      posterUrl,
      bannerUrl: bannerUrl || posterUrl,
      status: status || 'now_showing',
      trailerUrl: trailerUrl || '',
      releaseDate,
      duration: Number(duration),
      language: language || 'English',
      movieType: movieType || 'Feature Film',
      formats: Array.isArray(formats) && formats.length > 0 ? formats : ['2D', 'IMAX'],
      showtimes: Array.isArray(showtimes) && showtimes.length > 0 ? showtimes : ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'],
      theatres: validTheatres,
      ticketPrice: ticketPrice !== undefined ? Number(ticketPrice) : 150,
      director: director || '',
      cast: parseCast(cast, actors),
      rating: rating !== undefined ? Number(rating) : 0,
      isFeatured: isFeatured !== undefined ? Boolean(isFeatured) : true,
      isTrending: Boolean(isTrending),
      popularityScore: popularityScore !== undefined ? Number(popularityScore) : 50,
      createdBy: req.user._id
    });

    await movie.populate(MOVIE_POPULATE);

    res.status(201).json({
      success: true,
      message: 'Movie created successfully',
      data: movie
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update an existing movie
// @route   PUT /api/movies/:id
// @access  Private/Admin
export const updateMovie = async (req, res, next) => {
  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }

    if (req.body.trailerUrl !== undefined && req.body.trailerUrl && !isValidTrailerUrl(req.body.trailerUrl)) {
      res.status(400);
      throw new Error('Invalid trailer URL. Provide a valid YouTube link or direct MP4 video URL.');
    }

    const updatableFields = [
      'title',
      'description',
      'posterUrl',
      'bannerUrl',
      'status',
      'trailerUrl',
      'releaseDate',
      'language',
      'movieType',
      'director'
    ];

    updatableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        movie[field] = req.body[field];
      }
    });

    if (req.body.duration !== undefined) movie.duration = Number(req.body.duration);
    if (req.body.ticketPrice !== undefined) movie.ticketPrice = Number(req.body.ticketPrice);
    if (Array.isArray(req.body.formats) && req.body.formats.length > 0) movie.formats = req.body.formats;
    if (Array.isArray(req.body.showtimes) && req.body.showtimes.length > 0) movie.showtimes = req.body.showtimes;
    if (req.body.rating !== undefined) movie.rating = Number(req.body.rating);
    if (req.body.popularityScore !== undefined) movie.popularityScore = Number(req.body.popularityScore);
    if (req.body.isFeatured !== undefined) {
      movie.isFeatured = Boolean(req.body.isFeatured);
    } else if (req.body.trailerUrl && String(req.body.trailerUrl).trim()) {
      movie.isFeatured = true;
    }
    if (req.body.isTrending !== undefined) movie.isTrending = Boolean(req.body.isTrending);
    if (req.body.keywords !== undefined) movie.keywords = parseKeywords(req.body.keywords);
    if (req.body.cast !== undefined || req.body.actors !== undefined) {
      movie.cast = parseCast(req.body.cast, req.body.actors);
    }

    if (req.body.categories !== undefined) {
      if (!Array.isArray(req.body.categories) || req.body.categories.length === 0) {
        res.status(400);
        throw new Error('At least one category is required');
      }
      const validCategories = await Category.find({ _id: { $in: req.body.categories } }).select('_id');
      if (validCategories.length === 0) {
        res.status(400);
        throw new Error('Provided categories are invalid');
      }
      movie.categories = validCategories.map((c) => c._id);
    }

    if (req.body.theatres !== undefined) {
      const validTheatres = await parseTheatres(req.body.theatres);
      if (validTheatres.length === 0) {
        res.status(400);
        throw new Error('Please assign at least one theatre for this movie');
      }
      movie.theatres = validTheatres;
    }

    const updated = await movie.save();
    await updated.populate(MOVIE_POPULATE);

    res.json({
      success: true,
      message: 'Movie updated successfully',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a movie and clean up watchlist references
// @route   DELETE /api/movies/:id
// @access  Private/Admin
export const deleteMovie = async (req, res, next) => {
  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }

    await Promise.all([
      Watchlist.deleteMany({ movie: movie._id }),
      Review.deleteMany({ movie: movie._id }),
      Booking.deleteMany({ movie: movie._id }),
      SeatReservation.deleteMany({ movie: movie._id }),
      CancelledShow.deleteMany({ movie: movie._id })
    ]);
    await movie.deleteOne();

    res.json({
      success: true,
      message: 'Movie deleted successfully',
      data: { _id: movie._id }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Handle poster upload via multer and return accessible /uploads path
// @route   POST /api/movies/upload-poster
// @access  Private/Admin
export const uploadMoviePoster = async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400);
      throw new Error('Please upload an image file');
    }

    const posterUrl = `/uploads/${req.file.filename}`;

    res.status(201).json({
      success: true,
      message: 'Poster uploaded successfully',
      data: { posterUrl }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Handle trailer video upload via multer and return accessible /uploads path
// @route   POST /api/movies/upload-video
// @access  Private/Admin
export const uploadMovieVideo = async (req, res, next) => {
  try {
    if (!req.file) {
      res.status(400);
      throw new Error('Please upload an MP4 or WebM video file');
    }

    const trailerUrl = `/uploads/${req.file.filename}`;

    res.status(201).json({
      success: true,
      message: 'Trailer video uploaded successfully',
      data: { trailerUrl }
    });
  } catch (error) {
    next(error);
  }
};
