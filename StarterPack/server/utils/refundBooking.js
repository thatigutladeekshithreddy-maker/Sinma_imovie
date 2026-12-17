import Booking from '../models/Booking.js';
import User from '../models/User.js';
import SeatReservation from '../models/SeatReservation.js';
import WalletTransaction from '../models/WalletTransaction.js';

// Atomically transition a paid booking to cancelled + refunded and credit user wallet at most once
export const refundBookingToWallet = async (bookingId, reason = 'Ticket cancellation refund') => {
  const existing = await Booking.findById(bookingId).select('totalAmount status paymentStatus refundedAt');
  if (!existing) {
    return { status: 'not_found', booking: null, refundAmount: 0 };
  }

  const refundAmount = Number(existing.totalAmount) || 0;
  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      status: 'confirmed',
      paymentStatus: 'paid',
      refundedAt: null
    },
    {
      $set: {
        status: 'cancelled',
        paymentStatus: 'refunded',
        refundedAt: new Date(),
        refundedAmount: refundAmount,
        cancellationReason: reason,
        scheduleNoticeStatus: 'none',
        scheduleNoticeMessage: ''
      }
    },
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
