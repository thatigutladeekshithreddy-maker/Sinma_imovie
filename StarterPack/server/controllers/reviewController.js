import Review from '../models/Review.js';
import Movie from '../models/Movie.js';
import Booking from '../models/Booking.js';
import { hasShowEnded } from '../utils/timeUtils.js';

// Recalculates average rating and total review count on the parent Movie
const syncMovieRating = async (movieId) => {
  const stats = await Review.aggregate([
    { $match: { movie: movieId } },
    {
      $group: {
        _id: '$movie',
        avgRating: { $avg: '$rating' },
        count: { $sum: 1 }
      }
    }
  ]);

  if (stats.length > 0) {
    await Movie.findByIdAndUpdate(movieId, {
      rating: Number(stats[0].avgRating.toFixed(1)),
      ratingsCount: stats[0].count
    });
  } else {
    await Movie.findByIdAndUpdate(movieId, {
      rating: 0,
      ratingsCount: 0
    });
  }
};

// @desc    Get all reviews for a movie
// @route   GET /api/reviews/movie/:movieId
// @access  Public
export const getMovieReviews = async (req, res, next) => {
  try {
    const reviews = await Review.find({ movie: req.params.movieId })
      .populate('user', 'name role')
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      message: 'Reviews retrieved successfully',
      data: reviews
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get logged-in user's own reviews
// @route   GET /api/reviews/my
// @access  Private
export const getMyReviews = async (req, res, next) => {
  try {
    const reviews = await Review.find({ user: req.user._id })
      .select('movie rating comment createdAt updatedAt')
      .sort({ updatedAt: -1 });

    res.json({
      success: true,
      message: 'My reviews retrieved successfully',
      data: reviews
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all reviews for Admin moderation (filterable by movieId and exact 1-5 rating)
// @route   GET /api/reviews/admin/all
// @access  Private/Admin
export const getAdminReviews = async (req, res, next) => {
  try {
    const { movieId = '', rating = '' } = req.query;
    const filter = {};

    if (movieId && movieId.trim()) {
      filter.movie = movieId.trim();
    }
    if (rating !== '' && rating !== undefined) {
      const rNum = Number(rating);
      if (!Number.isNaN(rNum) && rNum >= 1 && rNum <= 5) {
        filter.rating = rNum;
      }
    }

    const reviews = await Review.find(filter)
      .populate('movie', 'title posterUrl')
      .populate('user', 'name email role')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      message: 'Admin reviews retrieved successfully',
      data: reviews
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create or update logged-in user's 1-5 star review for a movie (requires confirmed ended booking)
// @route   POST /api/reviews
// @access  Private
export const upsertReview = async (req, res, next) => {
  try {
    const { movieId, rating, comment = '' } = req.body;

    if (!movieId || rating === undefined) {
      res.status(400);
      throw new Error('movieId and rating are required');
    }

    const numericRating = Number(rating);
    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      res.status(400);
      throw new Error('Rating must be between 1 and 5 stars');
    }

    const cleanComment = String(comment || '').trim();
    if (cleanComment.length > 500) {
      res.status(400);
      throw new Error('Comment cannot exceed 500 characters');
    }

    const movie = await Movie.findById(movieId).select('title duration');
    if (!movie) {
      res.status(404);
      throw new Error('Movie not found');
    }

    // Verify user has at least one confirmed (not cancelled/refunded) booking whose show has ended
    const userBookings = await Booking.find({
      user: req.user._id,
      movie: movie._id,
      status: 'confirmed',
      paymentStatus: 'paid'
    })
      .select('showDate showtime')
      .lean();

    const hasWatchedShow = userBookings.some((b) =>
      hasShowEnded(b.showDate, b.showtime, movie.duration)
    );

    if (!hasWatchedShow) {
      res.status(403);
      throw new Error(
        'You can only write a review for a confirmed booking after the show has ended.'
      );
    }

    let review = await Review.findOne({ user: req.user._id, movie: movieId });

    if (review) {
      review.rating = numericRating;
      review.comment = cleanComment;
      await review.save();
    } else {
      review = await Review.create({
        user: req.user._id,
        movie: movieId,
        rating: numericRating,
        comment: cleanComment
      });
    }

    await syncMovieRating(movie._id);
    await review.populate('user', 'name role');

    res.status(201).json({
      success: true,
      message: 'Review saved successfully',
      data: review
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a review (owner or admin)
// @route   DELETE /api/reviews/:id
// @access  Private
export const deleteReview = async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.id);

    if (!review) {
      res.status(404);
      throw new Error('Review not found');
    }

    const isOwner = review.user.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      res.status(403);
      throw new Error('Not authorized to delete this review');
    }

    const movieId = review.movie;
    await review.deleteOne();
    await syncMovieRating(movieId);

    res.json({
      success: true,
      message: 'Review deleted successfully',
      data: { _id: review._id }
    });
  } catch (error) {
    next(error);
  }
};
