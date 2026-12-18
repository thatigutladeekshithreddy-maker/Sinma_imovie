import Booking from '../models/Booking.js';
import User from '../models/User.js';
import SeatReservation from '../models/SeatReservation.js';
import WalletTransaction from '../models/WalletTransaction.js';

// Atomically transition a paid booking to cancelled (and refund to wallet only if paid from wallet, at most once)
export const refundBookingToWallet = async (bookingId, reason = 'Ticket cancellation refund') => {
  const existing = await Booking.findById(bookingId).select(
    'totalAmount walletAmountUsed status paymentStatus refundedAt'
  );
  if (!existing) {
    return { status: 'not_found', booking: null, refundAmount: 0 };
  }

  const totalAmount = Number(existing.totalAmount) || 0;
  const walletAmountUsed = Number(existing.walletAmountUsed) || 0;
  const refundAmount = walletAmountUsed > 0 ? Math.min(walletAmountUsed, totalAmount) : 0;

  const updateFields = {
    status: 'cancelled',
    refundedAmount: refundAmount,
    cancellationReason: reason,
    scheduleNoticeStatus: 'none',
    scheduleNoticeMessage: ''
  };

  if (refundAmount > 0) {
    updateFields.paymentStatus = 'refunded';
    updateFields.refundedAt = new Date();
  }

  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      status: 'confirmed',
      paymentStatus: 'paid',
      refundedAt: null
    },
    { $set: updateFields },
    { new: true }
  );

  if (!updatedBooking) {
    return { status: 'already_refunded', booking: existing, refundAmount: 0 };
  }

  await SeatReservation.deleteMany({ booking: updatedBooking._id });

  if (refundAmount > 0) {
    try {
      await WalletTransaction.create({
        user: updatedBooking.user,
        booking: updatedBooking._id,
        type: 'credit',
        category: 'refund',
        amount: refundAmount,
        reason
      });
      await User.findByIdAndUpdate(updatedBooking.user, {
        $inc: { walletBalance: refundAmount }
      });
    } catch (txErr) {
      if (txErr.code !== 11000) {
        throw txErr;
      }
    }
  }

  return { status: 'refunded', booking: updatedBooking, refundAmount };
};
