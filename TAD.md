
# 05. Technical Architecture Document

## 1. Introduction

### 1.1 Purpose

The Technical Architecture Document describes the overall technical structure of the GeoTrust Land Governance Platform. It explains how the frontend, backend, database, authentication system, APIs, and external services communicate with one another.

The purpose of this document is to provide a clear technical blueprint for developing, integrating, testing, and maintaining the system.

### 1.2 Project Overview

GeoTrust is a web-based land governance and property verification platform designed to organize property information, manage supporting documents, and facilitate a structured verification workflow.

The platform provides separate interfaces and permissions for different user roles:

- Public Visitor
- Registered User / Property Owner
- Verification Officer
- Administrator

GeoTrust supports digital property information management and verification workflows. It does not independently establish legal ownership or replace official government land records.

---

## 2. System Architecture Overview

GeoTrust follows a three-tier client-server architecture.

The three main layers are:

1. Presentation Layer – Provides the user interface.
2. Application Layer – Handles business logic, authentication, and API requests.
3. Data Layer – Stores and manages application data.

### 2.1 High-Level Architecture Diagram

```mermaid
flowchart TD
    A[Users: Visitor, Registered User, Officer, Admin]

    subgraph P[Presentation Layer]
        B[React Frontend]
        C[TypeScript]
        D[Tailwind CSS]
        E[Leaflet Map Interface]
    end

    subgraph AP[Application Layer]
        F[Node.js and Express Backend]
        G[REST API]
        H[Authentication and RBAC]
        I[Property Management Module]
        J[Verification Workflow Module]
        K[Document Management Module]
        L[Notification and Reporting Module]
    end

    subgraph DL[Data Layer]
        M[PostgreSQL Database]
        N[Prisma ORM]
        O[Document Storage]
    end

    subgraph EX[External Services]
        Q[OpenStreetMap]
        R[Email Service - Optional]
    end

    A --> B
    B --> F
    B --> E
    F --> G
    G --> H
    G --> I
    G --> J
    G --> K
    G --> L
    I --> N
    J --> N
    K --> N
    L --> N
    N --> M
    K --> O
    E --> Q
    L -. Optional .-> R
```

### 2.2 Architecture Description

| Layer | Technology | Responsibility |
|---|---|---|
| Presentation | React, TypeScript | User interface and interaction |
| Styling | Tailwind CSS | Responsive interface design |
| Mapping | Leaflet, OpenStreetMap | Property location visualization |
| Backend | Node.js, Express.js | Server-side processing |
| API | REST API | Communication between frontend and backend |
| Authentication | JWT and Role-Based Access Control | Login and permission management |
| Database | PostgreSQL | Structured data storage |
| ORM | Prisma | Database queries and schema management |
| Document Storage | Local storage or cloud storage | Uploaded document management |

---

## 3. Frontend Technology

### 3.1 React.js

React is used to develop the frontend of GeoTrust.

It provides a component-based architecture, allowing reusable interface elements such as:

- Navigation bars
- Dashboards
- Property cards
- Application tables
- Document upload components
- Status indicators
- Maps
- Forms

### 3.2 TypeScript

TypeScript adds static typing to JavaScript.

It helps maintain consistency in application data, component properties, API responses, and user roles.

### 3.3 Tailwind CSS

Tailwind CSS is used for styling the application.

It supports:

- Responsive layouts
- Consistent spacing and typography
- Reusable styling utilities
- Dashboard layouts
- Mobile-friendly interfaces

### 3.4 Frontend Responsibilities

The frontend is responsible for:

1. Displaying the application interface.
2. Providing registration and login forms.
3. Displaying role-specific dashboards.
4. Allowing users to add and manage property information.
5. Supporting document uploads.
6. Displaying verification application status.
7. Showing property locations on maps.
8. Communicating with the backend through REST APIs.

### 3.5 Frontend Data Flow

1. The user performs an action on the interface.
2. React captures the input.
3. The frontend sends an HTTP request to the backend API.
4. The backend processes the request.
5. The backend returns a response.
6. React updates the interface based on the response.

---

## 4. Backend Technology

### 4.1 Node.js

