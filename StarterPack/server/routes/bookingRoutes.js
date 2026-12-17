import express from 'express';
import {
  getOccupiedSeats,
  getMovieShowDates,
  getShowtimesAvailability,
  getMyBookings,
  createBooking,
  cancelBooking,
  respondToScheduleNotice,
  getAllBookings
} from '../controllers/bookingController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/seats', getOccupiedSeats);
router.get('/show-dates', getMovieShowDates);
router.get('/availability', getShowtimesAvailability);
router.get('/admin/all', protect, authorize('admin'), getAllBookings);

router.get('/', protect, getMyBookings);
router.post('/', protect, createBooking);
router.put('/:id/cancel', protect, cancelBooking);
router.put('/:id/schedule-response', protect, respondToScheduleNotice);

export default router;
