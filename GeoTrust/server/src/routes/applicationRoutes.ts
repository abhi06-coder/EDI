import { Router } from 'express';
import {
  submitApplication,
  getApplications,
  getApplicationById,
  trackApplicationStatus,
  resubmitApplication,
} from '../controllers/applicationController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.post('/', submitApplication);
router.get('/', getApplications);
router.get('/:id', getApplicationById);
router.get('/:id/status', trackApplicationStatus);
router.post('/:id/resubmit', resubmitApplication);

export default router;
