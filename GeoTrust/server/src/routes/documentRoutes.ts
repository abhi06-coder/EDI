import { Router } from 'express';
import {
  uploadDocument,
  getDocumentById,
  viewDocumentFile,
  deleteDocument,
} from '../controllers/documentController';
import { authenticate } from '../middleware/auth';
import { upload } from '../middleware/upload';

const router = Router();

router.use(authenticate);

// upload.single('file') processes the multipart/form-data request
router.post('/', upload.single('file'), uploadDocument);
router.get('/:id/file', viewDocumentFile);
router.get('/:id/download', viewDocumentFile);
router.get('/:id', getDocumentById);
router.delete('/:id', deleteDocument);

export default router;
