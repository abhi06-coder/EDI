import { Router } from 'express';
import {
  getUsers,
  updateUserRole,
  getReports,
  getAuditLogs,
} from '../controllers/adminController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

// Every admin route requires authentication + ADMIN role
router.use(authenticate, authorize('ADMIN'));

router.get('/users', getUsers);
router.patch('/users/:id/role', updateUserRole);
router.get('/reports', getReports);
router.get('/audit-logs', getAuditLogs);

export default router;
