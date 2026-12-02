import { Router } from 'express';
import {
  getOfficerApplications,
  assignApplication,
  submitReview,
  updateApplicationStatus,
} from '../controllers/officerController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

// Officer can view their own assigned applications
router.get(
  '/applications',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  getOfficerApplications
);

// Only ADMIN can assign applications to officers
router.patch(
  '/applications/:id/assign',
  authorize('ADMIN'),
  assignApplication
);

// Only the assigned officer can submit a review
router.post(
  '/applications/:id/review',
  authorize('VERIFICATION_OFFICER'),
  submitReview
);

// Officer or Admin can update status manually
router.patch(
  '/applications/:id/status',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  updateApplicationStatus
);

export default router;
