import express from 'express';
import {
  getMovieReviews,
  getMyReviews,
  getAdminReviews,
  upsertReview,
  deleteReview
} from '../controllers/reviewController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/my', protect, getMyReviews);
router.get('/admin/all', protect, authorize('admin'), getAdminReviews);
router.get('/movie/:movieId', getMovieReviews);
router.post('/', protect, upsertReview);
router.delete('/:id', protect, deleteReview);

export default router;
