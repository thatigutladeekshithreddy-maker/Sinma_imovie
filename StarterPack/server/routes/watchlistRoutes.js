import express from 'express';
import {
  getMyWatchlist,
  addToWatchlist,
  updateWatchlistItem,
  removeFromWatchlist
} from '../controllers/watchlistController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

// All watchlist endpoints require an authenticated user
router.use(protect);

router.get('/', getMyWatchlist);
router.post('/', addToWatchlist);
router.put('/:id', updateWatchlistItem);
router.delete('/:id', removeFromWatchlist);

export default router;
