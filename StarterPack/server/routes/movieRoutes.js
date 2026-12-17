import express from 'express';
import {
  getHomeMovies,
  getRecommendedMovies,
  getMovies,
  getMovieById,
  createMovie,
  updateMovie,
  deleteMovie,
  uploadMoviePoster,
  uploadMovieVideo
} from '../controllers/movieController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { uploadPoster, uploadVideo } from '../middleware/uploadMiddleware.js';

const router = express.Router();

// Specific static paths must appear before '/:id'
router.get('/home', getHomeMovies);
router.get('/recommendations', protect, getRecommendedMovies);
router.post('/upload-poster', protect, authorize('admin'), uploadPoster.single('poster'), uploadMoviePoster);
router.post('/upload-video', protect, authorize('admin'), uploadVideo.single('video'), uploadMovieVideo);

router.get('/', getMovies);
router.get('/:id', getMovieById);
router.post('/', protect, authorize('admin'), createMovie);
router.put('/:id', protect, authorize('admin'), updateMovie);
router.delete('/:id', protect, authorize('admin'), deleteMovie);

export default router;
