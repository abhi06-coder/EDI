# 02. Software Requirements Specification (SRS)

## 1. Introduction

### 1.1 Purpose

The purpose of this Software Requirements Specification (SRS) is to define the functional and non-functional requirements of GeoTrust – Land Governance Platform.

This document describes the expected software behaviour, system constraints, hardware and software requirements, security measures, performance expectations and validation rules.

It serves as a reference for developers, testers, administrators and project stakeholders during system development and testing.

### 1.2 Project Overview

GeoTrust is a web-based land governance platform designed to organize property information, facilitate document submission, support GIS-based property visualization and manage property verification workflows.

The system provides different interfaces according to user roles, allowing citizens and property stakeholders to submit and track applications while verification officers and administrators manage the review process.

### 1.3 Scope

The software shall provide the following major modules:

1. User Authentication and Authorization.
2. User Dashboard.
3. Property Management.
4. Document Management.
5. Property Verification.
6. GIS-Based Property Visualization.
7. Application Tracking.
8. Administrative Management.
9. Verification Reports and Notifications.

### 1.4 Intended Audience

- Software Developers
- Project Testers
- System Administrators
- Academic Evaluators
- Project Stakeholders

---

## 2. Overall System Description

### 2.1 Product Perspective

GeoTrust is a standalone web application with a modular architecture.

The frontend communicates with the backend through application interfaces. The backend handles business logic, authentication, application workflows and database operations.

The database stores user information, property records, uploaded document references and verification application details.

The GIS module provides geographical visualization using available map services and spatial datasets.

### 2.2 User Classes

| User Role | System Access |
|---|---|
| Public Visitor | Public pages and platform information. |
| Registered User | Personal dashboard, property submission, document upload and application tracking. |
| Verification Officer | Assigned applications, document review and verification remarks. |
| Administrator | User management, application assignment, monitoring and administrative operations. |

### 2.3 Operating Environment

The application shall operate in a modern web browser and support desktop and mobile screen sizes.

The system shall use a client-server architecture with a centralized database.

### 2.4 System Architecture

The system shall consist of the following logical layers:

**1. Presentation Layer**
- User interface.
- Authentication pages.
- User dashboards.
- Property management interface.
- GIS map interface.
- Administrative dashboard.

**2. Application Layer**
- Authentication and authorization.
- Property management logic.
- Document processing.
- Verification workflow management.
- Application tracking.
- Notification management.

**3. Data Layer**
- User records.
- Property information.
- Application records.
- Document metadata.
- Verification history.
- System activity records.

**4. GIS Layer**
- Map visualization.
- Geographical coordinates.
- Property location representation.
- Boundary visualization where spatial data is available.

---

## 3. Functional Requirements

Functional requirements specify the operations the system must perform.

### FR-01: User Registration

- The system shall allow new users to create an account.
- The registration form shall collect required user details.
- The system shall validate submitted information.
- The system shall prevent duplicate accounts based on the configured unique identifier.
- The system shall securely store user credentials.

**Input:** Name, email, password and other required details.

**Output:** Account creation confirmation or validation error.

### FR-02: User Login

- The system shall allow registered users to log in.
- The system shall authenticate credentials.
- The system shall identify the user's assigned role.
- The system shall redirect users to the appropriate dashboard.
- The system shall provide logout functionality.

**Input:** Email/username and password.

**Output:** Authenticated session or login error.

### FR-03: Role-Based Access Control

- The system shall provide role-specific permissions.
- Registered users shall access only their authorized information.
- Verification officers shall access assigned applications.
- Administrators shall access authorized management functions.
- Unauthorized access attempts shall be rejected.

### FR-04: User Dashboard

- The system shall display a personalized dashboard.
- Users shall be able to view their property records.
- Users shall be able to view submitted applications.
- Users shall be able to monitor pending and completed applications.
- The dashboard shall provide navigation to relevant modules.

### FR-05: Property Information Management

- The system shall allow users to submit property information.
- The system shall store property identification details.
- The system shall support location-related information.
- Authorized users shall be able to view property records.
- Administrators shall be able to manage property information according to their permissions.

**Typical property attributes:**
- Property ID.
- Survey or plot number.
- Property type.
- Owner or applicant details.
- Address.
- District and geographical location.
- Area or land measurement.
- Supporting document references.

### FR-06: Document Management

- The system shall allow users to upload property-related documents.
- The system shall associate uploaded documents with the relevant property or application.
- The system shall maintain document metadata.
- Authorized officers shall be able to view submitted documents.
- The system shall validate file type and file size.
- The system shall maintain document review status.

### FR-07: Property Verification Application

