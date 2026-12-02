# GeoTrust Platform – Code Architecture & Explanation

This document explains what every file and module created in the **GeoTrust Land Governance Platform** does, how the layers interact, and how each component maps directly to the requirements in `PRD.md`, `SRS.md`, `UIUX.md`, `DDD.md`, `TAD.md`, `API-doc.md`, and `TAC.md`.

---

## 🏗️ 1. Database Layer (`prisma/schema.prisma`)

The database schema implements all 9 PostgreSQL tables defined in `DDD.md`:

1. **`User` (`users` table):**
   - Stores user accounts with UUID primary keys, encrypted `passwordHash`, role (`USER`, `VERIFICATION_OFFICER`, `ADMIN`), and contact information.
   - Enforces unique emails and tracks timestamps.

2. **`Property` (`properties` table):**
   - Stores land parcel metadata: `surveyNumber`, `propertyType`, `area`, `areaUnit`, physical address (`village`, `taluka`, `district`, `state`, `pincode`), and decimal `latitude`/`longitude` for GIS mapping.
   - Tied to `User` as owner and creator.

3. **`Application` (`applications` table):**
   - Represents formal requests to verify a property parcel.
   - Tracks unique reference number (`GT-YYYY-XXXXX`), status workflow (`SUBMITTED`, `UNDER_REVIEW`, `ADDITIONAL_INFO_REQUIRED`, `RESUBMITTED`, `APPROVED`, `REJECTED`), and assigned officer.

4. **`Document` (`documents` table):**
   - Stores file metadata: `fileName`, `storagePath` (internal path, never exposed directly to clients), `mimeType`, `fileSize`, `documentType`, and review status.

5. **`ApplicationDocument` (`application_documents` table):**
   - Many-to-many junction table linking uploaded documents to specific verification applications.

6. **`VerificationRecord` (`verification_records` table):**
   - Stores formal inspection findings, decision verdicts, and officer remarks for each verification session.

7. **`ApplicationStatusHistory` (`application_status_history` table):**
   - Immutable audit trail recording every status change of an application, who changed it, and why.

8. **`Notification` (`notifications` table):**
   - In-app notification messages sent to users whenever an application is assigned or changes state.

9. **`AuditLog` (`audit_logs` table):**
   - Security activity ledger tracking sensitive actions (role updates, property creations, reviews) with timestamps and user references.

---

## ⚙️ 2. Backend API Architecture (`server/src/`)

### A. Configuration & Utilities
- **`config/database.ts`**: Provides a singleton `PrismaClient` instance with environment-aware logging (`query`, `info`, `warn`, `error` in development) to prevent connection pool exhaustion.
- **`utils/response.ts`**: Standardizes all HTTP responses to the contract `{ success: boolean, message: string, data: any }`.
- **`utils/generateRef.ts`**: Generates application tracking codes in the human-readable format `GT-{YEAR}-{RANDOM}`.

### B. Middleware
- **`middleware/auth.ts` (`authenticate`)**:
  - Extracts the JWT `Bearer` token from the `Authorization` header.
  - Verifies token signature with `JWT_SECRET`.
  - Confirms user account status in the database and attaches `req.user` (`id`, `email`, `role`, `fullName`) to the request context.
- **`middleware/authorize.ts` (`authorize(...roles)`)**:
  - Role-Based Access Control (RBAC) middleware ensuring that only permitted roles can reach specific routes (e.g. only `VERIFICATION_OFFICER` or `ADMIN`).
- **`middleware/upload.ts` (`upload`)**:
  - Configures Multer for disk storage.
  - Enforces strict file extension filtering (`.pdf`, `.jpg`, `.jpeg`, `.png`) and the 10MB file size limit per SRS §10.3.
  - Generates collision-resistant server-side filenames to prevent path traversal attacks.

### C. Input Validation
- **`validators/authValidator.ts`**: Enforces email format and password strength rules (minimum 8 characters, at least 1 uppercase letter, at least 1 digit).
- **`validators/propertyValidator.ts`**: Validates survey number, area positivity, address fields, and ensures latitude is between -90 and +90 and longitude between -180 and +180.

### D. Controllers
- **`authController.ts`**:
  - `register`: Hashes password with bcrypt (12 salt rounds), checks for duplicate email, creates `USER` account.
  - `login`: Compares bcrypt hash, produces 7-day signed JWT token.
  - `getMe`: Returns authenticated user profile.
  - `logout`: Stateless logout handler.
- **`propertyController.ts`**:
  - `addProperty`: Creates property record and writes an entry into `AuditLog`.
  - `getProperties`: Returns properties with pagination. Non-admins only receive their own parcels; admins see all.
  - `getPropertyById`: Fetches parcel details with ownership authorization check.
  - `updateProperty`: Updates parcel data after ownership verification.
  - `deleteProperty`: Protects parcels with linked verification requests from being deleted.
- **`documentController.ts`**:
  - `uploadDocument`: Saves uploaded file metadata to the database.
  - `getDocumentById`: Returns document metadata (protecting raw storage paths).
  - `deleteDocument`: Removes document record with ownership check.
