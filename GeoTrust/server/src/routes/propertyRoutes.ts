import { Router } from 'express';
import {
  addProperty,
  getProperties,
  getPropertyById,
  updateProperty,
  deleteProperty,
} from '../controllers/propertyController';
import { authenticate } from '../middleware/auth';
import { propertyValidator } from '../validators/propertyValidator';

const router = Router();

// All property routes require authentication
router.use(authenticate);

router.post('/', propertyValidator, addProperty);
router.get('/', getProperties);
router.get('/:id', getPropertyById);
router.patch('/:id', updateProperty);
router.delete('/:id', deleteProperty);

export default router;