Node.js provides the JavaScript runtime environment for the backend.

It handles server-side operations and supports communication between the frontend and database.

### 4.2 Express.js

Express.js is used to build the backend server and REST API endpoints.

It manages:

- Incoming HTTP requests
- API routing
- Authentication middleware
- Authorization checks
- Input validation
- Business logic
- Error handling
- Database communication

### 4.3 Backend Modules

| Module | Responsibility |
|---|---|
| Authentication Module | Registration, login, logout, token validation |
| User Module | User profile and account management |
| Property Module | Property creation, viewing, and updating |
| Document Module | Uploading and managing supporting documents |
| Application Module | Verification application submission and tracking |
| Verification Module | Officer review and verification decisions |
| GIS Module | Property coordinate and map-related data |
| Notification Module | Application and status notifications |
| Admin Module | User, role, and system management |
| Reporting Module | Application and verification reports |

### 4.4 Backend Processing Flow

When a request reaches the backend:

1. Express receives the HTTP request.
2. Middleware checks the request and authentication token where required.
3. Role-based authorization is applied.
4. Input validation is performed.
5. The relevant business logic executes.
6. Prisma communicates with PostgreSQL when database access is needed.
7. The backend returns a JSON response to the frontend.

---

## 5. Database Technology

### 5.1 PostgreSQL

PostgreSQL is the primary relational database management system used by GeoTrust.

It stores structured information about:

- Users
- Properties
- Verification applications
- Uploaded document metadata
- Verification records
- Application status history
- Notifications
- Audit logs

### 5.2 Prisma ORM

Prisma acts as the bridge between the backend application and PostgreSQL.

It provides:

- Database schema management
- Type-safe database queries
- Data insertion and retrieval
- Record updates and deletion
- Relationship management
- Database migrations

### 5.3 Database Structure

The proposed database contains the following main tables:

| Table | Purpose |
|---|---|
| USERS | Stores user details and roles |
| PROPERTIES | Stores property information |
| APPLICATIONS | Stores verification applications |
| DOCUMENTS | Stores uploaded document metadata |
| APPLICATION_DOCUMENTS | Connects documents to applications |
| VERIFICATION_RECORDS | Stores officer review information |
| APPLICATION_STATUS_HISTORY | Maintains application status changes |
| NOTIFICATIONS | Stores user notifications |
| AUDIT_LOGS | Records important system activities |

### 5.4 Database Communication

The frontend does not communicate directly with PostgreSQL.

All database operations are performed through the backend using Prisma ORM.

This protects database credentials and allows the backend to enforce validation, authentication, and authorization rules.

---

## 6. API Architecture

### 6.1 REST API

GeoTrust uses a REST-based API architecture for communication between the frontend and backend.

The API uses HTTP methods to perform different operations.

| HTTP Method | Purpose | Example |
|---|---|---|
| GET | Retrieve information | Get property details |
| POST | Create information | Submit verification application |
| PUT | Replace or update information | Update property details |
| PATCH | Partially update information | Change application status |
| DELETE | Delete information | Remove an eligible record |

### 6.2 API Endpoint Structure

The proposed API endpoints are organized according to application modules.

#### Authentication APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/register | Register a new user |
| POST | /api/auth/login | Authenticate a user |
| POST | /api/auth/logout | End the current session |
| GET | /api/auth/me | Retrieve the current user's profile |

#### User APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/users/me | Get current user details |
| PATCH | /api/users/me | Update user profile |

#### Property APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/properties | Add a property |
| GET | /api/properties | Retrieve accessible properties |
| GET | /api/properties/:id | Get property details |
| PATCH | /api/properties/:id | Update property information |
| DELETE | /api/properties/:id | Delete an eligible property |

#### Document APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/documents | Upload a document |
| GET | /api/documents/:id | Retrieve document metadata |
| DELETE | /api/documents/:id | Remove an eligible document |

#### Verification Application APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/applications | Submit a verification application |
| GET | /api/applications | Retrieve accessible applications |
| GET | /api/applications/:id | View application details |
| GET | /api/applications/:id/status | Track application status |

