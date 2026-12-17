import User from '../models/User.js';
import Category from '../models/Category.js';
import generateToken from '../utils/generateToken.js';

// @desc    Register a new user (always defaults to 'user' role)
// @route   POST /api/auth/register
// @access  Public
export const registerUser = async (req, res, next) => {
  const { name, email, password, interests } = req.body;

  try {
    const userExists = await User.findOne({ email });

    if (userExists) {
      res.status(400);
      throw new Error('User already exists');
    }

    // Validate optional interest category IDs if provided during signup
    let validInterests = [];
    if (Array.isArray(interests) && interests.length > 0) {
      const foundCategories = await Category.find({ _id: { $in: interests } }).select('_id');
      validInterests = foundCategories.map((cat) => cat._id);
    }

    // Explicitly force role: 'user' so nobody can self-register as admin
    const user = await User.create({
      name,
      email,
      password,
      role: 'user',
      interests: validInterests
    });

    if (user) {
      await user.populate('interests', 'name slug');
      res.status(201).json({
        success: true,
        message: 'User registered successfully',
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          interests: user.interests,
          isActive: user.isActive,
          walletBalance: user.walletBalance ?? 0,
          createdAt: user.createdAt,
          token: generateToken(user._id)
        }
      });
    } else {
      res.status(400);
      throw new Error('Invalid user data');
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Authenticate user & get token
// @route   POST /api/auth/login
// @access  Public
export const loginUser = async (req, res, next) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      res.status(400);
      throw new Error('Please provide email and password');
    }

    const user = await User.findOne({ email }).populate('interests', 'name slug');

    if (user && (await user.comparePassword(password))) {
      if (!user.isActive) {
        res.status(403);
        throw new Error('Account is deactivated. Please contact an administrator.');
      }

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          interests: user.interests,
          isActive: user.isActive,
          walletBalance: user.walletBalance ?? 0,
          createdAt: user.createdAt,
          token: generateToken(user._id)
        }
      });
    } else {
      res.status(401);
      throw new Error('Invalid email or password');
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Get user profile
// @route   GET /api/auth/me
// @access  Private
export const getUserProfile = async (req, res, next) => {
  try {
    res.json({
      success: true,
      message: 'Profile retrieved successfully',
      data: req.user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update logged-in user's name and genre interests
// @route   PUT /api/auth/me
// @access  Private
export const updateMyProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    if (req.body.name !== undefined) {
      const trimmedName = String(req.body.name).trim();
      if (!trimmedName) {
        res.status(400);
        throw new Error('Name cannot be empty');
      }
      user.name = trimmedName;
    }

    if (req.body.interests !== undefined) {
      if (!Array.isArray(req.body.interests)) {
        res.status(400);
        throw new Error('Interests must be an array of category IDs');
      }
      const foundCategories = await Category.find({ _id: { $in: req.body.interests } }).select('_id');
      user.interests = foundCategories.map((cat) => cat._id);
    }

    await user.save();
    await user.populate('interests', 'name slug');

    res.json({
      success: true,
      message: 'Profile updated successfully',
      data: user
    });
  } catch (error) {
    next(error);
  }
};
