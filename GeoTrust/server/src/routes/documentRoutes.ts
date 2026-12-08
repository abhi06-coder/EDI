import { Router } from 'express';
import {
  uploadDocument,
  getDocumentById,
  viewDocumentFile,
  deleteDocument,
  reviewDocument,
  verifyDocumentIntegrity,
} from '../controllers/documentController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';
import { upload } from '../middleware/upload';

const router = Router();

router.use(authenticate);

// upload.single('file') processes the multipart/form-data request
router.post('/', upload.single('file'), uploadDocument);
router.post('/upload', upload.single('file'), uploadDocument);
router.get('/:id/verify-integrity', verifyDocumentIntegrity);
router.get('/:id/view', viewDocumentFile);
router.get('/:id/file', viewDocumentFile);
router.get('/:id/download', viewDocumentFile);
router.get('/:id', getDocumentById);
router.patch(
  '/:id/review',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  reviewDocument
);
router.delete('/:id', deleteDocument);

export default router;
