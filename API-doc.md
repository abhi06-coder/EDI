
# 06. API Documentation

## 1. Introduction

### 1.1 Purpose

This document describes the API structure of the GeoTrust Land Governance Platform. It defines how the frontend communicates with the backend and how different modules exchange information through REST APIs.

It provides details about:

- API endpoints and HTTP methods.
- Request and response formats.
- Authentication and authorization requirements.
- Error handling and HTTP status codes.
- Environment variables and API key management.
- External service integrations.

### 1.2 API Overview

GeoTrust uses a REST-based API architecture.

The frontend, developed using React and TypeScript, communicates with the backend through HTTP requests. The backend, developed using Node.js and Express.js, processes requests and interacts with the PostgreSQL database using Prisma ORM.

### 1.3 Base URL

Development environment:

```text
http://localhost:5000/api
```

Production environment:

```text
https://your-domain.com/api
```

The production URL is a placeholder and must be replaced with the actual deployed backend address.

### 1.4 Data Format

The API uses JSON as the standard request and response format.

Headers commonly used:

```http
Content-Type: application/json
Accept: application/json
```

For file uploads, the API uses:

```http
Content-Type: multipart/form-data
```

---

## 2. API Architecture

The API is divided into the following modules:

| Module | Purpose |
|---|---|
| Authentication API | Registration, login, and session management |
| User API | User profile management |
| Property API | Property information management |
| Document API | Property document uploads and retrieval |
| Application API | Verification application submission and tracking |
| Verification API | Officer review and status updates |
| Notification API | User notification management |
| Admin API | User management and system administration |
| Reporting API | Application and verification reports |

### 2.1 API Communication Flow

```mermaid
flowchart TD
    A[React Frontend] --> B[HTTP Request]
    B --> C[Express REST API]
    C --> D[Authentication Middleware]
    D --> E[Role Authorization]
    E --> F[Input Validation]
    F --> G[Controller]
    G --> H[Business Logic Service]
    H --> I[Prisma ORM]
    I --> J[(PostgreSQL Database)]
    J --> I
    I --> H
    H --> G
    G --> K[JSON Response]
    K --> A
```

---

## 3. Authentication and Authorization

### 3.1 Authentication Method

GeoTrust uses token-based authentication with JSON Web Tokens (JWT), or an equivalent secure session mechanism.

After successful login, the backend establishes an authenticated session. Protected API requests must include the required authentication credentials.

If JWT bearer authentication is used, the request header follows this format:

```http
Authorization: Bearer <access_token>
```

The token must be obtained through the login process. It must not be hardcoded in the frontend source code.

For browser applications, secure HttpOnly cookies are another suitable option for storing session credentials.

### 3.2 User Roles

| Role | Access Level |
|---|---|
| PUBLIC | Public information and general pages |
| USER | Own profile, properties, documents, and applications |
| VERIFICATION_OFFICER | Authorized application review and verification operations |
| ADMIN | User management, system monitoring, and administrative reports |

### 3.3 Authorization Rules

- Users can access and modify only their permitted resources.
- Verification officers can review applications assigned to them or otherwise authorized for their role.
- Administrators can access administrative operations.
- Public users cannot access protected application or property records.
- Every protected request must be checked by the backend.

Authentication confirms the identity of a user. Authorization determines what that user is allowed to do.

---

## 4. Authentication API Endpoints

Base path: `/api/auth`

### 4.1 User Registration

**Endpoint:** `POST /api/auth/register`

**Purpose:** Creates a new registered user account.

Authentication: Not required.

Request body:

```json
{
  "name": "Rahul Sharma",
  "email": "rahul@example.com",
  "password": "StrongPassword123"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "id": "user-001",
    "name": "Rahul Sharma",
    "email": "rahul@example.com",
    "role": "USER"
  }
}
```

Possible errors:

- 400 – Invalid registration details.
- 409 – Email already registered.
- 500 – Internal server error.