#### Verification Officer APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/officer/applications | View assigned or accessible applications |
| PATCH | /api/officer/applications/:id/assign | Assign an application |
| POST | /api/officer/applications/:id/review | Submit a review |
| PATCH | /api/officer/applications/:id/status | Update application status |

#### Administration APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/admin/users | View users |
| PATCH | /api/admin/users/:id/role | Update user role |
| GET | /api/admin/reports | Retrieve system reports |
| GET | /api/admin/audit-logs | View audit records |

Note: These endpoints represent the proposed API design. They must be implemented and adjusted to match the actual backend routes and permission rules.

### 6.3 API Response Format

The API returns data in JSON format.

Example of a successful response:

```json
{
  "success": true,
  "message": "Property retrieved successfully",
  "data": {
    "id": "property-001",
    "propertyName": "Sample Property",
    "location": "Nashik, Maharashtra",
    "status": "UNDER_REVIEW"
  }
}
```

Example of an error response:

```json
{
  "success": false,
  "message": "Unauthorized access",
  "data": null
}
```

### 6.4 API Security

The API should implement:

- Authentication for protected routes.
- Role-based authorization.
- Input validation and sanitization.
- File type and file size validation.
- Secure error handling.
- Rate limiting for sensitive endpoints.
- HTTPS in production.
- CORS configuration for trusted frontend origins.

---

## 7. Authentication and Authorization System

### 7.1 Authentication

GeoTrust uses a token-based authentication approach with JSON Web Tokens (JWT).

The authentication process is:

1. A user enters their email and password.
2. The frontend sends the credentials to the login API.
3. The backend validates the credentials.
4. The password is checked using a secure password-hashing mechanism.
5. If valid, the backend creates an authentication token.
6. The token is returned or securely stored using the chosen session strategy.
7. The frontend uses the authenticated session when accessing protected APIs.

Passwords must never be stored in plain text.

### 7.2 Authorization

Role-Based Access Control (RBAC) restricts system operations according to the user's role.

| Role | Main Permissions |
|---|---|
| Public Visitor | View public pages and general information |
| Registered User | Manage own profile and properties, upload documents, submit and track applications |
| Verification Officer | Access authorized applications, review documents, record findings, and update permitted statuses |
| Administrator | Manage users and roles, monitor system activity, and access administrative reports |

### 7.3 Authentication Flow

```mermaid
flowchart TD
    A[User Opens GeoTrust] --> B[Login Page]
    B --> C[Enter Email and Password]
    C --> D[Send Login Request]
    D --> E[Backend Validates Credentials]
    E --> F{Credentials Valid?}
    F -- No --> G[Return Error Message]
    G --> B
    F -- Yes --> H[Create Authentication Session or JWT]
    H --> I[Identify User Role]
    I --> J[Open Role-Based Dashboard]
    J --> K[Access Protected APIs]
    K --> L[Authentication and Permission Checks]
```

### 7.4 Security Considerations

- Passwords are hashed using a secure algorithm such as bcrypt or Argon2.
- JWTs should have an appropriate expiration time.
- For browser applications, secure, HttpOnly, SameSite cookies are preferred for session-token storage where compatible with the implementation.
- Authentication middleware validates protected requests.
- Authorization middleware checks user roles and resource ownership.
- Sensitive operations should be recorded in audit logs.
- Users must not be able to access another user's private property or application records without permission.

---

## 8. Proposed Folder Structure

The following structure represents the recommended organization of the GeoTrust project.

Actual folders may differ depending on the current implementation.

