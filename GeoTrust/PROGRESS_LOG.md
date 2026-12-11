# GeoTrust – Project Progress Log

**Last Updated:** 2026-12-11  
**Project Root:** `d:\EDI\GeoTrust`  
**Specification Source:** `d:\EDI\` (`PRD.md`, `SRS.md`, `UIUX.md`, `DDD.md`, `TAD.md`, `API-doc.md`, `TAC.md`)

---

## 1. Executive Summary

| Phase | Status | Details |
|---|---|---|
| **Phase 1: Specification Review** | ✅ Complete | Reviewed all 7 EDI markdown specifications (`PRD.md`, `SRS.md`, `UIUX.md`, `DDD.md`, `TAD.md`, `API-doc.md`, `TAC.md`) |
| **Phase 2: Project Scaffolding & Config** | ✅ Complete | Root and server `package.json`, TypeScript configs, Vite, Tailwind CSS, PostCSS, `.env.example`, `.gitignore` |
| **Phase 3: Database Schema** | ✅ Complete | `prisma/schema.prisma` with all 9 PostgreSQL models, 5 enums, relations, and indexes |
| **Phase 4: Backend API (`server/`)** | ✅ Complete | Express + TypeScript API with JWT auth, RBAC, Multer uploads, document streaming, resubmission, validation, 7 controllers, 7 route modules |
| **Phase 5: Frontend App (`src/`)** | ✅ Complete | React 18 + TypeScript + Tailwind + Leaflet GIS map, AuthContext, 5 API services, 12 pages, multi-role login, admin assignment & resubmission UI |
| **Phase 6: Documentation** | ✅ Complete | `README.md`, `CODE_EXPLANATION.md`, `PROGRESS_LOG.md` |
| **Phase 7: Dependency Installation** | ✅ Complete | `node_modules/` and `package-lock.json` present in both `GeoTrust/` and `GeoTrust/server/` |
| **Phase 8: Database & Env Setup** | ✅ Complete | `server\.env` configured, online Prisma Postgres (`db.prisma.io`) migrated, and role accounts seeded via `server\src\seed.ts` |
| **Phase 9: Build & Verification** | 🔄 In Progress | Backend (`server\dist\`) & Frontend (`dist\`) TypeScript/Vite builds passing; end-to-end UAT (`TAC.md`) in progress |

---

## 2. Detailed Log of Completed Work

### A. Configuration & Root Files
- `d:\EDI\GeoTrust\package.json` — Frontend dependencies (`react`, `react-dom`, `react-router-dom`, `axios`, `leaflet`, `react-leaflet`) and Vite/Tailwind/TypeScript devDependencies.
- `d:\EDI\GeoTrust\package-lock.json` — Lockfile generated; `node_modules/` installed.
- `d:\EDI\GeoTrust\vite.config.ts` — Vite dev server on port `5173` with `/api` proxy to `http://localhost:5000`.
- `d:\EDI\GeoTrust\tailwind.config.js` — Custom theme colors (`navy: #142B4A`, `trust: #21865B`) and `Inter` font family.
- `d:\EDI\GeoTrust\postcss.config.js` — Tailwind & Autoprefixer plugins.
- `d:\EDI\GeoTrust\tsconfig.json` & `d:\EDI\GeoTrust\tsconfig.node.json` — Strict TypeScript settings for frontend and Vite config.
- `d:\EDI\GeoTrust\index.html` — Root HTML document loading `Inter` font and `/src/main.tsx`.
- `d:\EDI\GeoTrust\.env.example` — Template for `DATABASE_URL`, `JWT_SECRET`, `PORT`, `NODE_ENV`, `FRONTEND_URL`, `UPLOAD_DIR`.
- `d:\EDI\GeoTrust\.gitignore` — Standard Node, TypeScript, env, and upload ignores.
- `d:\EDI\GeoTrust\uploads\.gitkeep` — Placeholder for local document upload directory.

### B. Database Schema (`prisma/schema.prisma`)
- `d:\EDI\GeoTrust\prisma\schema.prisma` — Complete Prisma schema defining:
  - **Models (9):** `User`, `Property`, `Application`, `Document`, `ApplicationDocument`, `VerificationRecord`, `ApplicationStatusHistory`, `Notification`, `AuditLog`.
  - **Enums (5):** `Role`, `ApplicationStatus`, `DocumentType`, `DocumentReviewStatus`, `VerificationDecision`.