- The system shall allow registered users to submit verification requests.
- The system shall generate a unique application reference.
- The system shall associate applications with property records and uploaded documents.
- The system shall maintain application submission dates.
- The system shall initialize the application with a suitable status.

**Application lifecycle:**

Submitted → Under Review → Additional Information Required / Approved / Rejected.

### FR-08: Verification Officer Operations

- Verification officers shall be able to access assigned applications.
- Officers shall be able to review property information.
- Officers shall be able to examine supporting documents.
- Officers shall be able to record verification remarks.
- Officers shall be able to identify missing or inconsistent information.
- Officers shall be able to recommend an application outcome.
- Every status change shall be recorded in the verification history.

### FR-09: GIS-Based Property Visualization

- The system shall display an interactive geographical map.
- The system shall support property location visualization.
- The system shall represent properties using available geographical coordinates.
- The system shall support zooming and map navigation.
- The system shall display relevant property information when a mapped property is selected.
- Property boundaries shall be displayed only when suitable spatial data is available.

### FR-10: Application Tracking

- Users shall be able to view their submitted applications.
- The system shall display application reference numbers.
- The system shall display current application status.
- Users shall be able to view relevant verification remarks and progress.
- The system shall maintain application history.

### FR-11: Administrator Management

- Administrators shall be able to view registered users.
- Administrators shall be able to manage user accounts and roles.
- Administrators shall be able to view all property applications.
- Administrators shall be able to assign applications to verification officers.
- Administrators shall be able to monitor pending and completed applications.
- Administrators shall be able to manage authorized application outcomes.
- Administrative actions shall be recorded.

### FR-12: Verification Reports

- The system shall maintain verification records.
- The system shall generate or display structured verification summaries.
- Reports shall include application references and relevant property information.
- Reports shall include verification remarks and final status.
- Only authorized users shall access restricted reports.

### FR-13: Notifications

- The system shall display important application updates.
- Users shall receive updates when application statuses change.
- The system shall provide relevant notifications for additional document requirements.
- Notification functionality may initially operate through in-app notifications.

---

## 4. Non-Functional Requirements

### 4.1 Usability

- The interface shall be simple and intuitive.
- Navigation shall be consistent across modules.
- Forms shall provide clear instructions.
- Error messages shall explain the issue.
- The application shall support responsive layouts.

### 4.2 Reliability

- The system shall maintain consistent application records.
- Failed operations shall not result in incomplete database transactions.
- The system shall provide appropriate error messages.
- Application history shall be maintained.

### 4.3 Maintainability

- The application shall follow a modular software architecture.
- Components and modules shall be organized logically.
- The codebase shall support future modifications.
- Database structures shall be designed for maintainability.

### 4.4 Scalability

- The system should support an increasing number of users and applications.
- The architecture should allow additional GIS datasets and external integrations.
- New user roles and modules should be extendable.

### 4.5 Compatibility

- The application shall support modern browsers such as Chrome, Firefox, Edge and Safari.
- The interface shall adapt to desktop, tablet and mobile devices.

### 4.6 Availability

- The system should remain accessible during normal operating hours.
- Planned maintenance should be communicated appropriately.
- Database backups should be maintained according to the deployment policy.

---

## 5. Performance Requirements

The following are target performance requirements for the initial deployment under normal operating conditions.

| Requirement | Expected Target |
|---|---|
| Initial page loading | Within 3 seconds |
| Dashboard loading | Within 3 seconds |
| Standard database operations | Within 2 seconds |
| Application submission | Within 5 seconds, excluding large uploads |
| Map initialization | Within 5 seconds under normal network conditions |
| Concurrent users | Target of 50 users |
| Document upload | Support files up to 10 MB per file |
| Application tracking | Within 3 seconds |

### Additional Performance Conditions

- Database queries should be optimized.
- Large datasets should be loaded efficiently.
- GIS map rendering should avoid unnecessary data requests.
- Uploaded documents should not block unrelated application operations.
- Pagination should be used for large application lists where appropriate.

These values are initial engineering targets and should be validated through performance testing.

---

## 6. Security Requirements

### 6.1 Authentication Security

- Passwords shall be stored using secure password hashing.
- Authentication sessions shall be protected.
- Login credentials shall not be exposed in application logs.
- Logout shall invalidate the active session or authentication token.

### 6.2 Authorization Security

- Role-based access control shall be implemented.
- Backend APIs shall independently verify user permissions.
- Users shall not access another user's private applications.
- Verification officers shall access only authorized applications.
- Administrative functions shall be restricted to authorized administrators.

### 6.3 Data Security