```text
GeoTrust/
│
├── public/
│   ├── images/
│   └── icons/
│
├── src/
│   │
│   ├── components/
│   │   ├── common/
│   │   ├── layout/
│   │   ├── geo/
│   │   ├── dashboard/
│   │   ├── property/
│   │   ├── application/
│   │   ├── document/
│   │   └── map/
│   │
│   ├── pages/
│   │   ├── public/
│   │   ├── auth/
│   │   ├── user/
│   │   ├── officer/
│   │   └── admin/
│   │
│   ├── services/
│   │   ├── api.ts
│   │   ├── authService.ts
│   │   ├── propertyService.ts
│   │   ├── applicationService.ts
│   │   └── documentService.ts
│   │
│   ├── hooks/
│   ├── context/
│   ├── types/
│   ├── utils/
│   ├── assets/
│   ├── App.tsx
│   └── main.tsx
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── validators/
│   │   ├── utils/
│   │   └── app.ts
│   │
│   └── package.json
│
├── prisma/
│   ├── schema.prisma
│   └── migrations/
│
├── uploads/
│   └── .gitkeep
│
├── docs/
│   ├── 01-project-requirements-document.md
│   ├── 02-software-requirements-specification.md
│   ├── 03-ui-ux-design-document.md
│   ├── 04-database-design-document.md
│   └── 05-technical-architecture-document.md
│
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

### 8.1 Folder Responsibilities

| Folder | Responsibility |
|---|---|
| components/ | Reusable frontend components |
| pages/ | Application pages organized by user role |
| services/ | Frontend API communication |
| hooks/ | Reusable React hooks |
| context/ | Shared frontend state |
| types/ | TypeScript interfaces and types |
| utils/ | Helper functions |
| server/src/routes/ | Backend API route definitions |
| server/src/controllers/ | Request and response handling |
| server/src/services/ | Business logic |
| server/src/middleware/ | Authentication and authorization |
| prisma/ | Database schema and migrations |
| uploads/ | Local uploaded files during development |
| docs/ | Project documentation |

Note: If the frontend and backend are maintained in a single package, their folders can be organized differently. The proposed structure is a logical reference, not a requirement to create every folder immediately.

---

## 9. External Services and Integrations

GeoTrust may use external services to support mapping, communication, and document storage.

### 9.1 OpenStreetMap

OpenStreetMap provides map data for displaying geographical locations.

Integration:

- Leaflet is used as the frontend mapping library.
- OpenStreetMap tile services can provide the map background.
- Property latitude and longitude values are used to place markers.
- Users can view approximate property locations on the map.

Limitation:

Map markers represent stored coordinates and should not be treated as official cadastral parcel boundaries or proof of ownership.

### 9.2 Document Storage

The platform supports uploading property-related documents.

Possible storage approaches:

- Local server storage for development.
- Cloud object storage for production.

The database stores document metadata, such as:

- Document ID
- File name
- File type
- File size
- Storage reference
- Uploading user
- Upload date
- Review status

Actual file content should be stored in protected storage rather than directly inside ordinary database records.

### 9.3 Email Notification Service

An email service can be integrated to send:

- Registration confirmation
- Application submission confirmation
- Additional information requests
- Verification status updates
- Important account notifications

This integration is optional and depends on the availability of an email provider and its configuration.

### 9.4 Government Land Record Services

Government land record portals and APIs may provide authoritative property-related information where access is officially available.

However, GeoTrust does not assume that government APIs are available or that automated access is permitted.

In the absence of authorized integrations, the platform can use:

- User-submitted documents
- Publicly accessible reference information
- Manually entered property details
- Sample or mock datasets for development and demonstration
- Officer-led document review

Any information obtained from external sources must be identified according to its source and verification status.

### 9.5 External Integration Summary

| Service | Purpose | Integration Status |
|---|---|---|
| OpenStreetMap | Map visualization | Planned / configurable |
| Leaflet | Interactive map interface | Planned / frontend integration |
| PostgreSQL | Data storage | Core database |
| Prisma ORM | Database communication | Backend integration |
| Cloud Storage | Document storage | Optional |
| Email Provider | Email notifications | Optional |
| Government Land Record APIs | Official property data | Not guaranteed; subject to access |

---

## 10. Communication Between System Components

The major communication flow is:

1. The user interacts with the React frontend.
2. The frontend sends an HTTP request to the Express backend.
3. Authentication and authorization middleware validate the request.
4. The backend controller forwards the operation to the relevant service.
5. The service performs business logic and uses Prisma ORM.
6. Prisma communicates with the PostgreSQL database.
7. The backend sends a JSON response to the frontend.
8. The frontend updates the relevant page or dashboard.

### 10.1 Example: Property Verification Application

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant API as Express REST API
    participant Auth as Authentication Middleware
    participant Service as Application Service
    participant DB as PostgreSQL

    User->>FE: Submit property verification form
    FE->>API: POST /api/applications
    API->>Auth: Validate session and role
    Auth-->>API: Authorization successful
    API->>Service: Process application
    Service->>DB: Save application details
    DB-->>Service: Application saved
    Service-->>API: Return application result
    API-->>FE: JSON success response
    FE-->>User: Display confirmation and tracking ID
```

