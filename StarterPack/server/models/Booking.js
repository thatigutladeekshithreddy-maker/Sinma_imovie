import mongoose from 'mongoose';

const SeatDetailSchema = new mongoose.Schema(
  {
    seat: { type: String, required: true, trim: true, uppercase: true },
    section: { type: String, required: true, trim: true },
    seatCount: { type: Number, required: true, min: 1, default: 1 },
    unitPrice: { type: Number, required: true, min: 1 }
  },
  { _id: false }
);

const BookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true
    },
    theatreRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theatre',
      default: null
    },
    show: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      default: null
    },
    // Immutable snapshots so editing theatre name/prices/layout never alters existing tickets
    theatre: {
      type: String,
      required: true,
      trim: true,
      default: 'PVR Cinemas, Kadapa'
    },
    screenName: {
      type: String,
      trim: true,
      default: ''
    },
    format: {
      type: String,
      enum: ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos'],
      required: [true, 'Screening format is required']
    },
    showDate: {
      type: String,
      required: [true, 'Show date is required'],
      trim: true
    },
    showtime: {
      type: String,
      required: [true, 'Showtime is required'],
      trim: true
    },
    seats: {
      type: [String],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one seat must be selected'
      }
    },
    seatDetails: {
      type: [SeatDetailSchema],
      default: []
    },
    seatsCount: {
      type: Number,
      min: 1,
      default: 1
    },
    formatSurcharge: {
      type: Number,
      min: 0,
      default: 0
    },
    totalAmount: {
      type: Number,
      required: true,
      min: [1, 'Total amount must be positive']
    },
    walletAmountUsed: {
      type: Number,
      min: 0,
      default: 0
    },
    cardAmountPaid: {
      type: Number,
      min: 0,
      default: 0
    },
    paymentStatus: {
      type: String,
      enum: ['paid', 'refunded'],
      default: 'paid'
    },
    refundedAt: {
      type: Date,
      default: null
    },
    refundedAmount: {
      type: Number,
      min: 0,
      default: 0
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: ''
    },
    // Schedule change notice shown in My Tickets when admin reschedules or replaces movie
    scheduleNoticeStatus: {
      type: String,
      enum: ['none', 'pending', 'accepted'],
      default: 'none'
    },
    scheduleNoticeType: {
      type: String,
      enum: ['', 'rescheduled', 'replaced'],
      default: ''
    },
    scheduleNoticeMessage: {
      type: String,
      trim: true,
      default: ''
    },
    previousShowDate: {
      type: String,
      trim: true,
      default: ''
    },
    previousShowtime: {
      type: String,
      trim: true,
      default: ''
    },
    previousMovieTitle: {
      type: String,
      trim: true,
      default: ''
    },
    bookingId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    transactionId: {
      type: String,
      required: true,
      trim: true
    },
    status: {
      type: String,
      enum: ['confirmed', 'cancelled'],
      default: 'confirmed'
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Booking', BookingSchema);
