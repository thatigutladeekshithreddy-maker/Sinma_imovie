import mongoose from 'mongoose';

const CastMemberSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Cast member name is required'],
      trim: true
    },
    character: {
      type: String,
      trim: true,
      default: ''
    },
    role: {
      type: String,
      trim: true,
      default: 'Actor'
    }
  },
  { _id: false }
);

const MovieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Movie title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters']
    },
    description: {
      type: String,
      required: [true, 'Movie description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters']
    },
    categories: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Category'
        }
      ],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one category is required'
      }
    },
    keywords: {
      type: [String],
      default: []
    },
    posterUrl: {
      type: String,
      required: [true, 'Poster image URL is required'],
      trim: true
    },
    bannerUrl: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: ['now_showing', 'coming_soon'],
      default: 'now_showing'
    },
    trailerUrl: {
      type: String,
      trim: true,
      default: ''
    },
    releaseDate: {
      type: Date,
      required: [true, 'Release date is required']
    },
    duration: {
      type: Number,
      required: [true, 'Duration in minutes is required'],
      min: [1, 'Duration must be at least 1 minute']
    },
    language: {
      type: String,
      trim: true,
      default: 'English'
    },
    certificate: {
      type: String,
      trim: true,
      default: ''
    },
    movieType: {
      type: String,
      enum: ['Feature Film', 'Blockbuster', 'Indie', 'Sci-Fi Epic', 'Action Thriller', 'Classic', 'Animation'],
      default: 'Feature Film'
    },
    formats: {
      type: [
        {
          type: String,
          enum: ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos']
        }
      ],
      default: ['2D', 'IMAX']
    },
    showtimes: {
      type: [String],
      default: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM']
    },
    theatres: {
      type: [
        {
          theatre: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Theatre',
            required: true
          },
          showtimes: {
            type: [String],
            default: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM']
          }
        }
      ],
      default: []
    },
    ticketPrice: {
      type: Number,
      min: [1, 'Ticket price must be at least 1'],
      default: 150
    },
    director: {
      type: String,
      trim: true,
      default: ''
    },
    cast: {
      type: [CastMemberSchema],
      default: []
    },
    rating: {
      type: Number,
      min: [0, 'Rating cannot be negative'],
      max: [5, 'Rating cannot exceed 5'],
      default: 0
    },
    ratingsCount: {
      type: Number,
      min: 0,
      default: 0
    },
    isFeatured: {
      type: Boolean,
      default: true
    },
    isTrending: {
      type: Boolean,
      default: false
    },
    popularityScore: {
      type: Number,
      min: 0,
      default: 0
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  {
    timestamps: true
  }
);

export default mongoose.model('Movie', MovieSchema);