### C. Backend API (`server/`)
- **Config & Package:**
  - `d:\EDI\GeoTrust\server\package.json` & `package-lock.json` — Backend dependencies (`express`, `@prisma/client`, `bcryptjs`, `jsonwebtoken`, `multer`, `helmet`, `cors`, `express-rate-limit`, `express-validator`, `dotenv`, `uuid`); `server\node_modules\` installed.
  - `d:\EDI\GeoTrust\server\tsconfig.json` — CommonJS TypeScript build outputting to `dist/`.
  - `d:\EDI\GeoTrust\server\src\config\database.ts` — Singleton `PrismaClient`.
  - `d:\EDI\GeoTrust\server\src\app.ts` — Express entrypoint with Helmet, CORS, dual-tier rate limiting (100 req/15m general, 20 req/15m `/api/auth`), JSON parsing, route mounting, `/api/health`, and global error handler.
- **Utilities:**
  - `d:\EDI\GeoTrust\server\src\utils\response.ts` — `sendSuccess` and `sendError` JSON helpers.
  - `d:\EDI\GeoTrust\server\src\utils\generateRef.ts` — `GT-{YEAR}-{5-DIGIT}` reference number generator.
- **Middleware:**
  - `d:\EDI\GeoTrust\server\src\middleware\auth.ts` — JWT Bearer verification and active user check (`authenticate`).
  - `d:\EDI\GeoTrust\server\src\middleware\authorize.ts` — Role-based access control factory (`authorize(...roles)`).
  - `d:\EDI\GeoTrust\server\src\middleware\upload.ts` — Multer disk storage allowing `.pdf`, `.jpg`, `.jpeg`, `.png` up to 10 MB.
- **Validators:**
  - `d:\EDI\GeoTrust\server\src\validators\authValidator.ts` — Registration password complexity & email validation.
  - `d:\EDI\GeoTrust\server\src\validators\propertyValidator.ts` — Required parcel fields and lat/lon bounds (`-90..90`, `-180..180`).
- **Controllers (7):**
  - `d:\EDI\GeoTrust\server\src\controllers\authController.ts` (`register`, `login`, `logout`, `getMe`)
  - `d:\EDI\GeoTrust\server\src\controllers\propertyController.ts` (`addProperty`, `getProperties`, `getPropertyById`, `updateProperty`, `deleteProperty`)
  - `d:\EDI\GeoTrust\server\src\controllers\documentController.ts` (`uploadDocument`, `getDocumentById`, `deleteDocument`)
  - `d:\EDI\GeoTrust\server\src\controllers\applicationController.ts` (`submitApplication`, `getApplications`, `getApplicationById`, `trackApplicationStatus`)
  - `d:\EDI\GeoTrust\server\src\controllers\officerController.ts` (`getOfficerApplications`, `assignApplication`, `submitReview`, `updateApplicationStatus`)
  - `d:\EDI\GeoTrust\server\src\controllers\adminController.ts` (`getUsers`, `updateUserRole`, `getReports`, `getAuditLogs`)
  - `d:\EDI\GeoTrust\server\src\controllers\notificationController.ts` (`getNotifications`, `markAsRead`)
- **Routes (7):**
  - `d:\EDI\GeoTrust\server\src\routes\authRoutes.ts`
  - `d:\EDI\GeoTrust\server\src\routes\propertyRoutes.ts`
  - `d:\EDI\GeoTrust\server\src\routes\documentRoutes.ts`
  - `d:\EDI\GeoTrust\server\src\routes\applicationRoutes.ts`
  - `d:\EDI\GeoTrust\server\src\routes\officerRoutes.ts`
  - `d:\EDI\GeoTrust\server\src\routes\adminRoutes.ts`
  - `d:\EDI\GeoTrust\server\src\routes\notificationRoutes.ts`

### D. Frontend Application (`src/`)
- **Core & Types:**
  - `d:\EDI\GeoTrust\src\main.tsx` — React 18 root mount.
  - `d:\EDI\GeoTrust\src\App.tsx` — `BrowserRouter`, `AuthProvider`, and `ProtectedRoute` role-based routing.
  - `d:\EDI\GeoTrust\src\index.css` — Tailwind directives and Leaflet CSS.
  - `d:\EDI\GeoTrust\src\types\index.ts` — TypeScript interfaces and enums.
  - `d:\EDI\GeoTrust\src\context\AuthContext.tsx` — JWT + user persistence in `localStorage`.
- **API Services (5):**
  - `d:\EDI\GeoTrust\src\services\api.ts` — Axios instance with Bearer token request interceptor & 401 redirect.
  - `d:\EDI\GeoTrust\src\services\authService.ts`
  - `d:\EDI\GeoTrust\src\services\propertyService.ts`
  - `d:\EDI\GeoTrust\src\services\applicationService.ts`
  - `d:\EDI\GeoTrust\src\services\documentService.ts`
- **Components (6):**
  - `d:\EDI\GeoTrust\src\components\common\StatusBadge.tsx`
  - `d:\EDI\GeoTrust\src\components\common\LoadingSpinner.tsx`
  - `d:\EDI\GeoTrust\src\components\layout\Navbar.tsx`
  - `d:\EDI\GeoTrust\src\components\layout\Sidebar.tsx`
  - `d:\EDI\GeoTrust\src\components\layout\Layout.tsx`
  - `d:\EDI\GeoTrust\src\components\map\PropertyMap.tsx` — Interactive Leaflet + OpenStreetMap component.
- **Pages (12):**
  - `d:\EDI\GeoTrust\src\pages\HomePage.tsx`
  - `d:\EDI\GeoTrust\src\pages\LoginPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\RegisterPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\DashboardPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\PropertiesPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\AddPropertyPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\ApplicationsPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\TrackApplicationPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\OfficerDashboardPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\ReviewApplicationPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\AdminDashboardPage.tsx`
  - `d:\EDI\GeoTrust\src\pages\AdminUsersPage.tsx`

### E. Documentation
- `d:\EDI\GeoTrust\README.md` — Setup and run guide.
- `d:\EDI\GeoTrust\CODE_EXPLANATION.md` — Architecture and file-by-file explanation.
- `d:\EDI\GeoTrust\PROGRESS_LOG.md` — This progress log.

---

## 3. Updates & Enhancements (2026-12-03)

- **Database Seeding (`d:\EDI\GeoTrust\server\src\seed.ts`, `server\package.json`):**
  - Added `"seed": "ts-node src/seed.ts"` and seeded accounts for `ADMIN` (`admin@geotrust.gov`), `VERIFICATION_OFFICER` (`officer@geotrust.gov`), and `USER` (`citizen@geotrust.gov`) plus a sample property (`142/A-2`, Pune, Maharashtra) on the online Prisma Postgres database.
- **UI Polish & Multi-Role Login (`src\pages\LoginPage.tsx`, `src\components\layout\Sidebar.tsx`, `src\pages\HomePage.tsx`, `src\index.css`):**
  - Added Citizen / Officer / Admin role selector tabs, Show/Hide password toggle, and quick-fill buttons on `LoginPage.tsx`.
  - Replaced emoji icons with SVG icons in `Sidebar.tsx` and `HomePage.tsx`; moved Leaflet `@import` to line 1 of `src\index.css` to resolve CSS ordering warning.
- **Admin Application Assignment UI (`src\pages\AdminDashboardPage.tsx`):**
  - Added the **Application Assignment Queue** table allowing Admins to assign `SUBMITTED` applications to `VERIFICATION_OFFICER` users (`PATCH /api/officer/applications/:id/assign`).
- **BigInt Serialization Fix (`server\src\utils\response.ts`, `src\pages\ReviewApplicationPage.tsx`):**
  - Fixed `BigInt` (`Document.fileSize`) JSON serialization inside `sendSuccess` so `GET /api/applications/:id` no longer returns 500 when documents are attached; improved error display on `ReviewApplicationPage.tsx`.
- **Citizen Resubmission Flow (`server\src\controllers\applicationController.ts`, `server\src\routes\applicationRoutes.ts`, `src\services\applicationService.ts`, `src\pages\TrackApplicationPage.tsx`, `src\pages\ApplicationsPage.tsx`):**
  - Added `POST /api/applications/:id/resubmit` (`resubmitApplication`) and UI form on `TrackApplicationPage.tsx` + `Submit Info →` action on `ApplicationsPage.tsx` for `ADDITIONAL_INFO_REQUIRED` → `RESUBMITTED`.
- **Officer Document Viewing (`server\src\controllers\documentController.ts`, `server\src\routes\documentRoutes.ts`, `src\services\documentService.ts`, `src\pages\ReviewApplicationPage.tsx`):**
  - Added `GET /api/documents/:id/file` (`viewDocumentFile`) with role/assignment authorization, `Cache-Control` headers, and a **View File** button with loading spinner (`Opening...`) on `ReviewApplicationPage.tsx` + object URL cleanup in `documentService.ts`.
- **PostgreSQL Document Storage (`prisma\schema.prisma`, `server\src\middleware\upload.ts`, `server\src\controllers\documentController.ts`, `server\src\controllers\applicationController.ts`, `server\src\controllers\propertyController.ts`):**
  - Added `fileData Bytes?` to `Document` and switched Multer to `memoryStorage()` so uploaded files are stored directly in the shared online Prisma Postgres database (`db.prisma.io`) and accessible across all teammates' devices.
  - Excluded `fileData` from application/property metadata queries so list/detail views remain fast.
- **Performance & Efficiency Optimizations (`src\App.tsx`, `src\pages\AdminDashboardPage.tsx`, `server\src\config\database.ts`, `server\src\controllers\adminController.ts`):**
  - Converted all 12 route pages in `src\App.tsx` to `React.lazy()` + `Suspense` for route-level code splitting.
  - Updated `AdminDashboardPage.tsx` to update application assignment state locally without re-fetching 4 endpoints.
  - Disabled verbose per-query Prisma console logging in `database.ts` and reduced `getAuditLogs` default limit from 100 to 50.

---

## 4. Updates & Enhancements (2026-12-04)

- **GIS Parcel Boundary Polygons (`prisma\schema.prisma`, `server\src\validators\propertyValidator.ts`, `server\src\controllers\propertyController.ts`, `src\types\index.ts`, `src\components\map\PropertyMap.tsx`, `src\pages\AddPropertyPage.tsx`, `src\pages\ReviewApplicationPage.tsx`):**
  - Added `boundary Json?` to `Property` and applied Prisma migration `20261204070106_add_property_boundary` to `db.prisma.io`.
  - Added backend validation for boundary coordinate arrays (`>= 3` `[lat, lng]` pairs) and automatic centroid calculation when lat/lon are omitted.
  - Updated `PropertyMap.tsx` to render Leaflet `<Polygon>` boundaries alongside pins, and added `BoundaryPickerMap` so users can draw boundaries by clicking on the map, entering corner coordinates manually, or pasting `lat, lng` lines.
  - Embedded `PropertyMap` in `ReviewApplicationPage.tsx` so Verification Officers can inspect both the parcel pin and boundary polygon during review.
- **Multi-Channel Necessary Document Collection (`src\pages\ApplicationsPage.tsx`, `src\pages\TrackApplicationPage.tsx`):**
  - Replaced single-file upload with a **Necessary Documents Checklist** (`PROPERTY_RECORD`, `OWNERSHIP_DOCUMENT`, `TAX_RECEIPT`, `SURVEY_MAP`) featuring file pickers and mobile camera capture (`capture="environment"`).
  - Added a **Drag & Drop Multi-File Dropzone** with per-file document type selection and **Reuse Existing Property Documents** checkboxes.
  - Upgraded `TrackApplicationPage.tsx` resubmission form (`ADDITIONAL_INFO_REQUIRED`) to accept multiple files and camera capture.
- **Render Deployment & Performance Optimizations (`server\src\app.ts`, `server\src\controllers\applicationController.ts`, `server\src\controllers\officerController.ts`, `src\services\api.ts`, `src\components\common\StatusBadge.tsx`, `src\components\map\PropertyMap.tsx`):**
  - Enabled `app.set('trust proxy', 1)` for Render reverse-proxy rate limiting and exempted `/api/health` from rate limits.
  - Batched DB writes with nested writes, `Promise.all`, and `prisma.$transaction` in `submitApplication`, `assignApplication`, and `submitReview` to reduce remote DB round-trips.
  - Added 30s Axios request timeout (`api.ts`) and `React.memo` on `StatusBadge`, `PropertyMap`, and `BoundaryPickerMap`.

---

## 5. Remaining Steps Before Launch

1. **Optional UI Enhancements:** In-app notification bell dropdown in `Navbar.tsx`, property edit/map click-to-pin, and shared cloud file storage (S3/Supabase Storage/Cloudinary) if deploying across multiple machines.
2. **End-to-End & UAT Verification:** Complete full workflow testing against `d:\EDI\TAC.md`.
3. **Production Deployment (When Ready):** Deploy backend (`server/`) and frontend (`dist/`) and update `FRONTEND_URL` / API base URL.

---

## 6. Chronological Engineering Updates (2026-12-05 to 2026-12-11)

### A. Geodesic Spatial Encroachment Protection, Stitch UI & Multilingual Assistant (`6798010` – `8d55ffe`)
- **High-Resolution Satellite GIS & Geodesic Area Engine (`src/utils/geoArea.ts`, `src/components/map/PropertyMap.tsx`):**
  - Added Esri Satellite Imagery + Places Labels overlay + OpenStreetMap Street switcher and full-viewport fullscreen drawing mode (`BoundaryPickerMap`) with draggable vertex markers.
  - Implemented WGS84 spherical geodesic area calculation (`calculateGeodesicAreaSqMeters`) with instant conversion across `ACRES`, `GUNTHA`, `HECTARES`, `SQ_METERS`, and `SQ_FT`.
- **Two-Tier Spatial Overlap & 1-Meter Proximity Prevention (`server/src/utils/spatialOverlap.ts`, `src/utils/spatialOverlap.ts`):**
  - Integrated `@turf/turf` (`booleanPointInPolygon`, `pointToLineDistance`, `booleanOverlap`, `booleanIntersects`, `booleanContains`, `booleanWithin`, `intersect`) both client-side during live corner placement/dragging and server-side on `POST /api/properties/check-overlap` & `POST /api/properties` (HTTP `409 Conflict` block on overlap).
- **Officer-Mediated Parcel Deletion Workflow (`server/src/controllers/propertyController.ts`, `src/pages/PropertiesPage.tsx`, `src/pages/OfficerDashboardPage.tsx`):**
  - Restricted direct property deletion for citizens; introduced `POST /api/properties/:id/request-deletion` (`deletionStatus: PENDING`) and `POST /api/properties/:id/resolve-deletion` (`VERIFICATION_OFFICER` / `ADMIN` transactional cleanup).
- **Stitch Mint-Emerald Theme & 3-Language Assistant (`src/context/ThemeContext.tsx`, `src/components/ai/GeoTrustChatbot.tsx`, `server/src/controllers/aiController.ts`):**
  - Upgraded UI design tokens across Light/Dark Mint-Emerald palettes (`forest-slate`, `mint-emerald`, `luminous-mint`, `soft-sage`) and added the context-aware EN / मराठी / हिंदी chatbot backed by Gemini with deterministic fallback.

### B. Citizen DigiLocker e-KYC, Notification Center, Strict RBAC & QR Clearance (`944635c`)
- **Citizen Identity e-KYC (`server/src/controllers/kycController.ts`, `server/src/routes/kycRoutes.ts`, `src/pages/ProfilePage.tsx`, `src/components/common/KycBadge.tsx`):**
  - Built `/api/kyc/initiate` and `/api/kyc/verify` supporting DigiLocker OAuth consent redirect or zero-cost `DIGILOCKER_SANDBOX` OTP flow, storing only a non-reversible SHA-256 `kycReferenceHash` (never storing raw government ID digits).
- **Live In-App Notifications & Unified Document Viewer (`src/components/common/NotificationBell.tsx`, `src/components/common/DocumentViewerModal.tsx`, `server/src/controllers/documentController.ts`):**
  - Wired unread count polling & mark-all-read dropdown (`GET/PATCH /api/notifications`), standardized Blob-authenticated in-app PDF/Image previewing (with dynamic PDF fallback generation when binary data is missing), and added per-document `ACCEPTED` / `REJECTED` review controls (`PATCH /api/documents/:id/review`).
- **Strict Role-Based Sidebar & Route Isolation (`src/App.tsx`, `src/components/layout/Sidebar.tsx`, `src/utils/qrCode.ts`, `src/components/common/VerificationCertificateModal.tsx`):**
  - Isolated Citizen (`USER`), Verification Officer (`VERIFICATION_OFFICER`), and Governance Authority (`ADMIN`) workspaces with automatic role redirection, removed login demo credential shortcuts, and built offline Reed-Solomon QR-verified printable Land Clearance Certificates.

### C. UDCPR Bandhkam Parwanagi, Encumbrance Shield & Bhu-Aadhaar ULPIN (`07b2d0c`, `5b24541`)
- **Decommissioned Ownership Transfers in Favor of Construction Governance (`prisma/schema.prisma`, `server/src/controllers/buildingController.ts`, `server/src/services/bandhkamAiService.ts`, `src/pages/BuildingPermissionsPage.tsx`):**
  - Removed `OwnershipTransfer` completely across database, server, and client.
  - Implemented the **UDCPR / DCR 5-Stage Bandhkam Parwanagi Pipeline** (`SUBMITTED` $\rightarrow$ `OFFICER_RECOMMENDED` $\rightarrow$ `COMMENCEMENT_APPROVED` [`ccIssuedAt`] $\rightarrow$ `PLINTH_VERIFIED` $\rightarrow$ `OCCUPANCY_GRANTED` [`ocIssuedAt`]) with automated FSI/setback rule evaluation (`evaluateBuildingDcrRules`), multimodal PDF/image plan scrutiny with deterministic fallback (`runAiBandhkamScrutiny`), and printable CC/OC QR sanction certificates.
- **14-Digit Deterministic Bhu-Aadhaar (`ULPIN`) & Encumbrance Locks (`server/src/utils/ulpin.ts`, `server/src/controllers/propertyController.ts`):**
  - Minted deterministic 14-digit ULPINs from WGS84 parcel centroids on property verification approval and added `POST /api/properties/:id/encumbrance` (`CLEAR`, `BANK_MORTGAGE`, `COURT_STAY`, `GOVT_ACQUISITION_FREEZE`) gating building permissions.
- **RFCTLARR 2013 Acquisition Engine & Crash-Resilient UI (`server/src/controllers/acquisitionController.ts`, `src/pages/AcquisitionPage.tsx`, `src/components/common/ErrorBoundary.tsx`):**
  - Upgraded road corridor alignment to universal `GovernmentAcquisition` (`POLYGON` & `CORRIDOR`), adding Admin-create $\rightarrow$ Officer-verify (`OFFICER_VERIFIED` / `DISCREPANCY_FLAGGED`) $\rightarrow$ Admin-publish (`AWARD_PUBLISHED`) + `AcquisitionClaim` landowner payout/objection resolution (`UTRs` & `bonusStructureInr`) and global React `ErrorBoundary`.

### D. Permissioned Blockchain Ledger, SHA-256 Tamper Detection & Officer Routing (`93f6f26`)
- **Sequential Permissioned Hash-Chain & Document Integrity (`server/src/services/blockchainService.ts`, `server/src/routes/ledgerRoutes.ts`, `src/pages/LedgerExplorerPage.tsx`):**
  - Added `LedgerBlock` table chaining every block via SHA-256 over canonical JSON payload digests and prior hashes from Genesis (`0` repeated 64 times), exposed `GET /api/ledger` + `GET /api/ledger/verify`, and added live `GET /api/documents/:id/verify-integrity` (`MATCH` / `TAMPERED` / `UNHASHED_LEGACY`) inside `DocumentViewerModal.tsx`.
- **Map Location Search, Z-Index Fix & Regional Officer Routing (`src/components/map/MapLocationSearch.tsx`, `server/src/controllers/adminController.ts`, `src/pages/AdminDashboardPage.tsx`, `src/pages/AdminUsersPage.tsx`):**
  - Embedded OpenStreetMap Nominatim + Maharashtra quick-jump search across all maps, lowered Leaflet overlay controls (`z-[400]` / `z-[1040]`) below modals (`z-[1100]`–`z-[1200]`), implemented spatial + workload officer ranking (`getRecommendedOfficers`), and built Admin application override + user activity audit drawers.

### E. Security Hardening, Universal Map Explorer, Multi-City Seeding & Performance (`a7939ab` – `c01301b`)
- **Role-Switch Login Enforcement & Sanctioned Registry (`server/src/controllers/authController.ts`, `src/pages/LoginPage.tsx`, `server/src/controllers/adminController.ts`, `src/pages/AdminDashboardPage.tsx`):**
  - Enforced `expectedRole` validation on `POST /api/auth/login` (HTTP `403` mismatch rejection), added interactive role preview panels, added Officer profile metadata (`phone`, `designation`, `employeeBadgeId`, `officeAddress`, `assignedRegion`), added citizen document `customLabel` & `note`, and added `GET /api/admin/sanctions` (`ALL`, `BANDHKAM`, `GOVT`, `NA`).
- **RFCTLARR UX Refinements & Citizen Plot Isolation (`src/pages/AcquisitionPage.tsx`, `server/src/routes/publicRoutes.ts`, `server/src/controllers/propertyController.ts`, `src/pages/HomePage.tsx`):**
  - Added `Undo Last Point` & Fullscreen controls on `BoundaryPickerMap`, added Admin **Full-Plot 100% Acquisition** mode, conditionally hid Bank/IFSC inputs when filing acquisition objections, dismissed active warning banners after claim payout approval (`APPROVED_FOR_PAYOUT` / `DISBURSED_UTR`), locked `/verify-land` & `GET /api/public/parcels/search` strictly to `ADMIN`, restricted `getNearbyBoundaries` for `USER` to owned parcels only, launched aggregate `GET /api/public/stats` on `HomePage.tsx`, removed user-facing `"AI"` branding strings, and compacted the chatbot trigger (`z-[1030]` with `pb-24` clearance).
- **Universal All-Parcels Map Explorer, Multi-City Seed & Canvas Optimization (`src/pages/PublicPortalPage.tsx`, `src/components/map/AcquisitionMap.tsx`, `server/src/seedNashikDemo.ts`, `server/src/seedMultiCityBatch.ts`, `server/src/pruneTo200.ts`):**
  - Rendered all parcels simultaneously on `/verify-land` with status color-coding (`#10b981` Approved/Clear, `#f59e0b` Mortgage/Pending/Review, `#ef4444` Stay/Freeze, `#22d3ee` Selected) and `Fit All` / `Focus Selected` viewport controls.
  - Seeded non-overlapping Nashik & Pune multi-city corridors, pruned excess records safely to **200** balanced parcels (`Nashik: 104`, `Pune: 96`), enabled Leaflet `preferCanvas={true}` with zoom-gated permanent survey labels (`zoom >= 14`), added O(1) Turf `bbox` pre-filtering in `acquisitionController.ts`, and eliminated blocking page spinners on `/acquisitions`.

