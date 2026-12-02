import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { sendError } from '../utils/response';

/**
 * Middleware factory: restricts route access to specified roles.
 * Usage: authorize('ADMIN', 'VERIFICATION_OFFICER')
 */
export const authorize = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'Authentication required', 401);
    }
    if (!roles.includes(req.user.role)) {
      return sendError(
        res,
        `Access forbidden: requires one of [${roles.join(', ')}]`,
        403
      );
    }
    next();
  };
};
