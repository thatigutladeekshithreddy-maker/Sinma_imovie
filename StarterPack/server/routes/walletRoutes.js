import express from 'express';
import { getMyWallet, addMoneyToWallet } from '../controllers/walletController.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/', protect, getMyWallet);
router.post('/add-money', protect, addMoneyToWallet);

export default router;