---

## 7. Patent-Ready Technical Architecture & Invention Disclosure

### 7.1 Proposed Invention Title, Technical Field & Abstract
- **Title:** *Geospatial Land Governance System with Real-Time Topological Encroachment Blocking, Deterministic Centroid-Derived Parcel Indexing, Automated Urban Development Compliance Gating, and Dual-Layer SHA-256 Hash-Chain Audit Verification*
- **Technical Field:** Geospatial Information Systems (GIS), Cryptographic Document & Ledger Verification, Automated Municipal Building Code Compliance, and Digital Public Infrastructure for Land Administration.
- **Abstract:**
  GeoTrust is a multi-role geospatial land governance architecture that unifies WGS84 polygon parcel digitization, server-and-client topological anti-encroachment validation, deterministic 14-digit spatial parcel identifier minting (Bhu-Aadhaar / ULPIN), encumbrance-locked construction sanction workflows (Bandhkam Parwanagi under UDCPR), polygon/corridor compulsory land acquisition compensation analysis (RFCTLARR 2013), spatial-workload verification officer assignment, and a dual-layer cryptographic audit system pairing raw document SHA-256 integrity verification with a sequential permissioned hash-chain ledger.

### 7.2 Prior-Art Limitations & Core Technical Novelty Pillars
1. **Prior-Art Problem 1 — Fragmented Registration & Unchecked Overlapping Boundary Claims:** Traditional land registries store textual survey numbers or non-intersecting point pins without enforcing real-time geometric boundary exclusivity during citizen drafting.
   - **GeoTrust Solution:** Dual client-side (`detectClientBoundaryOverlaps`) and server-side (`detectBoundaryOverlaps`) Turf.js topological evaluation combining vertex-in-polygon tests, a 1-meter edge-proximity envelope (`CORNER_PROXIMITY_METERS = 1`), and polygon intersection clipping (`intersect`) that blocks encroaching submissions (`HTTP 409`) and renders exact overlapping Guntha/sq.m slices live during handle dragging.
