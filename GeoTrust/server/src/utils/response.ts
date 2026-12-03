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
  // Convert Prisma BigInt values (e.g. Document.fileSize) so JSON.stringify never throws
  const safeData =
    data === null || data === undefined
      ? data
      : JSON.parse(
          JSON.stringify(data, (_key, value) =>
            typeof value === 'bigint' ? Number(value) : value
          )
        );
  return res.status(statusCode).json({ success: true, message, data: safeData });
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
