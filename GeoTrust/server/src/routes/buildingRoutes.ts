import { Router } from 'express';
import {
  authorityDecisionBuildingPermission,
  getBuildingPermissionById,
  getBuildingPermissions,
  officerScrutinyBuildingPermission,
  preCheckBuildingPermission,
  submitBuildingPermission,
  updateBuildingStage,
} from '../controllers/buildingController';
import { authenticate } from '../middleware/auth';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

router.post('/pre-check', preCheckBuildingPermission);
router.post('/', authorize('USER'), submitBuildingPermission);
router.get('/', getBuildingPermissions);
router.get('/:id', getBuildingPermissionById);
router.patch(
  '/:id/officer-scrutiny',
  authorize('VERIFICATION_OFFICER', 'ADMIN'),
  officerScrutinyBuildingPermission
);
router.patch(
  '/:id/authority-decision',
  authorize('ADMIN'),
  authorityDecisionBuildingPermission
);
router.patch('/:id/stage', updateBuildingStage);

export default router;