2. **Prior-Art Problem 2 — Silent Database Mutation & Unverifiable Scanned Land Records:** Centralized SQL databases allow silent post-approval tampering of deeds or verification statuses without cryptographic proof.
   - **GeoTrust Solution (Dual-Layer Verification):** Every uploaded binary artifact (`Document.fileData`) is SHA-256 digested on ingest (`fileSha256`) for on-demand bit-level verification (`MATCH` vs. `TAMPERED`), while every state mutation (`PROPERTY_REGISTERED`, `DOCUMENT_ACCEPTED`, `PROPERTY_VERIFICATION_APPROVED`, `ENCUMBRANCE_UPDATED`, `BANDHKAM_OCCUPANCY_GRANTED`, `GOVT_ACQUISITION_AWARD_PUBLISHED`, etc.) is anchored via sorted-key canonical JSON hashing into an ordered `LedgerBlock` sequence verifiable end-to-end from Genesis.
3. **Prior-Art Problem 3 — Manual Municipal Building Scrutiny Disconnected from Land Title Encumbrances:** Urban building sanction portals evaluate architectural metrics in isolation from real-time revenue title locks (bank mortgages, court stays, acquisition freezes, or un-converted agricultural tenure).
   - **GeoTrust Solution:** An integrated legal-engineering pre-flight gate (`submitBuildingPermission` + `evaluateBuildingDcrRules`) that enforces `APPROVED` parcel status, `CLEAR` encumbrance status, and conditional `NA_ORDER` verification alongside deterministic UDCPR road-width FSI, setback, ground-coverage, height-envelope, and green-norm validation with multimodal scrutiny fallback.
4. **Prior-Art Problem 4 — Opaque Compulsory Land Acquisition & High-Density Map DOM Freezing:** Manual acquisition surveys struggle to quantify exact partial slice intersections across hundreds of private parcels, and standard SVG DOM vector maps freeze browsers under multi-parcel tooltip loads.
   - **GeoTrust Solution:** Automated Turf.js corridor buffering and polygon clipping paired with RFCTLARR 2013 multiplier + 100% solatium compensation, automatic `GOVT_ACQUISITION_FREEZE` parcel locking, fast-reject `bbox` server pre-filtering, HTML5 Canvas Leaflet rendering (`preferCanvas={true}`), and zoom-thresholded label mounting (`zoom >= 14`).
5. **Prior-Art Problem 5 — Arbitrary Verification Officer Workload Allocation:** FIFO manual assignment causes regional bottlenecks across districts.
   - **GeoTrust Solution:** Quantitative officer scoring combining jurisdiction text matching, Haversine geodesic proximity (`haversineKm`), and real-time active pending queue penalties (`getRecommendedOfficers`).

### 7.3 High-Level System Architecture

```mermaid
flowchart TB
  subgraph Client["React 18 + TypeScript + Tailwind + Leaflet Canvas UI"]
    UI["Role-Isolated Portals (Citizen / Officer / Admin)"]
    Maps["Canvas GIS Maps (PropertyMap, BoundaryPickerMap, AcquisitionMap)"]
    ClientGeo["Client Geo Engine (geoArea.ts, spatialOverlap.ts, qrCode.ts)"]
  end

  subgraph Security["Express Security & RBAC Layer"]
    Auth["JWT Auth + expectedRole Login Lock"]
    RBAC["authorize('USER' | 'VERIFICATION_OFFICER' | 'ADMIN')"]
    Upload["Multer Memory Storage (10 MB PDF/Image)"]
  end

  subgraph Engines["Domain & Cryptographic Engines"]
    Spatial["Turf.js Overlap & BBox Fast-Reject Acquisition Engine"]
    ULPIN["14-Digit Deterministic Bhu-Aadhaar (ULPIN) Minter"]
    DCR["UDCPR DCR Rule Engine + Multimodal Scrutiny Service"]
    Ledger["SHA-256 Document Digest + Sequential LedgerBlock Chain"]
    Routing["Haversine + Queue-Load Officer Routing Engine"]
    Assist["Multilingual EN/MR/HI Assistant + Data-Backed Fallback"]
  end

  subgraph DB["PostgreSQL + Prisma ORM"]
    Tables["15 Models: User, Property, Application, Document, LedgerBlock, BuildingPermission, GovernmentAcquisition, AcquisitionClaim, ..."]
  end

  UI --> Maps --> ClientGeo
  UI -->|HTTPS + Bearer JWT| Auth --> RBAC --> Upload
  RBAC --> Spatial & ULPIN & DCR & Ledger & Routing & Assist
  Spatial & ULPIN & DCR & Ledger & Routing & Assist --> Tables
```

