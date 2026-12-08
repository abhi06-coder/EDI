import { Router } from 'express';
import {
  analyzeAcquisition,
  createAcquisition,
  deleteAcquisition,
  getAcquisitionById,
  getAcquisitionClaims,
  getAcquisitions,
  publishAcquisition,
  resolveAcquisitionClaim,
  submitAcquisitionClaim,
  verifyAcquisition,
} from '../controllers/acquisitionController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

// Only ADMIN can analyze zones, create acquisition projects, publish final awards, or delete
router.post('/analyze', authorize('ADMIN'), analyzeAcquisition);
router.post('/', authorize('ADMIN'), createAcquisition);
router.patch('/:id/publish', authorize('ADMIN'), publishAcquisition);
router.delete('/:id', authorize('ADMIN'), deleteAcquisition);

// Verification Officers (or Admin) verify intersecting parcels and flag discrepancies
router.patch(
  '/:id/verify',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  verifyAcquisition
);

// Claims & Compensation Disbursal
router.get('/:id/claims', getAcquisitionClaims);
router.post('/:id/claims', authorize('USER'), submitAcquisitionClaim);
router.patch(
  '/claims/:claimId/resolve',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  resolveAcquisitionClaim
);

// Authenticated users (Admin, Officer, Citizen) can view acquisition projects
router.get('/', getAcquisitions);
router.get('/:id', getAcquisitionById);

export default router;