The public registration endpoint must not allow users to assign themselves an ADMIN or VERIFICATION_OFFICER role.

### 4.2 User Login

**Endpoint:** `POST /api/auth/login`

**Purpose:** Authenticates a registered user.

Authentication: Not required.

Request body:

```json
{
  "email": "rahul@example.com",
  "password": "StrongPassword123"
}
```

Successful response when using JWT:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "user-001",
      "name": "Rahul Sharma",
      "email": "rahul@example.com",
      "role": "USER"
    },
    "accessToken": "<access_token>"
  }
}
```

If secure cookie-based authentication is implemented, the token should instead be issued through an appropriate Set-Cookie response header.

Possible errors:

- 400 – Missing or invalid input.
- 401 – Invalid email or password.
- 403 – Account access restricted.
- 500 – Internal server error.

### 4.3 User Logout

**Endpoint:** `POST /api/auth/logout`

**Purpose:** Ends the current authenticated session.

Authentication: Required.

Request body:

```json
{}
```

Successful response:

```json
{
  "success": true,
  "message": "Logout successful",
  "data": null
}
```

The backend must invalidate the session or revoke the refresh token where applicable. With stateless access tokens, the frontend clearing its token alone does not revoke an already issued token.

### 4.4 Get Current User

**Endpoint:** `GET /api/auth/me`

**Purpose:** Retrieves the currently authenticated user's information.

Authentication: Required.

Successful response:

```json
{
  "success": true,
  "message": "User details retrieved",
  "data": {
    "id": "user-001",
    "name": "Rahul Sharma",
    "email": "rahul@example.com",
    "role": "USER"
  }
}
```

---

## 5. User API Endpoints

Base path: `/api/users`

### 5.1 Get User Profile

**Endpoint:** `GET /api/users/me`

**Purpose:** Retrieves the current user's profile.

Authentication: Required.

Successful response:

```json
{
  "success": true,
  "message": "Profile retrieved successfully",
  "data": {
    "id": "user-001",
    "name": "Rahul Sharma",
    "email": "rahul@example.com",
    "role": "USER"
  }
}
```

### 5.2 Update User Profile

**Endpoint:** `PATCH /api/users/me`

**Purpose:** Updates permitted profile information.

Authentication: Required.

Request body:

```json
{
  "name": "Rahul S. Sharma"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Profile updated successfully",
  "data": {
    "id": "user-001",
    "name": "Rahul S. Sharma",
    "email": "rahul@example.com"
  }
}
```

---

## 6. Property API Endpoints

Base path: `/api/properties`

### 6.1 Add Property

**Endpoint:** `POST /api/properties`

**Purpose:** Registers a property in the system.

Authentication: Required – USER.

Request body:

```json
{
  "propertyName": "Residential Plot",
  "surveyNumber": "123/4",
  "address": "Nashik, Maharashtra",
  "latitude": 19.9975,
  "longitude": 73.7898,
  "area": 1200,
  "areaUnit": "SQ_FT"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Property added successfully",
  "data": {
    "id": "property-001",
    "propertyName": "Residential Plot",
    "surveyNumber": "123/4",
    "status": "REGISTERED"
  }
}
```

### 6.2 Get Properties

**Endpoint:** `GET /api/properties`

**Purpose:** Retrieves properties accessible to the authenticated user.

Authentication: Required.

Example query:

```http
GET /api/properties?page=1&limit=10
```

Successful response:

```json
{
  "success": true,
  "message": "Properties retrieved successfully",
  "data": [
    {
      "id": "property-001",
      "propertyName": "Residential Plot",
      "surveyNumber": "123/4",
      "status": "REGISTERED"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```

### 6.3 Get Property by ID

**Endpoint:** `GET /api/properties/:id`

**Purpose:** Retrieves the details of a specific property.

Authentication: Required, subject to resource permissions.

Example:

```http
GET /api/properties/property-001
```

Successful response:

```json
{
  "success": true,
  "message": "Property details retrieved",
  "data": {
    "id": "property-001",
    "propertyName": "Residential Plot",
    "surveyNumber": "123/4",
    "address": "Nashik, Maharashtra",
    "latitude": 19.9975,
    "longitude": 73.7898,
    "area": 1200,
    "areaUnit": "SQ_FT",
    "status": "REGISTERED"
  }
}
```

### 6.4 Update Property

**Endpoint:** `PATCH /api/properties/:id`

**Purpose:** Updates permitted property details.

Authentication: Required – authorized property owner or ADMIN.

Request body:

```json
{
  "address": "Updated address, Nashik, Maharashtra",
  "area": 1250
}
```

Successful response:

```json
{
  "success": true,
  "message": "Property updated successfully",
  "data": {
    "id": "property-001",
    "address": "Updated address, Nashik, Maharashtra",
    "area": 1250
  }
}
```

### 6.5 Delete Property

**Endpoint:** `DELETE /api/properties/:id`

**Purpose:** Deletes an eligible property record.

Authentication: Required – authorized property owner or ADMIN.

Successful response:

```json
{
  "success": true,
  "message": "Property deleted successfully",
  "data": null
}
```

A property linked to an active verification application should not be deleted without applying the system's defined data-retention and application-integrity rules.

---

## 7. Document API Endpoints

Base path: `/api/documents`

### 7.1 Upload Document

**Endpoint:** `POST /api/documents`

**Purpose:** Uploads a supporting property document.

Authentication: Required.

Content-Type: `multipart/form-data`

Form fields:

| Field | Type | Description |
|---|---|---|
| file | File | Document to upload |
| propertyId | String | Associated property ID |
| documentType | String | Type of document |

Example document types:

- PROPERTY_RECORD
- OWNERSHIP_DOCUMENT
- TAX_RECEIPT
- SURVEY_MAP
- OTHER

Successful response:

```json
{
  "success": true,
  "message": "Document uploaded successfully",
  "data": {
    "id": "document-001",
    "fileName": "property-record.pdf",
    "documentType": "PROPERTY_RECORD",
    "reviewStatus": "PENDING"
  }
}
```

### 7.2 Get Document Details

**Endpoint:** `GET /api/documents/:id`

**Purpose:** Retrieves document metadata.

Authentication: Required – subject to resource permissions.

Successful response:

```json
{
  "success": true,
  "message": "Document details retrieved",
  "data": {
    "id": "document-001",
    "fileName": "property-record.pdf",
    "documentType": "PROPERTY_RECORD",
    "reviewStatus": "PENDING"
  }
}
```

### 7.3 Delete Document

**Endpoint:** `DELETE /api/documents/:id`

**Purpose:** Removes an eligible uploaded document.

Authentication: Required – authorized owner or ADMIN, subject to application retention rules.

Successful response:

```json
{
  "success": true,
  "message": "Document deleted successfully",
  "data": null
}
```

Security requirements:

- Validate file extensions and actual file content.
- Enforce upload size limits.
- Generate safe server-side file names.
- Prevent unauthorized file access.
- Do not expose private storage paths.
- Consider malware scanning before making uploaded files available.

---

## 8. Verification Application API Endpoints

Base path: `/api/applications`

### 8.1 Submit Verification Application

**Endpoint:** `POST /api/applications`

**Purpose:** Submits a property verification request.

Authentication: Required – USER.

Request body:

```json
{
  "propertyId": "property-001",
  "description": "Requesting verification of submitted property documents"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Verification application submitted successfully",
  "data": {
    "id": "application-001",
    "propertyId": "property-001",
    "status": "SUBMITTED",
    "submittedAt": "2026-11-26T10:00:00Z"
  }
}
```

### 8.2 Get Applications

**Endpoint:** `GET /api/applications`

**Purpose:** Retrieves applications accessible to the authenticated user.

Authentication: Required.

Example:

```http
GET /api/applications?page=1&limit=10&status=UNDER_REVIEW
```

Successful response:

```json
{
  "success": true,
  "message": "Applications retrieved successfully",
  "data": [
    {
      "id": "application-001",
      "propertyId": "property-001",
      "status": "UNDER_REVIEW",
      "submittedAt": "2026-11-26T10:00:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```

### 8.3 Get Application by ID

**Endpoint:** `GET /api/applications/:id`

**Purpose:** Retrieves the details of a specific application.

Authentication: Required – subject to resource permissions.

Successful response:

```json
{
  "success": true,
  "message": "Application details retrieved",
  "data": {
    "id": "application-001",
    "propertyId": "property-001",
    "status": "UNDER_REVIEW",
    "description": "Requesting verification of submitted property documents"
  }
}
```

### 8.4 Track Application Status

**Endpoint:** `GET /api/applications/:id/status`

**Purpose:** Retrieves the current application status and status history.

Authentication: Required – subject to resource permissions.

Successful response:

```json
{
  "success": true,
  "message": "Application status retrieved",
  "data": {
    "applicationId": "application-001",
    "currentStatus": "UNDER_REVIEW",
    "history": [
      {
        "status": "SUBMITTED",
        "date": "2026-11-26T10:00:00Z"
      },
      {
        "status": "UNDER_REVIEW",
        "date": "2026-11-26T11:00:00Z"
      }
    ]
  }
}
```

---

## 9. Verification Officer API Endpoints

Base path: `/api/officer`

### 9.1 View Applications for Review

**Endpoint:** `GET /api/officer/applications`

**Purpose:** Retrieves applications assigned to or accessible by the verification officer.

Authentication: Required – VERIFICATION_OFFICER.

Successful response:

```json
{
  "success": true,
  "message": "Applications retrieved successfully",
  "data": [
    {
      "id": "application-001",
      "propertyId": "property-001",
      "status": "UNDER_REVIEW"
    }
  ]
}
```

### 9.2 Assign Application

**Endpoint:** `PATCH /api/officer/applications/:id/assign`

**Purpose:** Assigns an application to an authorized verification officer.

Authentication: Required – VERIFICATION_OFFICER or ADMIN, according to assignment policy.

Request body:

```json
{
  "officerId": "officer-001"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Application assigned successfully",
  "data": {
    "applicationId": "application-001",
    "assignedOfficerId": "officer-001"
  }
}
```

### 9.3 Submit Verification Review

**Endpoint:** `POST /api/officer/applications/:id/review`

**Purpose:** Records findings from a verification review.

Authentication: Required – authorized VERIFICATION_OFFICER.

Request body:

```json
{
  "remarks": "Submitted documents reviewed. Additional supporting information is required.",
  "decision": "ADDITIONAL_INFO_REQUIRED"
}
```

Successful response:

```json
{
  "success": true,
  "message": "Verification review recorded successfully",
  "data": {
    "applicationId": "application-001",
    "status": "ADDITIONAL_INFO_REQUIRED"
  }
}
```

### 9.4 Update Application Status

**Endpoint:** `PATCH /api/officer/applications/:id/status`

**Purpose:** Updates an application's status according to the permitted workflow.

Authentication: Required – authorized VERIFICATION_OFFICER.

Request body:

```json
{
  "status": "APPROVED",
  "remarks": "Review completed based on the available submitted information."
}
```

Successful response:

```json
{
  "success": true,
  "message": "Application status updated successfully",
  "data": {
    "applicationId": "application-001",
    "status": "APPROVED"
  }
}
```

The backend must validate allowed status transitions. An officer must not be able to approve or reject an application without satisfying the configured review and authorization rules.

An APPROVED status represents the platform's workflow outcome. It must not be represented as a government-issued ownership certificate or legal title determination.

---

## 10. Notification API Endpoints

Base path: `/api/notifications`

### 10.1 Get Notifications

**Endpoint:** `GET /api/notifications`

**Purpose:** Retrieves notifications for the authenticated user.

Authentication: Required.

Successful response:

```json
{
  "success": true,
  "message": "Notifications retrieved successfully",
  "data": [
    {
      "id": "notification-001",
      "message": "Your application is now under review.",
      "isRead": false,
      "createdAt": "2026-11-26T11:00:00Z"
    }
  ]
}
```

### 10.2 Mark Notification as Read

**Endpoint:** `PATCH /api/notifications/:id/read`

**Purpose:** Marks a notification as read.

Authentication: Required – notification owner.

Successful response:

```json
{
  "success": true,
  "message": "Notification marked as read",
  "data": {
    "id": "notification-001",
    "isRead": true
  }
}
```

---

## 11. Admin API Endpoints

Base path: `/api/admin`

All endpoints in this section require ADMIN authorization.

### 11.1 Get Users

**Endpoint:** `GET /api/admin/users`

**Purpose:** Retrieves registered users.

Authentication: Required – ADMIN.

Successful response:

```json
{
  "success": true,
  "message": "Users retrieved successfully",
  "data": [
    {
      "id": "user-001",
      "name": "Rahul Sharma",
      "email": "rahul@example.com",
      "role": "USER"
    }
  ]
}
```

### 11.2 Update User Role

**Endpoint:** `PATCH /api/admin/users/:id/role`

**Purpose:** Changes a user's role according to administrative permissions.

Authentication: Required – ADMIN.

Request body:

```json
{
  "role": "VERIFICATION_OFFICER"
}
```

Successful response:

```json
{
  "success": true,
  "message": "User role updated successfully",
  "data": {
    "id": "user-001",
    "role": "VERIFICATION_OFFICER"
  }
}
```

Role changes should be logged in the audit log.

### 11.3 Get System Reports

**Endpoint:** `GET /api/admin/reports`

**Purpose:** Retrieves administrative application and verification statistics.

Authentication: Required – ADMIN.

Successful response:

```json
{
  "success": true,
  "message": "System reports retrieved successfully",
  "data": {
    "totalUsers": 100,
    "totalProperties": 75,
    "totalApplications": 60,
    "pendingApplications": 15,
    "approvedApplications": 35,
    "rejectedApplications": 10
  }
}
```

The values above are illustrative sample data.

---

## 12. API Endpoint Summary

| Module | Method | Endpoint | Authentication |
|---|---|---|---|
| Auth | POST | /api/auth/register | Public |
| Auth | POST | /api/auth/login | Public |
| Auth | POST | /api/auth/logout | Required |
| Auth | GET | /api/auth/me | Required |
| User | GET | /api/users/me | Required |
| User | PATCH | /api/users/me | Required |
| Property | POST | /api/properties | USER |
| Property | GET | /api/properties | Required |
| Property | GET | /api/properties/:id | Required |
| Property | PATCH | /api/properties/:id | Owner / ADMIN |
| Property | DELETE | /api/properties/:id | Owner / ADMIN |
| Document | POST | /api/documents | Required |
| Document | GET | /api/documents/:id | Authorized user |
| Document | DELETE | /api/documents/:id | Authorized user |
| Application | POST | /api/applications | USER |
| Application | GET | /api/applications | Required |
| Application | GET | /api/applications/:id | Authorized user |
| Application | GET | /api/applications/:id/status | Authorized user |
| Officer | GET | /api/officer/applications | VERIFICATION_OFFICER |
| Officer | PATCH | /api/officer/applications/:id/assign | Authorized officer / ADMIN |
| Officer | POST | /api/officer/applications/:id/review | VERIFICATION_OFFICER |
| Officer | PATCH | /api/officer/applications/:id/status | VERIFICATION_OFFICER |
| Notification | GET | /api/notifications | Required |
| Notification | PATCH | /api/notifications/:id/read | Owner |
| Admin | GET | /api/admin/users | ADMIN |
| Admin | PATCH | /api/admin/users/:id/role | ADMIN |
| Admin | GET | /api/admin/reports | ADMIN |

Note: This table describes the proposed API contract. Actual implementation may introduce additional endpoints or adjust permission requirements.

---

## 13. Standard API Response Format

GeoTrust follows a consistent JSON response structure.

### 13.1 Successful Response

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

### 13.2 Error Response

```json
{
  "success": false,
  "message": "An error occurred",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": []
  }
}
```

### 13.3 Paginated Response

```json
{
  "success": true,
  "message": "Records retrieved successfully",
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 50,
    "totalPages": 5
  }
}
```

---

## 14. HTTP Status Codes and Error Handling

The API uses standard HTTP status codes.

| Status Code | Meaning | Example |
|---|---|---|
| 200 | OK | Data retrieved or updated |
| 201 | Created | Property or application created |
| 204 | No Content | Successful operation without a response body |
| 400 | Bad Request | Invalid request data |
| 401 | Unauthorized | Missing or invalid authentication |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Property or application not found |
| 409 | Conflict | Duplicate registration or conflicting operation |
| 413 | Payload Too Large | Uploaded file exceeds size limit |
| 415 | Unsupported Media Type | Unsupported file format |
| 422 | Unprocessable Entity | Valid syntax but invalid business rules |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server failure |
| 503 | Service Unavailable | Required service temporarily unavailable |

### 14.1 Example: Validation Error

HTTP Status: `400 Bad Request`

```json
{
  "success": false,
  "message": "Invalid request data",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": [
      {
        "field": "email",
        "message": "A valid email address is required"
      }
    ]
  }
}
```

### 14.2 Example: Unauthorized Error

HTTP Status: `401 Unauthorized`

```json
{
  "success": false,
  "message": "Authentication required",
  "error": {
    "code": "UNAUTHORIZED",
    "details": []
  }
}
```

### 14.3 Example: Forbidden Error

HTTP Status: `403 Forbidden`

```json
{
  "success": false,
  "message": "You do not have permission to perform this action",
  "error": {
    "code": "FORBIDDEN",
    "details": []
  }
}
```

### 14.4 Example: Resource Not Found

HTTP Status: `404 Not Found`

```json
{
  "success": false,
  "message": "Requested property was not found",
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "details": []
  }
}
```

### 14.5 Example: Server Error

HTTP Status: `500 Internal Server Error`

```json
{
  "success": false,
  "message": "An unexpected error occurred",
  "error": {
    "code": "INTERNAL_SERVER_ERROR",
    "details": []
  }
}
```

Internal stack traces, database credentials, passwords, tokens, and other sensitive information must never be returned in production error responses.

---

## 15. API Keys and Environment Variables

### 15.1 Purpose

External services may require API keys or credentials.

These values must be stored securely using environment variables instead of being written directly into source code.

### 15.2 Example Environment Configuration

The following is an example `.env.example` file:

```env
# Backend Configuration
PORT=5000
NODE_ENV=development

# Frontend Configuration
FRONTEND_URL=http://localhost:5173

# Database Configuration
DATABASE_URL=your_database_connection_string

# Authentication Configuration
JWT_SECRET=replace_with_a_strong_secret
JWT_EXPIRES_IN=15m

# Document Storage
UPLOAD_DIR=uploads
MAX_FILE_SIZE_MB=10

# Map Configuration
MAP_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png

# Optional Email Integration
EMAIL_PROVIDER_API_KEY=your_email_provider_api_key
EMAIL_FROM=your_verified_sender@example.com

# Optional Cloud Storage
CLOUD_STORAGE_ACCESS_KEY=your_storage_access_key
CLOUD_STORAGE_SECRET_KEY=your_storage_secret_key
CLOUD_STORAGE_BUCKET=your_bucket_name
```

All values above are placeholders. They are not real credentials.

### 15.3 Environment Variable Security Rules

1. Never expose actual API keys or secrets in source code.
2. Never upload the `.env` file to GitHub.
3. Add `.env` to `.gitignore`.
4. Maintain `.env.example` with placeholder values.
5. Use separate credentials for development and production.
6. Use strong, randomly generated authentication secrets.
7. Rotate credentials if they are accidentally exposed.
8. Store production secrets in the hosting provider's secret-management settings.
9. Keep private API keys on the backend.
10. Never use a frontend-exposed variable for a secret credential.

Important: Variables exposed through frontend build tools, such as Vite variables prefixed with `VITE_`, are visible to users in the browser bundle. Only non-sensitive configuration should be placed there.

### 15.4 Example `.gitignore`

```gitignore
.env
.env.*
!.env.example

node_modules/
dist/
build/

uploads/*
!uploads/.gitkeep

*.log
```

---

## 16. External API and Service Integrations

GeoTrust may interact with external services for mapping, document storage, email communication, and official reference information.

| Service | Purpose | API Key Requirement |
|---|---|---|
| OpenStreetMap-compatible tile service | Display map tiles | Usually no key for the standard public tile endpoint, but usage policy applies |
| Leaflet | Render interactive maps | No API key |
| Cloud Storage Provider | Store uploaded documents | Provider credentials required |
| Email Provider | Send email notifications | Usually requires provider credentials |
| Government Land Record Services | Retrieve authorized official information | Depends on the specific service |

### 16.1 OpenStreetMap Integration

Leaflet can display map tiles using an OpenStreetMap-compatible tile URL.

Example:

```text
https://tile.openstreetmap.org/{z}/{x}/{y}.png
```

The application must follow the selected tile provider's usage policy, attribution, caching, and traffic restrictions.

Map data is used for visualization and location reference. It does not establish official land boundaries or legal ownership.

### 16.2 Government API Integration

GeoTrust does not assume that government land record APIs are freely available.

If an authorized government integration becomes available, its credentials, access permissions, request limits, and data-use conditions must be configured separately.

Until then, property verification can rely on submitted documents, publicly accessible reference information, and authorized manual review.

---

## 17. API Testing

APIs should be tested before frontend integration and deployment.

### 17.1 Testing Tools

- Postman – Sending and testing API requests.
- Browser Developer Tools – Inspecting frontend network requests.
- Automated Tests – Testing API behavior and validation.
- Database Inspection – Checking whether data is stored correctly.

### 17.2 Suggested API Testing Checklist

| Test Case | Expected Result |
|---|---|
| Register with valid details | User account created |
| Register with existing email | Conflict error returned |
| Login with correct credentials | Authentication successful |
| Login with incorrect password | Unauthorized error |
| Access protected route without authentication | 401 response |
| Access admin route as USER | 403 response |
| Add valid property | Property created |
| Submit application for accessible property | Application created |
| Submit application for unauthorized property | Access denied |
| Upload unsupported document | 415 response |
| Upload oversized document | 413 response |
| Retrieve nonexistent property | 404 response |
| Update application with invalid status transition | 422 response |

---

## 18. API Implementation Guidelines

The following guidelines should be followed during development:

1. Use consistent endpoint naming.
2. Use appropriate HTTP methods.
3. Validate all request parameters and request bodies.
4. Apply authentication and authorization middleware.
5. Keep business logic separate from route definitions.
6. Use Prisma ORM for database access.
7. Return consistent JSON responses.
8. Handle errors centrally.
9. Apply pagination to large record collections.
10. Protect file uploads and document downloads.
11. Maintain audit logs for sensitive operations.
12. Document changes whenever API contracts are updated.

---

## 19. Conclusion

The GeoTrust API architecture provides a structured communication layer between the frontend, backend, database, and optional external services.

REST endpoints support authentication, user management, property registration, document handling, verification applications, officer reviews, notifications, and administration.

JWT or secure session-based authentication, Role-Based Access Control, consistent JSON responses, and centralized error handling help maintain API security and reliability.

External integrations such as mapping, cloud storage, email services, and government land record APIs can be added according to availability and authorization.

This API documentation serves as the proposed reference for backend development, frontend integration, and API testing. All endpoint definitions and response examples must be synchronized with the actual implementation.