---

## 8. Exhaustive File-by-File Repository Inventory (107 Files)

### 8.1 Database Schema & Migrations (`prisma/` — 5 Files)

| File Path | Layer | Role, Models & Key Elements |
|---|---|---|
| `prisma/schema.prisma` | Data Model | Defines 15 models (`User`, `Property`, `Application`, `Document`, `ApplicationDocument`, `VerificationRecord`, `ApplicationStatusHistory`, `Notification`, `AuditLog`, `RoadCorridor`, `GovernmentAcquisition`, `AcquisitionClaim`, `BuildingPermission`, `LedgerBlock`) and 5 enums (`Role`, `ApplicationStatus`, `DocumentType`, `DocumentReviewStatus`, `VerificationDecision`). |
| `prisma/migrations/migration_lock.toml` | Migration Lock | Locks Prisma migration provider to `postgresql`. |
| `prisma/migrations/20261202141452_init/migration.sql` | Initial Migration | Creates core tables (`users`, `properties`, `applications`, `documents`, `verification_records`, `audit_logs`, `notifications`) and enums. |
| `prisma/migrations/20261203062528_add_document_file_data/migration.sql` | Migration | Adds binary `fileData` (`BYTEA`) storage column to `documents`. |
| `prisma/migrations/20261204070106_add_property_boundary/migration.sql` | Migration | Adds GeoJSON `boundary` (`JSONB`) column to `properties`. |

### 8.2 Backend Application (`server/src/` — 43 Files)

#### Core Entry, Config, Middleware, Validators & Utils (11 Files)
| File Path | Layer | Key Exports / Responsibilities & Data Flow |
|---|---|---|
| `server/src/app.ts` | Server Entry | Configures Helmet, dynamic CORS, dual-tier `express-rate-limit` (general & `/api/auth`), Multer error mapping, `/api/health`, and mounts 14 route prefixes (`/api/auth`, `/properties`, `/documents`, `/applications`, `/officer`, `/admin`, `/notifications`, `/ai`, `/roads`, `/kyc`, `/acquisitions`, `/building-permissions`, `/public`, `/ledger`). |
| `server/src/config/database.ts` | Persistence | Exports singleton `PrismaClient` instance used across all controllers, services, and seed scripts. |
| `server/src/middleware/auth.ts` | Security Middleware | `authenticate` + `AuthRequest` interface; validates Bearer JWT signature and active `User` lookup in PostgreSQL. |
| `server/src/middleware/authorize.ts` | Security Middleware | `authorize(...roles)` RBAC guard factory returning HTTP `403` when `req.user.role` is unauthorized. |
| `server/src/middleware/upload.ts` | Upload Middleware | Multer `memoryStorage()` filter permitting `.pdf`, `.jpg`, `.jpeg`, `.png` up to 10 MB in memory buffers. |
| `server/src/validators/authValidator.ts` | Validation | `registerValidator`, `loginValidator` using `express-validator` for email and password strength rules. |
| `server/src/validators/propertyValidator.ts` | Validation | `propertyValidator` validating `surveyNumber`, `propertyType`, `area`, `areaUnit`, `address`, `district`, `state`, and coordinate bounds. |
| `server/src/utils/generateRef.ts` | Utility | `generateApplicationNumber()` creating `GT-{YEAR}-{5-DIGIT}` reference identifiers. |
| `server/src/utils/response.ts` | Utility | `sendSuccess` (with BigInt-to-string serializer) and `sendError` standardized JSON envelope helpers. |
| `server/src/utils/spatialOverlap.ts` | Spatial Engine | `normalizeBoundaryPoints`, `toClosedGeoJsonPolygon`, `detectBoundaryOverlaps` enforcing point-in-polygon, 1m line-distance, and Turf intersection checks. |
| `server/src/utils/ulpin.ts` | Identifier Engine | `mintUlpinFromCentroid` generating deterministic 14-digit Bhu-Aadhaar ULPIN strings from state LGD codes and WGS84 centroids. |

#### Services & Controllers (14 Files)
| File Path | Layer | Key Exports & Responsibilities |
|---|---|---|
| `server/src/services/blockchainService.ts` | Cryptographic Service | `GENESIS_PREVIOUS_HASH`, `computeSha256Hex`, `canonicalJsonHash`, `computeBlockHash`, `appendLedgerBlock`, `verifyLedgerChain`. |
| `server/src/services/bandhkamAiService.ts` | Compliance Service | `evaluateBuildingDcrRules` (deterministic UDCPR FSI/setback/fee engine) + `runAiBandhkamScrutiny` (multimodal Gemini + deterministic fallback `buildDeterministicAiFallback`). |
| `server/src/controllers/authController.ts` | Auth Controller | `register` (blocks self-registration as `ADMIN`), `login` (enforces `expectedRole`), `logout`, `getMe`, `updateMyProfile`. |
| `server/src/controllers/propertyController.ts` | Parcel Controller | `getNearbyBoundaries` (citizen-scoped for `USER`), `checkBoundaryOverlap`, `addProperty`, `getProperties`, `getPropertyById`, `updateProperty`, `deleteProperty`, `requestPropertyDeletion`, `getDeletionRequests`, `resolvePropertyDeletion`, `updatePropertyEncumbrance`. |
| `server/src/controllers/documentController.ts` | Document Controller | `uploadDocument` (stores buffer + SHA-256 + `customLabel` + `note`), `getDocumentById`, `viewDocumentFile` (streams `fileData` or dynamic minimal PDF fallback), `deleteDocument`, `reviewDocument`, `verifyDocumentIntegrity`. |
| `server/src/controllers/applicationController.ts` | Workflow Controller | `submitApplication`, `getApplications`, `getApplicationById`, `trackApplicationStatus`, `resubmitApplication` (`ADDITIONAL_INFO_REQUIRED` $\rightarrow$ `RESUBMITTED`). |
| `server/src/controllers/officerController.ts` | Officer Controller | `getOfficerApplications`, `assignApplication`, `submitReview` (mints ULPIN + anchors `LedgerBlock` on `APPROVED`), `updateApplicationStatus`. |
| `server/src/controllers/adminController.ts` | Admin Controller | `getUsers`, `updateUserRole`, `updateUserRegion`, `getRecommendedOfficers` (spatial-workload ranking), `adminOverrideApplication`, `getUserActivity`, `getSanctions` (`BANDHKAM` / `GOVT` / `NA`), `getReports`, `getAuditLogs`. |
| `server/src/controllers/buildingController.ts` | Permit Controller | `preCheckBuildingPermission`, `submitBuildingPermission` (enforces Approved + Clear Encumbrance + NA Order gates), `getBuildingPermissions`, `getBuildingPermissionById`, `officerScrutinyBuildingPermission`, `authorityDecisionBuildingPermission` (`ccIssuedAt`), `updateBuildingStage` (`PLINTH_VERIFIED` $\rightarrow$ `OCCUPANCY_GRANTED` + `ocIssuedAt`). |
| `server/src/controllers/acquisitionController.ts` | Acquisition Controller | `analyzeAcquisition`, `createAcquisition` (with BBox fast-reject + `GOVT_ACQUISITION_FREEZE`), `verifyAcquisition`, `publishAcquisition`, `getAcquisitions`, `getAcquisitionById`, `deleteAcquisition`, `getAcquisitionClaims`, `submitAcquisitionClaim`, `resolveAcquisitionClaim`. |
| `server/src/controllers/kycController.ts` | Identity Controller | `initiateKyc` (`DIGILOCKER_OAUTH` / `DIGILOCKER_SANDBOX`), `verifyKyc` (generates SHA-256 `kycReferenceHash`). |
| `server/src/controllers/notificationController.ts` | Alert Controller | `getNotifications`, `markAsRead`, `markAllAsRead`. |
| `server/src/controllers/aiController.ts` | Assistant Controller | `chatWithAssistant` (populates optional user parcel/permit context + multilingual EN/MR/HI Gemini + structured offline fallback). |
| `server/src/controllers/roadController.ts` | Legacy Road Controller | `analyzeRoadCorridor`, `createRoadCorridor`, `getRoadCorridors`, `getRoadCorridorById`, `deleteRoadCorridor` retained for `/roads` backwards compatibility. |

