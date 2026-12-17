import mongoose from 'mongoose';

// One document per locked seat/sofa unit per screening; unique index guarantees atomic double-booking prevention
const SeatReservationSchema = new mongoose.Schema(
  {
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true
    },
    theatreRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theatre',
      required: true
    },
    theatre: {
      type: String,
      required: true,
      trim: true
    },
    showDate: {
      type: String,
      required: true,
      trim: true
    },
    showtime: {
      type: String,
      required: true,
      trim: true
    },
    format: {
      type: String,
      enum: ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos'],
      required: true
    },
    seat: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    section: {
      type: String,
      trim: true,
      default: ''
    },
    seatCount: {
      type: Number,
      min: 1,
      default: 1
    },
    reservationKey: {
      type: String,
      required: true
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Enforces uniqueness per seat for a given movie, theatreRef, date, showtime, and format
SeatReservationSchema.index(
  { movie: 1, theatreRef: 1, showDate: 1, showtime: 1, format: 1, seat: 1 },
  { unique: true }
);

export default mongoose.model('SeatReservation', SeatReservationSchema);
