import express from 'express';
import {
  getTheatres,
  getTheatreById,
  createTheatre,
  updateTheatre,
  deleteTheatre,
  getTheatreDashboard,
  addDashboardShows,
  editDashboardShowTime,
  replaceDashboardShowMovie,
  cancelDashboardShow,
  deleteDashboardShow,
  hideDashboardShow,
  removeDashboardShow
} from '../controllers/theatreController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';

const router = express.Router();

// Static routes before '/:id'
router.get('/dashboard', protect, authorize('admin'), getTheatreDashboard);
router.post('/dashboard/shows', protect, authorize('admin'), addDashboardShows);
router.put('/dashboard/shows/edit-time', protect, authorize('admin'), editDashboardShowTime);
router.put('/dashboard/shows/replace-movie', protect, authorize('admin'), replaceDashboardShowMovie);
router.post('/dashboard/shows/cancel', protect, authorize('admin'), cancelDashboardShow);
router.post('/dashboard/shows/hide', protect, authorize('admin'), hideDashboardShow);
router.delete('/dashboard/shows/:id', protect, authorize('admin'), deleteDashboardShow);
router.post('/dashboard/remove-show', protect, authorize('admin'), removeDashboardShow);

router.get('/', getTheatres);
router.get('/:id', getTheatreById);
router.post('/', protect, authorize('admin'), createTheatre);
router.put('/:id', protect, authorize('admin'), updateTheatre);
router.delete('/:id', protect, authorize('admin'), deleteTheatre);

export default router;
