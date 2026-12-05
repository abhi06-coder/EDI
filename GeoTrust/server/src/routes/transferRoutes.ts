import { Router } from 'express';
import {
  buyerRespondTransfer,
  getTransfers,
  initiateTransfer,
  officerReviewTransfer,
} from '../controllers/transferController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

router.post('/', initiateTransfer);
router.get('/', getTransfers);
router.patch('/:id/buyer-respond', buyerRespondTransfer);
router.patch(
  '/:id/officer-review',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  officerReviewTransfer
);

export default router;