#### Express Routes & Seed Scripts (18 Files)
| File Path | Layer | Endpoints / Execution Purpose |
|---|---|---|
| `server/src/routes/authRoutes.ts` | Route Module | `/register`, `/login`, `/logout`, `/me` (`GET`/`PATCH`). |
| `server/src/routes/propertyRoutes.ts` | Route Module | `/nearby-boundaries`, `/deletion-requests`, `/check-overlap`, CRUD, `/:id/request-deletion`, `/:id/resolve-deletion`, `/:id/encumbrance`. |
| `server/src/routes/documentRoutes.ts` | Route Module | `/`, `/upload`, `/:id/verify-integrity`, `/:id/view`, `/:id/file`, `/:id/download`, `/:id`, `/:id/review`. |
| `server/src/routes/applicationRoutes.ts` | Route Module | `/`, `/:id`, `/:id/status`, `/:id/resubmit`. |
| `server/src/routes/officerRoutes.ts` | Route Module | `/applications`, `/applications/:id/assign`, `/applications/:id/review`, `/applications/:id/status`. |
| `server/src/routes/adminRoutes.ts` | Route Module | `ADMIN`-locked `/users`, `/users/:id/role`, `/users/:id/region`, `/users/:id/activity`, `/applications/:id/recommended-officers`, `/applications/:id/override`, `/sanctions`, `/reports`, `/audit-logs`. |
| `server/src/routes/buildingRoutes.ts` | Route Module | `/pre-check`, `/`, `/:id`, `/:id/officer-scrutiny`, `/:id/authority-decision`, `/:id/stage`. |
| `server/src/routes/acquisitionRoutes.ts` | Route Module | `/analyze`, `/`, `/:id/publish`, `/:id/verify`, `/:id/claims`, `/claims/:claimId/resolve`. |
| `server/src/routes/kycRoutes.ts` | Route Module | `/initiate`, `/verify`. |
| `server/src/routes/notificationRoutes.ts` | Route Module | `/`, `/read-all`, `/:id/read`. |
| `server/src/routes/aiRoutes.ts` | Route Module | `POST /chat`. |
| `server/src/routes/publicRoutes.ts` | Route Module | Public aggregate `GET /stats` + `ADMIN`-only `GET /parcels/search`. |
| `server/src/routes/ledgerRoutes.ts` | Route Module | Read-only `GET /` (paginated/searchable blocks) + `GET /verify`. |
| `server/src/routes/roadRoutes.ts` | Route Module | Legacy `/roads` corridor endpoints (`analyze`, CRUD). |
| `server/src/seed.ts` | Seed Script | Full clean reset seeding Pune core users (`admin`, Pune & Nashik officers, 4 citizens), Pirangut parcels, documents, Bandhkam application, and Genesis ledger blocks. |
| `server/src/seedNashikDemo.ts` | Seed Script | Additive non-destructive script adding 2 Nashik citizens & 10 Gangapur-Makhmalabad parcels with 30m Turf buffer gap enforcement. |
| `server/src/seedMultiCityBatch.ts` | Seed Script | Additive script seeding 20 non-overlapping parcels across Kondhwa/Undri, Hinjewadi Phase 2, and Gangapur/Panchavati. |
| `server/src/pruneTo200.ts` | Maintenance Script | Transactional pruner preserving core/permit/claim/encumbered parcels and balancing excess records cleanly to 200 total parcels. |

### 8.3 Frontend Application (`src/` — 59 Files)

#### Entry, Context, Types & Utilities (11 Files)
| File Path | Layer | Role & Key Exports |
|---|---|---|
| `src/main.tsx` | App Bootstrap | Mounts React 18 root into `#root`. |
| `src/App.tsx` | Router & RBAC | Lazy-loaded `Routes`, `ProtectedRoute`, and strict role guards (`USER`, `VERIFICATION_OFFICER`, `ADMIN`) wrapping `ErrorBoundary` + `Layout`. |
| `src/index.css` | Styling | Tailwind CSS setup, Leaflet tile/label rules, custom mint-emerald light/dark tokens. |
| `src/vite-env.d.ts` | TypeScript Env | Vite client type declarations. |
| `src/types/index.ts` | Type System | Domain interfaces (`User`, `Property`, `Application`, `BuildingPermission`, `GovernmentAcquisition`, `AcquisitionClaim`, `LedgerBlock`, `LedgerChainVerification`, `DocumentIntegrityResult`, `SanctionedRegistryRecord`, `PublicGovernanceStats`, etc.). |
| `src/context/AuthContext.tsx` | State Context | Stores JWT token & active `User`, login/register/logout/refresh handlers. |
| `src/context/ThemeContext.tsx` | UI Context | Manages `light` / `dark` theme persistence in `localStorage`. |
| `src/context/ToastContext.tsx` | UI Context | Renders floating notifications (`showToast`) and promise-based in-app confirm dialogs (`confirm`). |
| `src/utils/geoArea.ts` | Geo Utility | Client WGS84 spherical geodesic area calculator and multi-unit converter (`Acres`, `Guntha`, `Hectares`, `Sq.m`, `Sq.ft`). |
| `src/utils/qrCode.ts` | Crypto/UI Utility | Zero-dependency Version 1–6 Byte-mode Reed-Solomon QR matrix generator (`generateQrMatrix`). |
| `src/utils/spatialOverlap.ts` | Geo Utility | Client Turf.js real-time overlap & 1m edge conflict checker (`detectClientBoundaryOverlaps`, `collectConflictingCornerIndices`). |

#### API Services (13 Files)
| File Path | Layer | Exported Client Service & API Target |
|---|---|---|
| `src/services/api.ts` | HTTP Client | Shared Axios instance with Bearer JWT interceptor, 30s timeout, and 401 handler. |
| `src/services/authService.ts` | API Service | Calls `/auth/register`, `/auth/login` (with `expectedRole`), `/auth/me`, `/auth/logout`. |
| `src/services/propertyService.ts` | API Service | Calls `/properties/*` (`nearby-boundaries`, `check-overlap`, CRUD, deletion requests, `encumbrance`). |
| `src/services/documentService.ts` | API Service | Calls `/documents/*` (`upload` with `customLabel`/`note`, blob fetch, `review`, `verify-integrity`). |
| `src/services/applicationService.ts` | API Service | Calls `/applications/*` (submit, list, track, resubmit). |
| `src/services/buildingService.ts` | API Service | Calls `/building-permissions/*` (`pre-check`, submit, list, officer scrutiny, authority decision, stage updates). |
| `src/services/acquisitionService.ts` | API Service | Calls `/acquisitions/*` (`analyze`, create, `verify`, `publish`, claims submit/resolve). |
| `src/services/kycService.ts` | API Service | Calls `/kyc/initiate` and `/kyc/verify`. |
| `src/services/ledgerService.ts` | API Service | Calls `GET /ledger` and `GET /ledger/verify`. |
| `src/services/notificationService.ts` | API Service | Calls `/notifications` (`list`, `read`, `read-all`). |
| `src/services/publicService.ts` | API Service | Calls `GET /public/stats` and `GET /public/parcels/search` (`ADMIN` only). |
| `src/services/aiService.ts` | API Service | Calls `POST /ai/chat`. |
| `src/services/roadService.ts` | API Service | Legacy calls to `/roads/*`. |