- **`applicationController.ts`**:
  - `submitApplication`: Validates parcel ownership, generates `GT-YYYY-XXXXX` reference, creates application, logs initial history, and sends an in-app notification.
  - `getApplications`: Role-scoped query (User sees own; Officer sees assigned; Admin sees all).
  - `getApplicationById`: Full detailed view including parcel info, documents, and past verification records.
  - `trackApplicationStatus`: Returns timeline history of all lifecycle transitions.
- **`officerController.ts`**:
  - `getOfficerApplications`: Returns application queue assigned to the requesting officer.
  - `assignApplication`: Admin assigns an application to an officer, transitioning status to `UNDER_REVIEW`.
  - `submitReview`: Records officer findings and automatically updates application status (`REQUEST_INFORMATION` -> `ADDITIONAL_INFO_REQUIRED`, `APPROVED`, etc.).
  - `updateApplicationStatus`: Direct status adjustment with transition history logging.
- **`adminController.ts`**:
  - `getUsers`: Lists all users for management.
  - `updateUserRole`: Modifies a user's role (e.g. promoting a user to `VERIFICATION_OFFICER`) and records an audit log.
  - `getReports`: Generates aggregate counts (total users, properties, applications, and breakdown by status).
  - `getAuditLogs`: Returns the 100 most recent security audit records.
- **`notificationController.ts`**:
  - `getNotifications`: Fetches in-app notifications for the user.
  - `markAsRead`: Marks a notification as read.

### E. Entrypoint (`server/src/app.ts`)
- Secures HTTP headers using `helmet`.
- Restricts cross-origin requests using `cors`.
- Implements two tiers of `express-rate-limit`:
  - 100 requests / 15 minutes for general API routes.
  - 20 requests / 15 minutes for `/api/auth` to mitigate brute-force attempts.
- Mounts all routes under `/api`.
- Sets up global error-handling middleware.

---

## 💻 3. Frontend Architecture (`src/`)

### A. Context & State
- **`src/context/AuthContext.tsx`**:
  - Manages authenticated user state and JWT tokens in `localStorage`.
  - Exposes `login()`, `logout()`, `user`, and `isAuthenticated` via the custom `useAuth()` hook.

### B. API Services (`src/services/`)
- **`api.ts`**: Axios client instance with an interceptor that automatically attaches `Bearer <token>` to requests and redirects to `/login` upon 401 Unauthorized responses.
- **`authService.ts`**: Methods for register, login, logout, and getMe.
- **`propertyService.ts`**: Methods for CRUD operations on land parcels.
- **`applicationService.ts`**: Methods for application submission, retrieval, status tracking, and officer reviews.
- **`documentService.ts`**: Methods for uploading files via `multipart/form-data`.

### C. Components
- **`components/common/StatusBadge.tsx`**:
  - Renders color-coded badges matching `UIUX.md`:
    - `APPROVED` / `ACCEPTED` → Green (`emerald`)
    - `UNDER_REVIEW` → Blue
    - `SUBMITTED` / `PENDING` → Amber
    - `ADDITIONAL_INFO_REQUIRED` → Orange
    - `REJECTED` → Red
- **`components/common/LoadingSpinner.tsx`**: Clean CSS loading animation with optional status text.
- **`components/layout/Navbar.tsx`**: GeoTrust branded top navigation bar with user profile info and logout button.
- **`components/layout/Sidebar.tsx`**: Left sidebar showing navigation links filtered dynamically based on the active role (`USER`, `VERIFICATION_OFFICER`, `ADMIN`).
- **`components/layout/Layout.tsx`**: Main page scaffold integrating `Navbar`, `Sidebar`, and content area.
- **`components/map/PropertyMap.tsx`**:
  - Interactive GIS map built with Leaflet and React-Leaflet.
  - Renders OpenStreetMap tiles and pins markers for each property parcel with coordinates.
  - Clicking a pin opens a popup showing the survey number, area, type, and location.

### D. Pages
1. **`HomePage.tsx`**: Public landing page detailing platform capabilities and legal notice.
2. **`LoginPage.tsx`**: Authentication form with automatic role-based redirect (User → `/dashboard`, Officer → `/officer/dashboard`, Admin → `/admin/dashboard`).
3. **`RegisterPage.tsx`**: User registration form with validation.
4. **`DashboardPage.tsx`**: Citizen home showing summary metrics, parcel map, and recent verification requests.
5. **`PropertiesPage.tsx`**: Full directory of registered properties with interactive GIS map.
6. **`AddPropertyPage.tsx`**: Parcel creation form with automatic device GPS coordinate capture (`navigator.geolocation`).
7. **`ApplicationsPage.tsx`**: Applications list and modal form to apply for verification with document upload.
8. **`TrackApplicationPage.tsx`**: Chronological status timeline for an application showing officer actions and audit notes.
9. **`OfficerDashboardPage.tsx`**: Verification queue displaying assigned applications and review statuses.
10. **`ReviewApplicationPage.tsx`**: Officer review interface displaying applicant data, property specifications, attached documents, and the verdict submission form.
11. **`AdminDashboardPage.tsx`**: Administrative statistics and live security audit log viewer.
12. **`AdminUsersPage.tsx`**: User management console for promoting user roles and managing permissions.
13. **`App.tsx`**: React Router configuration with `ProtectedRoute` guards enforcing role access rules.
