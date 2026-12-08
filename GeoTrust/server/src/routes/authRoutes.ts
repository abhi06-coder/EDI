import { Router } from 'express';
import {
  register,
  login,
  logout,
  getMe,
  updateMyProfile,
} from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import { registerValidator, loginValidator } from '../validators/authValidator';

const router = Router();

router.post('/register', registerValidator, register);
router.post('/login', loginValidator, login);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.patch('/me', authenticate, updateMyProfile);

export default router;
