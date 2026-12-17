import User from '../models/User.js';
import WalletTransaction from '../models/WalletTransaction.js';

// @desc    Get logged-in user's wallet balance and transaction history
// @route   GET /api/wallet
// @access  Private
export const getMyWallet = async (req, res, next) => {
  try {
    const [user, transactions] = await Promise.all([
      User.findById(req.user._id).select('walletBalance').lean(),
      WalletTransaction.find({ user: req.user._id })
        .populate({
          path: 'booking',
          select: 'bookingId showDate showtime theatre format movie',
          populate: { path: 'movie', select: 'title' }
        })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean()
    ]);

    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    res.json({
      success: true,
      message: 'Wallet retrieved successfully',
      data: {
        walletBalance: user.walletBalance ?? 0,
        transactions
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add money to logged-in user's wallet after mock payment (₹1 - ₹10,000)
// @route   POST /api/wallet/add-money
// @access  Private
export const addMoneyToWallet = async (req, res, next) => {
  try {
    const rawAmount = Number(req.body?.amount);
    if (!Number.isFinite(rawAmount) || rawAmount < 1 || rawAmount > 10000) {
      res.status(400);
      throw new Error('Top-up amount must be between ₹1 and ₹10,000');
    }

    const creditAmount = Math.round(rawAmount * 100) / 100;
    const updatedUser = await User.findByIdAndUpdate(
      req.user._id,
      { $inc: { walletBalance: creditAmount } },
      { new: true, select: 'walletBalance' }
    );

    if (!updatedUser) {
      res.status(404);
      throw new Error('User not found');
    }

    const tx = await WalletTransaction.create({
      user: req.user._id,
      booking: null,
      type: 'credit',
      category: 'topup',
      amount: creditAmount,
      reason: 'Money added'
    });

    res.status(201).json({
      success: true,
      message: `₹${creditAmount} added to your wallet`,
      data: {
        walletBalance: updatedUser.walletBalance,
        transaction: tx
      }
    });
  } catch (error) {
    next(error);
  }
};