---

## 11. Deployment Architecture

The proposed deployment architecture separates the frontend, backend, database, and document storage.

### 11.1 Deployment Components

| Component | Deployment Option |
|---|---|
| Frontend | Static hosting or web server |
| Backend | Node.js-compatible hosting |
| Database | Managed or self-hosted PostgreSQL |
| Document Storage | Protected server or cloud object storage |
| Map Service | OpenStreetMap-compatible tile provider |

### 11.2 Deployment Flow

```mermaid
flowchart TD
    A[User Browser] --> B[Frontend Hosting]
    B --> C[Backend API Server]
    C --> D[PostgreSQL Database]
    C --> E[Document Storage]
    B --> F[Map Tile Service]
    C -. Optional .-> G[Email Service]
```

### 11.3 Environment Configuration

Sensitive configuration values should be stored in environment variables.

Example:

```env
DATABASE_URL=your_database_connection_string
JWT_SECRET=your_secret_key
PORT=5000
FRONTEND_URL=http://localhost:5173
UPLOAD_DIR=uploads
```

The `.env` file must not be committed to a public Git repository.

A `.env.example` file should be maintained with placeholder values.

---

## 12. Security and Reliability Considerations

The following practices should be followed during implementation:

1. Use HTTPS in production.
2. Hash passwords securely.
3. Validate all user inputs on the backend.
4. Apply role-based access control to protected APIs.
5. Check ownership and permissions before returning private records.
6. Restrict uploaded file types and sizes.
7. Store uploaded files in protected locations.
8. Prevent unauthorized access to document URLs.
9. Maintain audit logs for important operations.
10. Back up the database regularly.
11. Use environment variables for secrets and credentials.
12. Apply rate limiting to sensitive API endpoints.
13. Handle errors without exposing internal server details.
14. Keep dependencies and server software updated.

---

## 13. Technology Stack Summary

| Layer | Technology | Main Use |
|---|---|---|
| Frontend | React.js | User interface |
| Programming Language | TypeScript | Frontend development |
| Styling | Tailwind CSS | UI styling |
| Mapping | Leaflet | Interactive maps |
| Map Data | OpenStreetMap | Geographical visualization |
| Backend Runtime | Node.js | Server-side execution |
| Backend Framework | Express.js | REST API development |
| API Architecture | REST | Frontend-backend communication |
| Authentication | JWT / secure session | User authentication |
| Authorization | RBAC | Role-based permissions |
| Database | PostgreSQL | Structured data storage |
| ORM | Prisma | Database operations |
| File Storage | Local / Cloud Storage | Document management |
| Version Control | Git and GitHub | Source code management |
| API Testing | Postman | API testing |

---

## 14. Future Technical Enhancements

The architecture can be extended in the future with:

- PostGIS for advanced spatial queries.
- Authorized government land-record API integrations.
- Digital signature integration.
- Advanced document verification and OCR.
- Automated email and SMS notifications.
- Cloud-based document storage.
- Advanced GIS layers and parcel boundary visualization using authoritative data.
- Analytics dashboards and advanced reporting.
- Improved monitoring, logging, and automated backups.

These enhancements depend on technical feasibility, data availability, permissions, and project requirements.

---

## 15. Conclusion

The proposed GeoTrust architecture uses a three-tier structure consisting of a React-based frontend, Node.js and Express backend, and PostgreSQL database.

REST APIs connect the frontend and backend, while JWT-based authentication and Role-Based Access Control help protect application resources. Prisma ORM manages database operations, and Leaflet with OpenStreetMap supports geographical visualization.

This architecture provides a modular foundation for property information management, document handling, verification workflows, application tracking, and administrative operations.

It is designed to be maintainable and extensible while acknowledging that authoritative land-record integrations are dependent on external data access and official permissions.