#### Shared Components & Map Modules (17 Files)
| File Path | Layer | Functionality |
|---|---|---|
| `src/components/layout/Layout.tsx` | Layout | Responsive shell wrapping authenticated sidebar + notification header or public navbar with `pb-24` clearance. |
| `src/components/layout/Navbar.tsx` | Layout | Top public navigation bar & brand mark. |
| `src/components/layout/Sidebar.tsx` | Layout | Strictly role-isolated left navigation drawer (`USER`, `VERIFICATION_OFFICER`, `ADMIN`). |
| `src/components/common/GeoTrustLogo.tsx` | Common UI | Vector emblem and logotype component. |
| `src/components/common/StatusBadge.tsx` | Common UI | Semantic Mint/Sand/Coral/Sky status pill renderer (`React.memo`). |
| `src/components/common/KycBadge.tsx` | Common UI | Verified DigiLocker Citizen Identity badge. |
| `src/components/common/LoadingSpinner.tsx` | Common UI | Accessible workspace spinner with status message. |
| `src/components/common/ErrorBoundary.tsx` | Common UI | React error boundary preventing white-screen runtime failures. |
| `src/components/common/NotificationBell.tsx` | Common UI | Unread badge & slide-down live notifications panel. |
| `src/components/common/ThemeToggle.tsx` | Common UI | Floating Mint-Emerald Light/Dark switcher. |
| `src/components/common/DocumentViewerModal.tsx` | Modal | Auth-blob PDF iframe & zoomable image previewer with SHA-256 live `Verify File Integrity` button. |
| `src/components/common/VerificationCertificateModal.tsx` | Modal | Printable official Land Verification Certificate embedding ULPIN, polygon coords, geodesic areas, and Reed-Solomon QR matrix. |
| `src/components/ai/GeoTrustChatbot.tsx` | Assistant UI | Compact `w-12 h-12` (`z-[1030]`) floating dock & 3-language (`EN \| मराठी \| हिंदी`) drawer. |
| `src/components/map/MapLocationSearch.tsx` | GIS Control | Geocoding search input (OpenStreetMap Nominatim + Maharashtra fallback cities) + quick-jump city pills + `MapFlyController`. |
| `src/components/map/PropertyMap.tsx` | GIS Map | Canvas-enabled Leaflet viewer (`PropertyMap`) & interactive corner-dragging/undo polygon editor (`BoundaryPickerMap`) with zoom-gated labels (`>= 14`). |
| `src/components/map/AcquisitionMap.tsx` | GIS Map | Canvas-enabled Leaflet map displaying registered parcels, acquisition buffers/polygons, crimson intersection slices, and zoom-gated labels. |
| `src/components/map/RoadCorridorMap.tsx` | GIS Map | Legacy centerline + road buffer GIS inspector for `/roads`. |

#### Pages (18 Files)
| File Path | Route | Audience & Functional Responsibilities |
|---|---|---|
| `src/pages/HomePage.tsx` | `/` | Hero showcase, workflow stepper, live aggregate telemetry (`GET /api/public/stats`), and governance capability pillars. |
| `src/pages/LoginPage.tsx` | `/login` | Multi-role portal tabs (`USER`, `VERIFICATION_OFFICER`, `ADMIN`) with `expectedRole` enforcement, interactive role preview card, and Caps Lock warning. |
| `src/pages/RegisterPage.tsx` | `/register` | Citizen & Officer registration with optional `assignedRegion` selector (`ADMIN` barred from self-registration). |
| `src/pages/DashboardPage.tsx` | `/dashboard` | Citizen summary KPIs, active acquisition alert banners (dismissed on claim disbursal), and quick actions. |
| `src/pages/PropertiesPage.tsx` | `/properties` | Citizen parcel portfolio, 14-digit ULPIN/encumbrance badges, document uploader/viewer, deletion request form, and QR certificate modal. |
| `src/pages/AddPropertyPage.tsx` | `/properties/add` | Interactive satellite parcel drawer (`Undo Last Point`, drag handles, live overlap check, GPS center), Chaturseem/Khata/Land-Use inputs, and labeled document queuing. |
| `src/pages/ApplicationsPage.tsx` | `/applications` | Checklist-driven application submission with camera capture, dropzone, custom labels/notes, and status list. |
| `src/pages/TrackApplicationPage.tsx` | `/applications/:id/track` | Visual timeline tracker, status history, `ADDITIONAL_INFO_REQUIRED` resubmission form, and QR certificate launcher. |
| `src/pages/OfficerDashboardPage.tsx` | `/officer` | Assigned verification queue + citizen parcel deletion request approval/rejection console. |
| `src/pages/ReviewApplicationPage.tsx` | `/officer/applications/:id/review` | Parcel boundary map, per-document `Accept`/`Reject` review + viewer, encumbrance lock manager, and verification verdict submission. |
| `src/pages/AdminDashboardPage.tsx` | `/admin` | Platform analytics, assignment queue, **Sanctioned Registry** filter table (`BANDHKAM` / `GOVT` / `NA`), full dossier inspection modal with regional officer recommendations, and audit log viewer. |
| `src/pages/AdminUsersPage.tsx` | `/admin/users` | User/role table, officer jurisdiction editor, and chronological per-user/officer activity log inspector drawer. |
| `src/pages/BuildingPermissionsPage.tsx` | `/building-permissions` | 5-stage UDCPR Bandhkam Parwanagi portal (Citizen FSI/DCR pre-check + apply, Officer scrutiny & Plinth check, Admin CC/OC issuance + printable QR certificate). |
| `src/pages/AcquisitionPage.tsx` | `/acquisitions` | Role-scoped RFCTLARR portal: Admin polygon/corridor/100%-full-plot drawing & award publishing, Officer verification & payout disbursal, and Citizen compensation/objection filing. |
| `src/pages/PublicPortalPage.tsx` | `/verify-land` | `ADMIN`-locked Universal Land & ULPIN Registry Explorer rendering all database parcels on a color-coded Canvas map with click-to-inspect sync and Fit All / Focus controls. |
| `src/pages/LedgerExplorerPage.tsx` | `/ledger` | Searchable sequential SHA-256 blockchain block explorer with live full-chain verification button (`verifyLedgerChain`). |
| `src/pages/ProfilePage.tsx` | `/profile` | User profile & officer metadata editor (`phone`, `designation`, `employeeBadgeId`, `officeAddress`, `assignedRegion`) + DigiLocker Consent/OTP e-KYC workflow. |
| `src/pages/RoadCorridorPage.tsx` | `/roads` | Legacy linear road alignment analyzer retained cleanly for backwards route compatibility. |

---

## 9. Core Algorithms, Mathematical Formulations & State Machines

### 9.1 Sequential Permissioned Blockchain Hash-Chain & Document Digest (`blockchainService.ts`, `documentController.ts`)
- **Document Binary Digest:** Upon upload or seed, raw binary `fileData` produces $\text{fileSha256} = \text{SHA256}(\text{fileBytes}) \in \{0..9a..f\}^{64}$. Live verification recomputes $\text{SHA256}(\text{fileData})$ and classifies `MATCH`, `TAMPERED`, or `UNHASHED_LEGACY`.
- **Canonical Payload Digest:** JSON event payloads undergo recursive lexicographic key sorting prior to stringification (`canonicalJsonHash`) so field ordering never invalidates block digests:
  $$\text{payloadHash} = \text{SHA256}(\text{canonicalJson}(\text{payload}))$$
- **Chained Block Hash:** Starting from Genesis ($\text{previousHash}_1 = \texttt{"0"} \times 64$), each block $i \ge 1$ binds sequence index, link pointer, UTC ISO timestamp, actor role, domain event type, entity UUID, and payload digest:
  $$\text{blockHash}_i = \text{SHA256}\Big(i \,\|\, \text{"|"} \,\|\, \text{previousHash}_i \,\|\, \text{"|"} \,\|\, t_{\text{ISO}} \,\|\, \text{"|"} \,\|\, \text{actorRole} \,\|\, \text{"|"} \,\|\, \text{eventType} \,\|\, \text{"|"} \,\|\, \text{entityId} \,\|\, \text{"|"} \,\|\, \text{payloadHash}\Big)$$
- **Integrity Audit (`verifyLedgerChain`):** Iterates ascending over `blockIndex` $1..N$, asserting contiguous indexing ($b.\text{blockIndex} = i + 1$), unbroken hash linkage ($b.\text{previousHash} = \text{blockHash}_{i-1}$), and exact `blockHash` recomputation equality.

