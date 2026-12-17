import mongoose from 'mongoose';

// Convert 0-based row index to Excel-style row letter (0 -> A, 25 -> Z, 26 -> AA)
export const indexToRowLabel = (index) => {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
};

// Assign sequential row labels across sections and compute capacity
export const normalizeTheatreSections = (sections = []) => {
  let rowCursor = 0;
  let totalCapacity = 0;

  const normalized = sections.map((sec) => {
    const rows = Math.max(parseInt(sec.rows, 10) || 1, 1);
    const seatsPerRow = Math.max(parseInt(sec.seatsPerRow, 10) || 1, 1);
    const type = sec.type === 'couple' ? 'couple' : 'standard';
    const price = Math.max(Number(sec.price) || 150, 1);
    const rowLabels = [];

    for (let i = 0; i < rows; i += 1) {
      rowLabels.push(indexToRowLabel(rowCursor));
      rowCursor += 1;
    }

    // Each couple sofa is booked as 1 unit and holds 2 seats in capacity
    totalCapacity += rows * seatsPerRow * (type === 'couple' ? 2 : 1);

    return {
      name: String(sec.name || 'Standard').trim(),
      type,
      rows,
      seatsPerRow,
      price,
      rowLabels
    };
  });

  return { sections: normalized, totalCapacity };
};

// Look up a seat code (e.g., "D12" or "J3") inside a theatre's sections
export const resolveSeatInTheatre = (theatre, seatCode) => {
  const clean = String(seatCode || '').trim().toUpperCase();
  const match = clean.match(/^([A-Z]+)(\d+)$/);
  if (!match) return null;

  const [, rowLabel, numStr] = match;
  const seatNum = parseInt(numStr, 10);

  for (const sec of theatre.sections || []) {
    if ((sec.rowLabels || []).includes(rowLabel) && seatNum >= 1 && seatNum <= sec.seatsPerRow) {
      return {
        seat: clean,
        sectionName: sec.name,
        type: sec.type,
        seatCount: sec.type === 'couple' ? 2 : 1,
        unitPrice: sec.price
      };
    }
  }
  return null;
};

const SectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Section name is required'],
      trim: true
    },
    type: {
      type: String,
      enum: ['standard', 'couple'],
      default: 'standard'
    },
    rows: {
      type: Number,
      required: true,
      min: [1, 'At least 1 row is required']
    },
    seatsPerRow: {
      type: Number,
      required: true,
      min: [1, 'At least 1 seat/sofa per row is required']
    },
    price: {
      type: Number,
      required: true,
      min: [1, 'Section price must be positive']
    },
    rowLabels: {
      type: [String],
      default: []
    }
  },
  { _id: false }
);

const TheatreSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Theatre name is required'],
      trim: true,
      maxlength: [120, 'Theatre name cannot exceed 120 characters']
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true,
      maxlength: [80, 'City cannot exceed 80 characters']
    },
    location: {
      type: String,
      required: [true, 'Location / address is required'],
      trim: true,
      maxlength: [200, 'Location cannot exceed 200 characters']
    },
    screenName: {
      type: String,
      required: [true, 'Screen name is required'],
      trim: true,
      maxlength: [80, 'Screen name cannot exceed 80 characters']
    },
    screens: {
      type: [String],
      default: []
    },
    formats: {
      type: [
        {
          type: String,
          enum: ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos']
        }
      ],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one screening format is required'
      }
    },
    showtimes: {
      type: [String],
      default: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM']
    },
    sections: {
      type: [SectionSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one seat section is required'
      }
    },
    totalCapacity: {
      type: Number,
      min: [1, 'Total capacity must be at least 1'],
      default: 200
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

// Auto-compute rowLabels, totalCapacity, and screens list before validation
TheatreSchema.pre('validate', function (next) {
  if (Array.isArray(this.sections) && this.sections.length > 0) {
    const { sections, totalCapacity } = normalizeTheatreSections(this.sections);
    this.sections = sections;
    this.totalCapacity = totalCapacity;
  }
  const cleanScreens = Array.isArray(this.screens)
    ? [...new Set(this.screens.map((s) => String(s).trim()).filter(Boolean))]
    : [];
  if (this.screenName && !cleanScreens.includes(this.screenName.trim())) {
    cleanScreens.unshift(this.screenName.trim());
  }
  this.screens = cleanScreens;
  if (!this.screenName && cleanScreens.length > 0) {
    this.screenName = cleanScreens[0];
  }
  next();
});

export default mongoose.model('Theatre', TheatreSchema);
