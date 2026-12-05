import { Router } from 'express';
import {
  analyzeRoadCorridor,
  createRoadCorridor,
  deleteRoadCorridor,
  getRoadCorridorById,
  getRoadCorridors,
} from '../controllers/roadController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

router.post(
  '/analyze',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  analyzeRoadCorridor
);
router.post(
  '/',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  createRoadCorridor
);
router.get('/', getRoadCorridors);
router.get('/:id', getRoadCorridorById);
router.delete(
  '/:id',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  deleteRoadCorridor
);

export default router;
