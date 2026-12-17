import mongoose from 'mongoose';

const ShowSchema = new mongoose.Schema(
  {
    movie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true
    },
    originalMovie: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      default: null
    },
    theatre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Theatre',
      required: true
    },
    screenName: {
      type: String,
      required: [true, 'Screen name is required'],
      trim: true
    },
    date: {
      type: String,
      required: [true, 'Show date is required'],
      trim: true
    },
    showtime: {
      type: String,
      required: [true, 'Showtime is required'],
      trim: true
    },
    startMinutes: {
      type: Number,
      required: true,
      min: 0,
      max: 1439
    },
    // Includes movie duration + 20-minute cleaning gap
    endMinutes: {
      type: Number,
      required: true,
      min: 1
    },
    status: {
      type: String,
      enum: ['scheduled', 'cancelled', 'rescheduled', 'replaced'],
      default: 'scheduled'
    },
    reason: {
      type: String,
      trim: true,
      default: ''
    },
    previousDate: {
      type: String,
      trim: true,
      default: ''
    },
    previousShowtime: {
      type: String,
      trim: true,
      default: ''
    },
    // Soft-delete flag: hides ended/cancelled shows from Admin Theatre Dashboard while preserving DB records
    isHidden: {
      type: Boolean,
      default: false
    },
    hiddenAt: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

ShowSchema.index({ theatre: 1, screenName: 1, date: 1, status: 1 });
ShowSchema.index({ movie: 1, theatre: 1, date: 1, showtime: 1 });

export default mongoose.model('Show', ShowSchema);
