import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import dotenv from 'dotenv';

dotenv.config();

// Routes
import authRoutes from './routes/authRoutes';
import propertyRoutes from './routes/propertyRoutes';
import documentRoutes from './routes/documentRoutes';
import applicationRoutes from './routes/applicationRoutes';
import officerRoutes from './routes/officerRoutes';
import adminRoutes from './routes/adminRoutes';
import notificationRoutes from './routes/notificationRoutes';
import aiRoutes from './routes/aiRoutes';
import roadRoutes from './routes/roadRoutes';
import kycRoutes from './routes/kycRoutes';
import acquisitionRoutes from './routes/acquisitionRoutes';
import buildingRoutes from './routes/buildingRoutes';
import publicRoutes from './routes/publicRoutes';
import ledgerRoutes from './routes/ledgerRoutes';

const app = express();
const PORT = process.env.PORT || 5000;

// Trust Render's reverse proxy so express-rate-limit uses real client IPs
app.set('trust proxy', 1);

// ─── Security Middleware ───────────────────────────────────────────
app.use(helmet());

const allowedOrigins = Array.from(
  new Set(
    [
      ...(process.env.FRONTEND_URL
        ? process.env.FRONTEND_URL.split(',').map((origin) =>
            origin.trim().replace(/\/+$/, '')
          )
        : []),
      'https://geotrust-frontend-i1k0.onrender.com',
      'http://localhost:5173',
    ].filter(Boolean)
  )
);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

// ─── Health Check (exempt from rate limit) ────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// ─── Rate Limiting ─────────────────────────────────────────────────
// General API: 100 requests per 15 minutes
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth endpoints: 20 requests per 15 minutes (brute-force protection)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts, please try again later.',
});

app.use('/api', generalLimiter);
app.use('/api/auth', authLimiter);

// ─── Body Parsing ──────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── API Routes ────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/properties', propertyRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/officer', officerRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/roads', roadRoutes);
app.use('/api/kyc', kycRoutes);
app.use('/api/acquisitions', acquisitionRoutes);
app.use('/api/building-permissions', buildingRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/ledger', ledgerRoutes);

// ─── Global Error Handler ──────────────────────────────────────────
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res
          .status(400)
          .json({ success: false, message: 'File size exceeds the 10 MB limit' });
      }
      return res.status(400).json({ success: false, message: err.message });
    }
    if (err.message?.includes('not allowed')) {
      return res.status(400).json({ success: false, message: err.message });
    }
    console.error(err.stack);
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
);

// ─── Start Server ──────────────────────────────────────────────────
app.listen(PORT, () => {
  const serverUrl =
    process.env.BACKEND_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://geotrust-backend-m0lt.onrender.com'
      : `http://localhost:${PORT}`);
  console.log(`🚀 GeoTrust API server running on ${serverUrl}`);
  console.log(`📋 Health check: ${serverUrl}/api/health`);
});

export default app;
