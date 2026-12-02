# GeoTrust – Land Governance Platform

A web-based land governance and property verification platform built strictly according to the specifications in `PRD.md`, `SRS.md`, `UIUX.md`, `DDD.md`, `TAD.md`, `API-doc.md`, and `TAC.md`.

---

## 🛠️ Tech Stack

- **Frontend:** React 18, TypeScript, Tailwind CSS, Leaflet & React-Leaflet, Axios, React Router v6
- **Backend:** Node.js, Express.js, TypeScript, Prisma ORM, JWT, Bcrypt, Multer, Helmet
- **Database:** PostgreSQL (with Prisma Schema for 9 tables)

---

## 📂 Project Structure

```
GeoTrust/
├── prisma/
│   └── schema.prisma          # Full Prisma schema (9 tables, enums, relations)
├── server/                    # Node.js + Express backend API
│   ├── src/
│   │   ├── config/            # Prisma client singleton
│   │   ├── controllers/       # Auth, Property, Document, Application, Officer, Admin, Notification
│   │   ├── middleware/        # JWT auth, RBAC authorize, Multer upload
│   │   ├── routes/            # Express route routers
│   │   ├── utils/             # JSON response wrappers, reference generators
│   │   ├── validators/        # Express-validator input checks
│   │   └── app.ts             # Express application entrypoint
│   ├── package.json
│   └── tsconfig.json
├── src/                       # React 18 Frontend
│   ├── components/
│   │   ├── common/            # StatusBadge, LoadingSpinner
│   │   ├── layout/            # Navbar, Sidebar, Layout
│   │   └── map/               # PropertyMap (Leaflet GIS)
│   ├── context/               # AuthContext
│   ├── pages/                 # Home, Login, Register, Dashboard, Properties, AddProperty,
│   │                          # Applications, TrackApplication, OfficerDashboard, ReviewApplication,
│   │                          # AdminDashboard, AdminUsers
│   ├── services/              # Axios API service wrappers
│   ├── types/                 # TypeScript type definitions
│   ├── App.tsx                # Role-guarded routing
│   ├── main.tsx               # React DOM entry
│   └── index.css              # Tailwind + Leaflet styles
├── uploads/                   # Uploaded document storage (.gitkeep)
├── package.json               # Root frontend package.json
├── vite.config.ts             # Vite configuration with API proxy
├── tailwind.config.js         # Tailwind theme matching UIUX.md
├── tsconfig.json              # Frontend TypeScript configuration
├── .env.example               # Environment variables template
├── CODE_EXPLANATION.md        # Comprehensive explanation of all code written
└── README.md                  # This file
```

---

## 🚀 Getting Started

### 1. Prerequisites
- **Node.js**: v18.0.0 or higher
- **PostgreSQL**: v14.0 or higher running locally or in the cloud

### 2. Environment Setup
Copy `.env.example` to `server/.env`:
```bash
cd server
cp ../.env.example .env
```
Edit `.env` and set your PostgreSQL credentials and JWT secret:
```env
DATABASE_URL="postgresql://postgres:yourpassword@localhost:5432/geotrust"
JWT_SECRET="your-super-secret-jwt-key"
PORT=5000
NODE_ENV="development"
FRONTEND_URL="http://localhost:5173"
UPLOAD_DIR="uploads"
```

### 3. Install Dependencies & Setup Database

#### Install Backend & Run Migrations:
```bash
cd server
npm install
npx prisma generate
npx prisma migrate dev --name init
```

#### Install Frontend:
```bash
cd ..
npm install
```

### 4. Running the Development Servers

#### Start Backend (Port 5000):
```bash
cd server
npm run dev
```

#### Start Frontend (Port 5173):
```bash
# In the root directory (GeoTrust/):
npm run dev
```

Visit **`http://localhost:5173`** in your browser.

---

## 👤 Default Roles & Workflows

1. **USER (Citizen / Property Owner):**
   - Register and login
   - Add property records with coordinates & location details
   - View land parcels on an interactive Leaflet map
   - Upload supporting property documents (PDF, JPG, PNG <= 10MB)
   - Submit verification applications and track progress history

2. **VERIFICATION_OFFICER:**
   - Access the officer review queue
   - Inspect property records and attached documents
   - Submit formal verdicts (Recommend Approval, Approve, Request Additional Info, Recommend Rejection, Reject)
   - Add official inspection remarks

3. **ADMIN:**
   - View platform-wide statistics (users, properties, application statuses)
   - Access security audit logs (100 recent actions)
   - Promote users to `VERIFICATION_OFFICER` or `ADMIN`
