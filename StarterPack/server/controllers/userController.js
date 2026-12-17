import User from '../models/User.js';
import Movie from '../models/Movie.js';
import Category from '../models/Category.js';
import Watchlist from '../models/Watchlist.js';
import Review from '../models/Review.js';
import Booking from '../models/Booking.js';
import SeatReservation from '../models/SeatReservation.js';
import Theatre from '../models/Theatre.js';

// @desc    Get Admin Dashboard summary statistics
// @route   GET /api/users/stats
// @access  Private/Admin
export const getAdminStats = async (req, res, next) => {
  try {
    const [
      totalMovies,
      totalCategories,
      totalTheatres,
      totalUsers,
      totalWatchlistItems,
      totalReviews,
      totalBookings,
      recentMovies,
      recentUsers
    ] = await Promise.all([
      Movie.countDocuments(),
      Category.countDocuments(),
      Theatre.countDocuments(),
      User.countDocuments(),
      Watchlist.countDocuments(),
      Review.countDocuments(),
      Booking.countDocuments({ status: 'confirmed' }),
      Movie.find().populate('categories', 'name').sort({ createdAt: -1 }).limit(5),
      User.find().select('-password').sort({ createdAt: -1 }).limit(5)
    ]);

    res.json({
      success: true,
      message: 'Admin statistics retrieved successfully',
      data: {
        counts: {
          totalMovies,
          totalCategories,
          totalTheatres,
          totalUsers,
          totalWatchlistItems,
          totalReviews,
          totalBookings
        },
        recentMovies,
        recentUsers
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    List users with search, role filter, and pagination
// @route   GET /api/users
// @access  Private/Admin
export const getUsers = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const { search = '', role = '' } = req.query;

    const filter = {};
    if (role && ['user', 'admin'].includes(role)) {
      filter.role = role;
    }

    if (search && search.trim()) {
      const term = search.trim();
      filter.$or = [
        { name: { $regex: term, $options: 'i' } },
        { email: { $regex: term, $options: 'i' } }
      ];
    }

    const [total, items] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-password')
        .populate('interests', 'name slug')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
    ]);

    res.json({
      success: true,
      message: 'Users retrieved successfully',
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

// @desc    Get single user details
// @route   GET /api/users/:id
// @access  Private/Admin
export const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password')
      .populate('interests', 'name slug');

    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    res.json({
      success: true,
      message: 'User retrieved successfully',
      data: user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user details (name, role, isActive)
// @route   PUT /api/users/:id
// @access  Private/Admin
export const updateUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).select('-password');

    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    if (req.body.name !== undefined) {
      const trimmed = String(req.body.name).trim();
      if (!trimmed) {
        res.status(400);
        throw new Error('Name cannot be empty');
      }
      user.name = trimmed;
    }

    if (req.body.role !== undefined) {
      if (!['user', 'admin'].includes(req.body.role)) {
        res.status(400);
        throw new Error('Invalid role specified');
      }
      // Prevent admin from demoting themselves accidentally
      if (user._id.toString() === req.user._id.toString() && req.body.role !== 'admin') {
        res.status(400);
        throw new Error('You cannot remove your own admin privileges');
      }
      user.role = req.body.role;
    }

    if (req.body.isActive !== undefined) {
      if (user._id.toString() === req.user._id.toString() && !req.body.isActive) {
        res.status(400);
        throw new Error('You cannot deactivate your own account');
      }
      user.isActive = Boolean(req.body.isActive);
    }

    const updated = await user.save();
    await updated.populate('interests', 'name slug');

    res.json({
      success: true,
      message: 'User updated successfully',
      data: updated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a user and their associated records
// @route   DELETE /api/users/:id
// @access  Private/Admin
export const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    if (user._id.toString() === req.user._id.toString()) {
      res.status(400);
      throw new Error('You cannot delete your own admin account');
    }

    const userBookings = await Booking.find({ user: user._id }).select('_id');
    const bookingIds = userBookings.map((b) => b._id);

    await Promise.all([
      Watchlist.deleteMany({ user: user._id }),
      Review.deleteMany({ user: user._id }),
      SeatReservation.deleteMany({ booking: { $in: bookingIds } }),
      Booking.deleteMany({ user: user._id })
    ]);
    await user.deleteOne();

    res.json({
      success: true,
      message: 'User deleted successfully',
      data: { _id: user._id }
    });
  } catch (error) {
    next(error);
  }
};
