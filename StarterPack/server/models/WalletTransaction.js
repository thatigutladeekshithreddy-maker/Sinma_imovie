import mongoose from 'mongoose';

const WalletTransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null
    },
    type: {
      type: String,
      enum: ['credit', 'debit'],
      required: true
    },
    category: {
      type: String,
      enum: ['topup', 'refund', 'booking', 'other'],
      default: 'other'
    },
    amount: {
      type: Number,
      required: true,
      min: [1, 'Transaction amount must be positive']
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: [400, 'Reason cannot exceed 400 characters']
    },
    createdAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: false
  }
);

// Hard database guarantee that any booking can only ever receive one refund credit
WalletTransactionSchema.index(
  { booking: 1, type: 1 },
  {
    unique: true,
    partialFilterExpression: {
      booking: { $type: 'objectId' },
      type: 'credit'
    }
  }
);

export default mongoose.model('WalletTransaction', WalletTransactionSchema);
