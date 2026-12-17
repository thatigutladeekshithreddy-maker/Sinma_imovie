import mongoose from 'mongoose';

const WatchlistSchema = new mongoose.Schema(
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
    status: {
      type: String,
      enum: ['plan_to_watch', 'watching', 'watched'],
      default: 'plan_to_watch'
    },
    isFavorite: {
      type: Boolean,
      default: true
    },
    personalNotes: {
      type: String,
      trim: true,
      maxlength: [500, 'Personal notes cannot exceed 500 characters'],
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// Prevent the same user from adding the same movie twice
WatchlistSchema.index({ user: 1, movie: 1 }, { unique: true });

export default mongoose.model('Watchlist', WatchlistSchema);
