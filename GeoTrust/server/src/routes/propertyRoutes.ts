import { Router } from 'express';
import {
  addProperty,
  checkBoundaryOverlap,
  getDeletionRequests,
  getNearbyBoundaries,
  getProperties,
  getPropertyById,
  getPropertyRegionCounts,
  requestPropertyDeletion,
  resolvePropertyDeletion,
  updateProperty,
  updatePropertyEncumbrance,
  deleteProperty,
} from '../controllers/propertyController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { propertyValidator } from '../validators/propertyValidator';

const router = Router();

// All property routes require authentication
router.use(authenticate);

router.get('/nearby-boundaries', getNearbyBoundaries);
router.get('/region-counts', getPropertyRegionCounts);
router.get(
  '/deletion-requests',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  getDeletionRequests
);
router.post('/check-overlap', checkBoundaryOverlap);
router.post('/', propertyValidator, addProperty);
router.get('/', getProperties);
router.get('/:id', getPropertyById);
router.patch('/:id', updateProperty);
router.post('/:id/request-deletion', requestPropertyDeletion);
router.post(
  '/:id/resolve-deletion',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  resolvePropertyDeletion
);
router.post(
  '/:id/encumbrance',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  updatePropertyEncumbrance
);
router.delete('/:id', authorize('VERIFICATION_OFFICER', 'ADMIN'), deleteProperty);

export default router;
