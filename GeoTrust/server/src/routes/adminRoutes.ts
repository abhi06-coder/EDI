import { Router } from 'express';
import {
  getUsers,
  updateUserRole,
  updateUserRegion,
  getUserActivity,
  getRecommendedOfficers,
  adminOverrideApplication,
  getSanctions,
  bulkImportParcels,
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
router.patch('/users/:id/region', updateUserRegion);
router.get('/users/:id/activity', getUserActivity);
router.get('/applications/:id/recommended-officers', getRecommendedOfficers);
router.post('/applications/:id/override', adminOverrideApplication);
router.get('/sanctions', getSanctions);
router.post('/parcels/bulk-import', bulkImportParcels);
router.get('/reports', getReports);
router.get('/audit-logs', getAuditLogs);

export default router;
