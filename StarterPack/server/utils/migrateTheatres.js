import Theatre from '../models/Theatre.js';
import Movie from '../models/Movie.js';
import Booking from '../models/Booking.js';
import SeatReservation from '../models/SeatReservation.js';

// Migrates existing movies, bookings, and seat reservations from hardcoded "PVR Cinemas, Kadapa" to a Theatre record
export const migrateLegacyTheatres = async () => {
  try {
    // Drop legacy SeatReservation index if it exists so the theatreRef index applies cleanly
    try {
      const indexes = await SeatReservation.collection.indexes();
      const legacyIdx = indexes.find(
        (idx) => idx.name === 'movie_1_theatre_1_showDate_1_showtime_1_format_1_seat_1'
      );
      if (legacyIdx) {
        await SeatReservation.collection.dropIndex(legacyIdx.name);
        console.log('Dropped legacy SeatReservation index.');
      }
    } catch {
      // Collection may not exist yet on fresh DB
    }

    // Find or create the default PVR Cinemas, Kadapa theatre record (200-capacity layout)
    let pvrTheatre = await Theatre.findOne({ name: /PVR Cinemas/i, city: /Kadapa/i });
    if (!pvrTheatre) {
      pvrTheatre = await Theatre.create({
        name: 'PVR Cinemas',
        city: 'Kadapa',
        location: 'Seven Roads Circle, Kadapa',
        screenName: 'Screen 1 - IMAX Laser',
        formats: ['2D', '3D', 'IMAX', '4DX', 'Dolby Atmos'],
        showtimes: ['10:30 AM', '02:15 PM', '06:00 PM', '09:30 PM'],
        sections: [
          { name: 'Silver', type: 'standard', rows: 4, seatsPerRow: 20, price: 150 },
          { name: 'Gold', type: 'standard', rows: 5, seatsPerRow: 20, price: 250 },
          { name: 'Couple', type: 'couple', rows: 1, seatsPerRow: 10, price: 600 }
        ],
        isActive: true
      });
      console.log(`Created default theatre record: ${pvrTheatre.name}, ${pvrTheatre.city}`);
    }

    // Attach PVR Cinemas to any movie that has no theatres assigned yet
    const moviesWithoutTheatres = await Movie.find({
      $or: [{ theatres: { $exists: false } }, { theatres: { $size: 0 } }]
    });

    for (const movie of moviesWithoutTheatres) {
      movie.theatres = [
        {
          theatre: pvrTheatre._id,
          showtimes:
            Array.isArray(movie.showtimes) && movie.showtimes.length > 0
              ? movie.showtimes
              : pvrTheatre.showtimes
        }
      ];
      await movie.save();
    }

    // Attach theatreRef & snapshot metadata to existing bookings without altering totalAmount or bookingId
    const legacyBookings = await Booking.find({
      $or: [{ theatreRef: { $exists: false } }, { theatreRef: null }]
    });

    for (const booking of legacyBookings) {
      booking.theatreRef = pvrTheatre._id;
      if (!booking.theatre) {
        booking.theatre = `${pvrTheatre.name}, ${pvrTheatre.city}`;
      }
      if (!booking.seatsCount || booking.seatsCount < 1) {
        booking.seatsCount = (booking.seats || []).length;
      }
      if (!Array.isArray(booking.seatDetails) || booking.seatDetails.length === 0) {
        booking.seatDetails = (booking.seats || []).map((seat) => ({
          seat,
          section: seat.startsWith('F') ? 'Gold' : 'Silver',
          seatCount: 1,
          unitPrice: Math.round((booking.totalAmount || 150) / Math.max((booking.seats || []).length, 1))
        }));
      }
      await booking.save();
    }

    // Attach theatreRef to existing SeatReservation documents
    await SeatReservation.updateMany(
      { $or: [{ theatreRef: { $exists: false } }, { theatreRef: null }] },
      { $set: { theatreRef: pvrTheatre._id } }
    );
  } catch (error) {
    console.error('Theatre migration warning:', error.message);
  }
};
