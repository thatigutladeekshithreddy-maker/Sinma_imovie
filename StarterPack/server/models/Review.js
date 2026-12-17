import mongoose from 'mongoose';

const ReviewSchema = new mongoose.Schema(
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
    rating: {
      type: Number,
      required: [true, 'Rating between 1 and 5 stars is required'],
      min: [1, 'Rating must be at least 1 star'],
      max: [5, 'Rating cannot exceed 5 stars']
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [500, 'Comment cannot exceed 500 characters'],
      default: ''
    }
  },
  {
    timestamps: true
  }
);

// One review per user per movie
ReviewSchema.index({ user: 1, movie: 1 }, { unique: true });

export default mongoose.model('Review', ReviewSchema);