- Sensitive information shall be protected during transmission using HTTPS.
- Database access shall be restricted.
- Environment variables shall be used for confidential configuration values.
- Sensitive user information shall not be exposed unnecessarily.

### 6.4 Document Security

- Only permitted file formats shall be accepted.
- File size restrictions shall be enforced.
- Uploaded files shall be checked for potentially harmful content.
- Documents shall be stored securely.
- Private documents shall not be publicly accessible through predictable URLs.

### 6.5 Input Security

- All user inputs shall be validated.
- SQL injection and cross-site scripting risks shall be addressed.
- API requests shall be validated on the server.
- Unauthorized or malformed requests shall be rejected.

### 6.6 Audit and Activity Logging

The system should maintain records of important operations, including:

- User login and logout events.
- Property submissions.
- Document uploads.
- Application status changes.
- Verification remarks.
- Administrative actions.

Audit records shall include relevant timestamps and user references.

---

## 7. Hardware Requirements

### 7.1 Development Environment

| Component | Minimum Requirement |
|---|---|
| Processor | Intel Core i3 or equivalent |
| RAM | 8 GB |
| Storage | 10 GB available space |
| Operating System | Windows 10/11, Linux or macOS |
| Internet | Stable internet connection |
| Display | 1366 × 768 resolution or higher |

### 7.2 Server Environment

| Component | Recommended Initial Configuration |
|---|---|
| Processor | 2 vCPU |
| RAM | 4 GB |
| Storage | 40 GB SSD |
| Operating System | Linux-based server |
| Network | Stable internet connectivity |
| Backup | Scheduled database and document backups |

These are suggested initial configurations and may be adjusted according to deployment requirements.

### 7.3 Client Environment

- Desktop computers, laptops, tablets or smartphones.
- Modern web browser.
- Internet connectivity.
- Minimum supported display width should be considered during responsive design.

---

## 8. Software Requirements

The following technologies represent the proposed software environment for GeoTrust.

| Category | Technology / Software | Purpose |
|---|---|---|
| Frontend | React.js | User interface development |
| Programming Language | TypeScript / JavaScript | Application development |
| Styling | Tailwind CSS | Responsive interface styling |
| Backend | Node.js | Server-side application logic |
| API Framework | Express.js | REST API development |
| Database | PostgreSQL | Structured data storage |
| Database Integration | Prisma ORM | Database access and management |
| GIS | Leaflet / OpenStreetMap | Map visualization |
| Authentication | Secure session or JWT-based authentication | User authentication |
| Version Control | Git and GitHub | Source code management |
| Development Environment | Visual Studio Code | Code development |
| Testing | Postman and browser developer tools | API and interface testing |

*The technology stack may be adjusted according to the final implementation.*

---

## 9. Error Handling Requirements

The system shall handle errors in a controlled manner without exposing sensitive technical information to users.

### 9.1 Authentication Errors

| Error Condition | Expected System Response |
|---|---|
| Incorrect password | Display invalid credentials message. |
| Unregistered email | Display account not found or invalid credentials message. |
| Empty login fields | Request completion of required fields. |
| Expired session | Redirect the user to login. |
| Unauthorized access | Display an access denied message. |

### 9.2 Property Submission Errors

| Error Condition | Expected System Response |
|---|---|
| Missing required fields | Highlight missing fields. |
| Invalid survey number format | Display validation message. |
| Invalid property area | Reject invalid or negative values. |
| Invalid geographical coordinates | Display location validation error. |
| Duplicate property reference | Warn the user or flag the record for review. |

### 9.3 Document Upload Errors

| Error Condition | Expected System Response |
|---|---|
| Unsupported file format | Reject the upload. |
| File exceeds size limit | Display maximum permitted size. |
| Empty file | Reject the upload. |
| Upload interruption | Display failure and allow retry. |
| Corrupted file | Reject the file where detected. |

### 9.4 Application Errors

| Error Condition | Expected System Response |
|---|---|
| Application submission failure | Display error and prevent duplicate submission. |
| Invalid application reference | Display application not found. |
| Unauthorized application access | Deny access. |
| Invalid status transition | Reject the operation. |
| Database connection failure | Display a temporary service error. |

### 9.5 GIS Errors

| Error Condition | Expected System Response |
|---|---|
| Map service unavailable | Display a map loading error. |
| Missing coordinates | Display location information as unavailable. |
| Invalid coordinates | Reject the location data. |
| GIS dataset unavailable | Continue displaying the rest of the application. |

---

## 10. Validation Rules

### 10.1 User Registration Validation

- Name must not be empty.
- Email must follow a valid email format.
- Password must satisfy the configured password policy.
- Required fields must be completed.
- Duplicate account identifiers shall be rejected.

