import Watchlist from '../models/Watchlist.js';
import Movie from '../models/Movie.js';

// @desc    Get logged-in user's watchlist with search, status, and favorites filters
// @route   GET /api/watchlist
// @access  Private
export const getMyWatchlist = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 50);
    const { status = '', favorite = '', search = '' } = req.query;

    const filter = { user: req.user._id };

    if (status && ['plan_to_watch', 'watching', 'watched'].includes(status)) {
      filter.status = status;
    }

    if (favorite === 'true') {
      filter.isFavorite = true;
    }

    // If search term is provided, filter matching movies first
    if (search && search.trim()) {
      const matchingMovies = await Movie.find({
        title: { $regex: search.trim(), $options: 'i' }
      }).select('_id');
      filter.movie = { $in: matchingMovies.map((m) => m._id) };
    }

    const [total, items] = await Promise.all([
      Watchlist.countDocuments(filter),
      Watchlist.find(filter)
        .populate({
          path: 'movie',
          populate: { path: 'categories', select: 'name slug' }
        })
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ]);

    res.json({
      success: true,
      message: 'Watchlist retrieved successfully',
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

// @desc    Add a movie to the logged-in user's watchlist
// @route   POST /api/watchlist
// @access  Private
export const addToWatchlist = async (req, res, next) => {
  try {
    const { movieId, status = 'plan_to_watch', isFavorite = true, personalNotes = '' } = req.body;

    if (!movieId) {
      res.status(400);
      throw new Error('movieId is required');
    }

    const movie = await Movie.findById(movieId);
    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }

    const existing = await Watchlist.findOne({ user: req.user._id, movie: movieId });
    if (existing) {
      res.status(400);
      throw new Error('Movie is already in your watchlist');
    }

    const entry = await Watchlist.create({
      user: req.user._id,
      movie: movieId,
      status,
      isFavorite: Boolean(isFavorite),
      personalNotes
    });

    // Slightly boost movie popularity when users add it to watchlists
    await Movie.findByIdAndUpdate(movieId, { $inc: { popularityScore: 1 } });

    await entry.populate({
      path: 'movie',
      populate: { path: 'categories', select: 'name slug' }
    });

    res.status(201).json({
      success: true,
      message: 'Movie added to watchlist',
      data: entry
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a watchlist entry (owner only)
// @route   PUT /api/watchlist/:id
// @access  Private
export const updateWatchlistItem = async (req, res, next) => {
  try {
    const entry = await Watchlist.findById(req.params.id);

    if (!entry) {
      res.status(404);
      throw new Error('Watchlist item not found');
    }

    if (entry.user.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('Not authorized to update this watchlist item');
    }

    if (req.body.status !== undefined) {
      if (!['plan_to_watch', 'watching', 'watched'].includes(req.body.status)) {
        res.status(400);
        throw new Error('Invalid watchlist status');
      }
      entry.status = req.body.status;
    }

    if (req.body.isFavorite !== undefined) {
      entry.isFavorite = Boolean(req.body.isFavorite);
    }

    if (req.body.personalNotes !== undefined) {
      entry.personalNotes = String(req.body.personalNotes).trim();
    }

    const updated = await entry.save();
    await updated.populate({
      path: 'movie',
      populate: { path: 'categories', select: 'name slug' }
    });

    res.json({
      success: true,
      message: 'Watchlist item updated successfully',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove a movie from the logged-in user's watchlist (owner only)
// @route   DELETE /api/watchlist/:id
// @access  Private
export const removeFromWatchlist = async (req, res, next) => {
  try {
    const entry = await Watchlist.findById(req.params.id);

    if (!entry) {
      res.status(404);
      throw new Error('Watchlist item not found');
    }

    if (entry.user.toString() !== req.user._id.toString()) {
      res.status(403);
      throw new Error('Not authorized to remove this watchlist item');
    }

    await entry.deleteOne();

    res.json({
      success: true,
      message: 'Removed from watchlist',
      data: { _id: entry._id }
    });
  } catch (error) {
    next(error);
  }
};
