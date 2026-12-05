import { Router } from 'express';
import { initiateKyc, verifyKyc } from '../controllers/kycController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.post('/initiate', initiateKyc);
router.post('/verify', verifyKyc);

export default router;
