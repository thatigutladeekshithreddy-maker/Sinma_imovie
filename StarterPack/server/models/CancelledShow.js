import mongoose from 'mongoose';

// Tracks individual cancelled shows (movie + theatre + date + showtime) without altering movie/theatre schedules
const CancelledShowSchema = new mongoose.Schema(
  {
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true
    },
    theatre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theatre',
      required: true
    },
    date: {
      type: String,
      required: true,
      trim: true
    },
    showtime: {
      type: String,
      required: true,
      trim: true
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

CancelledShowSchema.index(
  { movie: 1, theatre: 1, date: 1, showtime: 1 },
  { unique: true }
);

export default mongoose.model('CancelledShow', CancelledShowSchema);