### 10.2 Property Information Validation

- Property identification fields must follow defined formats.
- Survey or plot numbers must not contain invalid characters.
- Property area must be a positive numerical value.
- Latitude must be between -90 and +90.
- Longitude must be between -180 and +180.
- Mandatory property information must be provided.

### 10.3 Document Validation

- Allowed formats: PDF, JPG, JPEG and PNG.
- Maximum file size: 10 MB per file.
- Empty files shall be rejected.
- File content shall be checked against the permitted file type.
- Uploaded documents shall be associated with the correct application.

### 10.4 Application Validation

- An application must be associated with a valid property record.
- Required documents must be provided according to the application type.
- A unique application reference must be generated.
- An application cannot be submitted without mandatory information.
- Status transitions must follow the defined workflow.

### 10.5 Verification Validation

- Only authorized officers can review assigned applications.
- Verification remarks must be recorded when required.
- Final outcomes must be associated with the reviewing authority.
- Status changes must include timestamps.
- Rejected applications should contain an appropriate reason.
- Requests for additional information should specify the missing information.

---

## 11. Application Status and Workflow Rules

The application shall support the following status values:

| Status | Description |
|---|---|
| Submitted | Application successfully submitted by the user. |
| Under Review | Application is being examined by a verification officer. |
| Additional Information Required | Further documents or clarification are required. |
| Resubmitted | User has provided the requested information. |
| Approved | Application has completed the platform's verification workflow successfully. |
| Rejected | Application has been rejected with recorded reasons. |

### Workflow Rules

1. A registered user submits a verification application.
2. The system generates an application reference.
3. The application is assigned to an authorized verification officer.
4. The officer reviews property details and supporting documents.
5. The officer records remarks and updates the application status.
6. If additional information is required, the user is notified.
7. The user may submit the requested information.
8. The application proceeds through review again.
9. The authorized decision-maker records the final outcome.
10. The system stores the verification history.

---

## 12. Database Requirements

The database shall maintain structured information using logically related entities.

### Proposed Database Entities

| Entity | Description |
|---|---|
| Users | Stores registered user information and roles. |
| Properties | Stores property-related information. |
| Documents | Stores document metadata and file references. |
| Applications | Stores property verification applications. |
| Verification Records | Stores review remarks and verification outcomes. |
| Notifications | Stores user notifications. |
| Audit Logs | Stores important system activities. |

### Database Requirements

- Each record shall have a unique identifier.
- Relationships between entities shall be maintained using appropriate keys.
- Referential integrity shall be enforced.
- Sensitive information shall be protected.
- Database backups shall be maintained.
- Application status history shall be preserved.

---

## 13. External Interface Requirements

### 13.1 User Interface

The application shall provide:

- Homepage.
- Registration and login pages.
- User dashboard.
- Property submission forms.
- Document upload interface.
- GIS map interface.
- Application tracking page.
- Verification officer dashboard.
- Administrative dashboard.

### 13.2 Software Interfaces

The system may interact with:

- Database services.
- Map tile services.
- Geographical datasets.
- File storage services.
- External government data sources where authorized APIs are available.

### 13.3 Communication Interfaces

- HTTPS for secure web communication.
- REST APIs for frontend-backend communication.
- Standard database communication protocols.
- Supported file upload mechanisms.

---

## 14. System Constraints and Limitations

- The accuracy of property verification depends on the availability and reliability of source records.
- Official government data integration may require authorization.
- GIS boundary visualization depends on available spatial datasets.
- The system does not independently establish legal ownership.
- The system cannot replace official land registration or dispute resolution authorities.
- Automated verification shall not be treated as a legally binding government decision.
- The initial system may use sample, mock or publicly available datasets for demonstration.

---

## 15. Acceptance Criteria

The software shall be considered acceptable when the following conditions are satisfied:

1. Users can register, log in and log out successfully.
2. Role-based access restrictions work correctly.
3. Users can submit property information.
4. Users can upload valid supporting documents.
5. Verification applications receive unique references.
6. Officers can review assigned applications.
7. Application statuses can be updated through valid workflows.
8. Users can track application progress.
9. The GIS interface can display available property locations.
10. Administrators can manage users and applications.
11. Invalid inputs and unauthorized requests are handled correctly.
12. Verification records and reports are accessible to authorized users.

---

## 16. Conclusion

This SRS defines the expected behaviour and technical requirements of the GeoTrust Land Governance Platform.

It provides a structured foundation for software design, implementation, testing and deployment.

By defining functional workflows, security controls, validation rules and performance expectations, this document ensures that the platform is developed consistently with its primary objective of improving property information management and supporting transparent land governance processes.