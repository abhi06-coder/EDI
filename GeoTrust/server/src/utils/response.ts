import { Response } from 'express';

/**
 * Send a standardized success JSON response.
 */
export const sendSuccess = (
  res: Response,
  message: string,
  data: unknown = null,
  statusCode = 200
) => {
  return res.status(statusCode).json({ success: true, message, data });
};

/**
 * Send a standardized error JSON response.
 */
export const sendError = (
  res: Response,
  message: string,
  statusCode = 400,
  data: unknown = null
) => {
  return res.status(statusCode).json({ success: false, message, data });
};