### 9.2 Deterministic 14-Digit Bhu-Aadhaar (`ULPIN`) Minting (`ulpin.ts`)
$$\text{ULPIN} = \text{StateLGD}_{2} \;\Vert\; \text{pad}_{6}\!\left(\left\lfloor |\phi_{\text{cent}}| \times 10^4 \right\rfloor \bmod 10^6\right) \;\Vert\; \text{pad}_{6}\!\left(\left\lfloor |\lambda_{\text{cent}}| \times 10^4 \right\rfloor \bmod 10^6\right)$$
- Defaults to Maharashtra LGD code `"27"` (supporting multi-state mappings `"29"`, `"24"`, `"09"`, `"23"`, `"36"`, `"08"`), falling back to SHA-256 modulo $10^{12}$ when coordinates are absent.

### 9.3 WGS84 Geodesic Area & Topological Overlap Detection (`geoArea.ts`, `spatialOverlap.ts`)
- **Spherical Geodesic Area:** Using Earth semi-major radius $R = 6,378,137\text{ m}$ over ordered vertices $[(\phi_i, \lambda_i)]$ in radians:
  $$A_{\text{sq.m}} = \left|\frac{R^2}{2}\sum_{i=0}^{n-1}(\lambda_{i+1} - \lambda_i)\big(2 + \sin\phi_i + \sin\phi_{i+1}\big)\right|$$
- **Regional Unit Conversions:** $1\text{ Acre} = 4046.8564224\text{ m}^2 = 40\text{ Guntha} = 43,560\text{ sq.ft} \approx 0.4046856\text{ Hectare}$.
- **Multi-Rule Encroachment Test:** Flags conflicts whenever any vertex falls inside an existing polygon (`booleanPointInPolygon`), lies within `1.0 m` (`pointToLineDistance <= 1`), or satisfies `booleanOverlap || booleanIntersects || booleanContains || booleanWithin` with intersection area $> 0.1\text{ m}^2$.

### 9.4 Spatial-Workload Regional Officer Routing (`adminController.ts`)
- Evaluates every active `VERIFICATION_OFFICER` starting from baseline score $S_0 = 50$:
  - **Jurisdiction Match:** $+36$ if parcel address/district/taluka/village text matches `assignedRegion`; otherwise computes great-circle distance $d$ via Haversine (`R = 6371 km`): $+26$ for $d \le 60\text{ km}$, $+14$ for $d \le 160\text{ km}$, $+0$ cross-region.
  - **Active Queue Adjustment:** $+14$ ($0$ pending), $+9$ ($1$–$2$ pending), $+3$ ($3$–$5$ pending), $-6$ ($>5$ pending).
  - **Clamped Score:** $S = \min(99, \max(15, S_{\text{raw}}))$.

### 9.5 Automated UDCPR / DCR Building Compliance (`bandhkamAiService.ts`)
- **Road-Width FSI Tiers:** $<9\text{ m} \rightarrow 1.10$, $[9,12)\text{ m} \rightarrow 1.50$, $[12,18)\text{ m} \rightarrow 2.00$, $\ge 18\text{ m} \rightarrow 2.50$ (plus $+0.25$ for `NA_COMMERCIAL`/`INDUSTRIAL` on $\ge 12\text{ m}$ roads, capped at $2.75$).
- **Constraints:** $\text{proposedFsi} = \frac{A_{\text{built-up}}}{A_{\text{plot}}} \le \text{permissibleFsi}$; Ground Coverage $\le 50\%$ (Residential) or $60\%$ (Commercial/Industrial); Front Setback $\ge 4.5\text{ m}$ ($\ge 12\text{ m}$ road) else $\ge 3.0\text{ m}$; Rear/Sides $\ge 1.5\text{ m}$; Max Height $\min(45, 1.5 \times W_{\text{road}} + 3.0)\text{ m}$; Rainwater Harvesting mandatory for $A_{\text{plot}} \ge 300\text{ m}^2$.
- **Development Fee (`₹`):** $F = \text{round}(A_{\text{built-up}} \times r_{\text{type}} + 2500)$ where $r_{\text{type}} \in \{150, 275, 90, 25\}$.

### 9.6 RFCTLARR 2013 Spatial Compensation & Fast-Reject Engine (`acquisitionController.ts`)
- **BBox Fast-Reject:** Rejects non-overlapping property polygons via 4-bound `[minLng, minLat, maxLng, maxLat]` checks before invoking Turf `intersect`.
- **Compensation & Severity:**
  $$\text{BaseCompensation} = A_{\text{affected, sq.m}} \times \text{ratePerSqm}, \qquad \text{TotalCompensation} = \text{BaseCompensation} \times \text{multiplierFactor} \times \left(1 + \frac{\text{solatiumPercent}}{100}\right)$$
  Severity buckets: $\ge 85\%$ (`FULL_ACQUISITION`), $[25\%, 85\%)$ (`MAJOR_IMPACT`), $< 25\%$ (`PARTIAL_WIDENING`).

### 9.7 Core Governance State Machines

```mermaid
stateDiagram-v2
  [*] --> SUBMITTED: Citizen Submits Parcel + Docs
  SUBMITTED --> UNDER_REVIEW: Admin Assigns Officer
  UNDER_REVIEW --> ADDITIONAL_INFO_REQUIRED: Officer Requests Clarity
  ADDITIONAL_INFO_REQUIRED --> RESUBMITTED: Citizen Re-uploads Docs
  RESUBMITTED --> UNDER_REVIEW: Officer Resumes Audit
  UNDER_REVIEW --> APPROVED: Verify Boundary + Mint 14-digit ULPIN + LedgerBlock
  UNDER_REVIEW --> REJECTED: Discrepancy Found
```

```mermaid
stateDiagram-v2
  [*] --> BP_SUBMITTED: Approved + CLEAR Title + NA Check Passed
  BP_SUBMITTED --> CLARIFICATION_REQUIRED: Officer Queries Plan
  BP_SUBMITTED --> OFFICER_RECOMMENDED: Officer Verifies DCR & Site
  OFFICER_RECOMMENDED --> COMMENCEMENT_APPROVED: Admin Grants CC (ccIssuedAt)
  COMMENCEMENT_APPROVED --> PLINTH_VERIFIED: Officer Certifies Plinth Stage
  PLINTH_VERIFIED --> OCCUPANCY_GRANTED: Officer/Admin Grants OC (ocIssuedAt) + LedgerBlock
```

---

## 10. Suggested Patent Claim Angles

1. **Claim Angle 1 — Real-Time Client/Server Topological Parcel Isolation & Encroachment Gate (System & Method):**
   - A geospatial land registration method wherein a client canvas editor executes vertex-level point-in-polygon and 1-meter line-proximity checks during pointer-drag events, highlights exact overlapping sub-polygons in real time, enforces server-side Turf topological intersection rejection (`HTTP 409`), and strictly scopes background parcel visibility for citizen accounts while still computing global overlap safety against all active registered parcels.
2. **Claim Angle 2 — Dual-Layer Binary Document Digest & Canonical Hash-Chain Verification:**
   - A land governance integrity mechanism storing raw binary deeds alongside ingestion-time SHA-256 hashes while anchoring every title, encumbrance lock, sanction, and acquisition state transition into a database-backed permissioned `LedgerBlock` sequence computed over deterministically key-sorted canonical JSON payloads, enabling unified single-click detection of both binary file modification (`TAMPERED`) and relational database row mutation.
3. **Claim Angle 3 — Title-Encumbrance-Gated Building Permission Automation:**
   - A municipal development governance engine combining centroid-derived deterministic 14-digit spatial indexing (`ULPIN`), live encumbrance state locks (`BANK_MORTGAGE`, `COURT_STAY`, `GOVT_ACQUISITION_FREEZE`), conditional land-use NA conversion document enforcement, and road-width-parameterized UDCPR FSI/setback compliance verification linked to physical construction stages (CC $\rightarrow$ Plinth $\rightarrow$ OC).
4. **Claim Angle 4 — Spatial Compulsory Acquisition Freeze & Dual-Mode Boundary Clipping:**
   - An infrastructure acquisition engine using O(1) bounding-box pre-filtered polygon clipping and buffered linear corridor intersection to automatically compute proportional statutory compensation (multiplier + solatium), place `GOVT_ACQUISITION_FREEZE` construction locks on affected parcels, and conditionally dismiss landowner impact alerts upon UTR payout disbursal.
5. **Claim Angle 5 — Spatial-Workload Verification Officer Matching:**
   - A case-routing engine ranking land verification officers quantitatively via a composite score combining jurisdiction matching, geodesic Haversine distance between parcel centroids and regional office coordinates, and dynamic active-queue backlog penalties.
