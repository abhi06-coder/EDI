
# 04. Database Design Document (DBD)

**Project:** GeoTrust – Land Governance Platform  
**Version:** 1.0  
**Database:** PostgreSQL  
**ORM:** Prisma  

---

## 1. Introduction

### 1.1 Purpose

The purpose of this Database Design Document (DBD) is to define the logical and physical database structure required for GeoTrust.

It establishes how data will be stored, organized, connected and retrieved while maintaining data integrity, consistency and security.

### 1.2 Database Objectives

- Store user information and authentication-related data.
- Maintain property identification and geographical information.
- Store document metadata and file references.
- Manage property verification applications.
- Track application status changes.
- Maintain verification officer assignments and review records.
- Store notifications and system activity logs.
- Support future GIS and government data integrations.

### 1.3 Database Technology

| Component | Technology |
|---|---|
| Database | PostgreSQL |
| ORM | Prisma |
| Database Type | Relational |
| Primary Key Strategy | UUID |
| Date and Time | TIMESTAMPTZ |
| GIS Support | Latitude/Longitude initially; PostGIS-compatible design |
| File Storage | Private file storage with database references |

---

## 2. Database Architecture

GeoTrust follows a relational database architecture.

The database is divided into logically connected tables. Each table represents a specific entity, and relationships are maintained through primary keys and foreign keys.

### Main Database Modules

| Module | Purpose |
|---|---|
| User Management | Stores user accounts and roles. |
| Property Management | Stores property information. |
| Document Management | Stores document metadata and references. |
| Application Management | Stores verification requests. |
| Verification Management | Stores officer reviews and outcomes. |
| GIS Management | Stores geographical property information. |
| Notification Management | Stores user notifications. |
| Audit Management | Stores important system activities. |

---

## 3. Entity Relationship Diagram (ERD)

The following ER diagram represents the proposed database structure of GeoTrust.

```mermaid
erDiagram
    USERS ||--o{ PROPERTIES : owns
    USERS ||--o{ PROPERTIES : creates
    USERS ||--o{ APPLICATIONS : submits
    USERS ||--o{ APPLICATIONS : assigned_to
    USERS ||--o{ DOCUMENTS : uploads
    USERS ||--o{ VERIFICATION_RECORDS : reviews
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : performs

    PROPERTIES ||--o{ APPLICATIONS : has
    PROPERTIES ||--o{ DOCUMENTS : has
    APPLICATIONS ||--o{ APPLICATION_DOCUMENTS : contains
    DOCUMENTS ||--o{ APPLICATION_DOCUMENTS : attached_to
    APPLICATIONS ||--o{ VERIFICATION_RECORDS : reviewed_through
    APPLICATIONS ||--o{ APPLICATION_STATUS_HISTORY : tracks

    USERS {
        uuid user_id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        enum role
        boolean is_active
        timestamptz created_at
    }

    PROPERTIES {
        uuid property_id PK
        uuid owner_id FK
        uuid created_by FK
        varchar survey_number
        varchar property_type
        numeric area
        varchar address
        numeric latitude
        numeric longitude
    }

    APPLICATIONS {
        uuid application_id PK
        varchar application_number UK
        uuid property_id FK
        uuid applicant_id FK
        uuid assigned_officer_id FK
        enum status
        timestamptz submitted_at
    }

    DOCUMENTS {
        uuid document_id PK
        uuid property_id FK
        uuid uploaded_by FK
        varchar document_type
        varchar file_name
        varchar storage_path
        timestamptz uploaded_at
    }

    APPLICATION_DOCUMENTS {
        uuid id PK
        uuid application_id FK
        uuid document_id FK
    }

    VERIFICATION_RECORDS {
        uuid verification_id PK
        uuid application_id FK
        uuid officer_id FK
        text remarks
        varchar decision
        timestamptz reviewed_at
    }

    APPLICATION_STATUS_HISTORY {
        uuid history_id PK
        uuid application_id FK
        uuid changed_by FK
        varchar previous_status
        varchar new_status
        text remarks
        timestamptz changed_at
    }

    NOTIFICATIONS {
        uuid notification_id PK
        uuid user_id FK
        varchar title
        text message
        boolean is_read
        timestamptz created_at
    }

    AUDIT_LOGS {
        uuid log_id PK
        uuid user_id FK
        varchar action
        varchar entity_type
        uuid entity_id
        timestamptz created_at
    }
```

---

## 4. Database Tables and Attributes

The proposed database consists of nine main tables.

### 4.1 USERS Table

**Purpose:** Stores registered user information and authentication details.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| user_id | UUID | PK | Unique user identifier. |
| full_name | VARCHAR(100) | NOT NULL | User's full name. |
| email | VARCHAR(150) | UNIQUE, NOT NULL | User email address. |
| phone | VARCHAR(15) | NULL | Contact number. |
| password_hash | VARCHAR(255) | NOT NULL | Hashed password. |
| role | VARCHAR(30) | NOT NULL | User role. |
| is_active | BOOLEAN | DEFAULT TRUE | Account status. |
| created_at | TIMESTAMPTZ | NOT NULL | Account creation time. |
| updated_at | TIMESTAMPTZ | NOT NULL | Last update time. |

**Allowed roles:**
- USER
- VERIFICATION_OFFICER
- ADMIN

**Relationships:**
- One user can own multiple properties.
- One user can submit multiple applications.
- One officer can review multiple applications.
- One user can upload multiple documents.
- One user can receive multiple notifications.

### 4.2 PROPERTIES Table

**Purpose:** Stores property identification, ownership-related and geographical information.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| property_id | UUID | PK | Unique property identifier. |
| owner_id | UUID | FK | Reference to property owner. |
| created_by | UUID | FK, NOT NULL | User who created the record. |
| survey_number | VARCHAR(50) | NOT NULL | Survey or plot number. |
| property_type | VARCHAR(50) | NOT NULL | Type of property. |
| area | NUMERIC(12,2) | CHECK | Property area. |
| area_unit | VARCHAR(20) | NOT NULL | Unit of measurement. |
| address | TEXT | NOT NULL | Property address. |
| village | VARCHAR(100) | NULL | Village name. |
| taluka | VARCHAR(100) | NULL | Taluka name. |
| district | VARCHAR(100) | NOT NULL | District name. |
| state | VARCHAR(100) | NOT NULL | State name. |
| pincode | VARCHAR(10) | NULL | Postal code. |
| latitude | NUMERIC(10,7) | CHECK | Geographical latitude. |
| longitude | NUMERIC(10,7) | CHECK | Geographical longitude. |
| created_at | TIMESTAMPTZ | NOT NULL | Record creation time. |
| updated_at | TIMESTAMPTZ | NOT NULL | Last update time. |

**Relationships:**
- Each property may belong to one registered owner.
- Each property is created by one user.
- One property can have multiple verification applications.
- One property can have multiple supporting documents.

**Important:** Property ownership information submitted by a user is not automatically treated as legally verified ownership.

### 4.3 APPLICATIONS Table

**Purpose:** Stores property verification requests submitted by registered users.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| application_id | UUID | PK | Unique application identifier. |
| application_number | VARCHAR(30) | UNIQUE, NOT NULL | Human-readable application reference. |
| property_id | UUID | FK, NOT NULL | Related property. |
| applicant_id | UUID | FK, NOT NULL | User submitting the application. |
| assigned_officer_id | UUID | FK, NULL | Assigned verification officer. |
| status | VARCHAR(40) | NOT NULL | Current application status. |
| application_type | VARCHAR(50) | NOT NULL | Type of verification request. |
| applicant_remarks | TEXT | NULL | Additional information from applicant. |
| submitted_at | TIMESTAMPTZ | NOT NULL | Submission date and time. |
| updated_at | TIMESTAMPTZ | NOT NULL | Last status update. |

**Allowed application statuses:**
- SUBMITTED
- UNDER_REVIEW
- ADDITIONAL_INFO_REQUIRED
- RESUBMITTED
- APPROVED
- REJECTED

**Relationships:**
- Each application belongs to one property.
- Each application is submitted by one user.
- Each application may be assigned to one verification officer.
- Each application may have multiple verification records.
- Each application may have multiple status history records.
- Each application may contain multiple supporting documents.

### 4.4 DOCUMENTS Table

**Purpose:** Stores metadata and storage references for uploaded property documents.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| document_id | UUID | PK | Unique document identifier. |
| property_id | UUID | FK, NULL | Related property. |
| uploaded_by | UUID | FK, NOT NULL | User who uploaded the document. |
| document_type | VARCHAR(50) | NOT NULL | Type of document. |
| file_name | VARCHAR(255) | NOT NULL | Original file name. |
| storage_path | TEXT | NOT NULL | Private storage reference. |
| mime_type | VARCHAR(100) | NOT NULL | File MIME type. |
| file_size | BIGINT | CHECK | File size in bytes. |
| uploaded_at | TIMESTAMPTZ | NOT NULL | Upload date and time. |
| review_status | VARCHAR(30) | NOT NULL | Document review state. |

**Example document types:**
- PROPERTY_RECORD
- OWNERSHIP_DOCUMENT
- TAX_RECEIPT
- SURVEY_MAP
- OTHER

**Document review statuses:**
- PENDING
- UNDER_REVIEW
- ACCEPTED
- REJECTED

**Relationships:**
- Each document is uploaded by one user.
- A document may be associated with a property.
- A document may be linked to multiple applications through the junction table.

### 4.5 APPLICATION_DOCUMENTS Table

**Purpose:** Creates a many-to-many relationship between applications and documents.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| id | UUID | PK | Unique relationship identifier. |
| application_id | UUID | FK, NOT NULL | Related application. |
| document_id | UUID | FK, NOT NULL | Related document. |
| attached_at | TIMESTAMPTZ | NOT NULL | Attachment date. |

**Constraints:**
- application_id references APPLICATIONS.
- document_id references DOCUMENTS.
- The combination of application_id and document_id must be unique.

### 4.6 VERIFICATION_RECORDS Table

**Purpose:** Stores verification reviews, remarks and decisions recorded by authorized officers.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| verification_id | UUID | PK | Unique verification record. |
| application_id | UUID | FK, NOT NULL | Related application. |
| officer_id | UUID | FK, NOT NULL | Reviewing officer. |
| remarks | TEXT | NOT NULL | Review observations. |
| decision | VARCHAR(40) | NOT NULL | Review decision. |
| reviewed_at | TIMESTAMPTZ | NOT NULL | Review date and time. |

**Possible decisions:**
- IN_PROGRESS
- REQUEST_INFORMATION
- RECOMMEND_APPROVAL
- RECOMMEND_REJECTION
- APPROVED
- REJECTED

The recommendation and final decision are distinct. Only an authorized decision-maker may record a final outcome according to the configured workflow.

### 4.7 APPLICATION_STATUS_HISTORY Table

**Purpose:** Maintains a historical record of application status changes.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| history_id | UUID | PK | Unique history identifier. |
| application_id | UUID | FK, NOT NULL | Related application. |
| changed_by | UUID | FK, NOT NULL | User performing the change. |
| previous_status | VARCHAR(40) | NULL | Previous status. |
| new_status | VARCHAR(40) | NOT NULL | New status. |
| remarks | TEXT | NULL | Reason for status change. |
| changed_at | TIMESTAMPTZ | NOT NULL | Change timestamp. |

**Purpose of maintaining history:**
- Track the complete application lifecycle.
- Identify who changed an application status.
- Record the reason for changes.
- Provide transparency during verification.

### 4.8 NOTIFICATIONS Table

**Purpose:** Stores notifications associated with individual users.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| notification_id | UUID | PK | Unique notification identifier. |
| user_id | UUID | FK, NOT NULL | Notification recipient. |
| title | VARCHAR(150) | NOT NULL | Notification heading. |
| message | TEXT | NOT NULL | Notification content. |
| is_read | BOOLEAN | DEFAULT FALSE | Read status. |
| created_at | TIMESTAMPTZ | NOT NULL | Notification creation time. |

**Examples:**
- Application submitted successfully.
- Application assigned for review.
- Additional information required.
- Verification completed.
- Application rejected.

### 4.9 AUDIT_LOGS Table

**Purpose:** Maintains records of important activities performed within the platform.

| Column Name | Data Type | Key / Constraint | Description |
|---|---|---|---|
| log_id | UUID | PK | Unique log identifier. |
| user_id | UUID | FK, NULL | User performing the action. |
| action | VARCHAR(100) | NOT NULL | Action performed. |
| entity_type | VARCHAR(50) | NOT NULL | Affected entity type. |
| entity_id | UUID | NULL | Identifier of affected record. |
| details | JSONB | NULL | Additional activity information. |
| ip_address | INET | NULL | Request IP address, if collected. |
| created_at | TIMESTAMPTZ | NOT NULL | Activity timestamp. |

Audit logs should be protected from unauthorized modification and should not contain passwords, authentication tokens or unnecessary sensitive information.

---

## 5. Primary Keys and Foreign Keys

### 5.1 Primary Keys

Each table uses a UUID-based primary key to uniquely identify its records.

| Table | Primary Key |
|---|---|
| USERS | user_id |
| PROPERTIES | property_id |
| APPLICATIONS | application_id |
| DOCUMENTS | document_id |
| APPLICATION_DOCUMENTS | id |
| VERIFICATION_RECORDS | verification_id |
| APPLICATION_STATUS_HISTORY | history_id |
| NOTIFICATIONS | notification_id |
| AUDIT_LOGS | log_id |

### 5.2 Foreign Key Relationships

| Child Table | Foreign Key | Parent Table |
|---|---|---|
| PROPERTIES | owner_id | USERS |
| PROPERTIES | created_by | USERS |
| APPLICATIONS | property_id | PROPERTIES |
| APPLICATIONS | applicant_id | USERS |
| APPLICATIONS | assigned_officer_id | USERS |
| DOCUMENTS | property_id | PROPERTIES |
| DOCUMENTS | uploaded_by | USERS |
| APPLICATION_DOCUMENTS | application_id | APPLICATIONS |
| APPLICATION_DOCUMENTS | document_id | DOCUMENTS |
| VERIFICATION_RECORDS | application_id | APPLICATIONS |
| VERIFICATION_RECORDS | officer_id | USERS |
| APPLICATION_STATUS_HISTORY | application_id | APPLICATIONS |
| APPLICATION_STATUS_HISTORY | changed_by | USERS |
| NOTIFICATIONS | user_id | USERS |
| AUDIT_LOGS | user_id | USERS |

---

## 6. Database Relationships

| Relationship | Type | Explanation |
|---|---|---|
| Users → Properties | One-to-Many | One user can own or create multiple property records. |
| Users → Applications | One-to-Many | One user can submit multiple applications. |
| Properties → Applications | One-to-Many | One property can have multiple verification applications. |
| Users → Documents | One-to-Many | One user can upload multiple documents. |
| Applications ↔ Documents | Many-to-Many | One application can contain multiple documents, and documents may be reused across applications. |
| Applications → Verification Records | One-to-Many | An application can have multiple review records. |
| Applications → Status History | One-to-Many | An application can have multiple status changes. |
| Users → Notifications | One-to-Many | One user can receive multiple notifications. |
| Users → Audit Logs | One-to-Many | One user can perform multiple recorded actions. |

---

## 7. Database Constraints and Integrity Rules

### 7.1 Entity Integrity

- Every table must have a primary key.
- Primary key values must be unique.
- Primary key values cannot be NULL.

### 7.2 Referential Integrity

- Foreign keys must reference existing records.
- Applications cannot reference nonexistent properties.
- Documents cannot reference nonexistent users.
- Verification records cannot reference nonexistent applications.
- Deletion of important records must not silently destroy related historical information.

### 7.3 Domain Constraints

- Email addresses must be unique.
- User roles must belong to the allowed role set.
- Property area must be greater than zero.
- Latitude must be between -90 and +90.
- Longitude must be between -180 and +180.
- File size must be positive and within the configured upload limit.
- Application statuses must belong to the defined workflow states.

### 7.4 Business Constraints

- Only authorized users may assign applications.
- Only authorized verification officers may review assigned applications.
- An application must reference an existing property.
- An application must have a unique application number.
- Required documents must be submitted before an application can enter review.
- Final application outcomes must be recorded by authorized personnel.
- Application status changes must be stored in the status history table.

### 7.5 Deletion Rules

- Users with associated applications should generally be deactivated rather than deleted.
- Properties associated with applications should be protected from accidental deletion.
- Verification records and audit logs should be retained according to the data retention policy.
- Document deletion should be restricted and audited.

---

## 8. Sample Database Records

The following records are fictional examples for development and demonstration purposes.

### 8.1 Sample USERS

| user_id | full_name | email | role | is_active |
|---|---|---|---|---|
| U001 | Amit Patil | amit@example.com | USER | TRUE |
| U002 | Neha Sharma | neha@example.com | VERIFICATION_OFFICER | TRUE |
| U003 | Admin User | admin@example.com | ADMIN | TRUE |

### 8.2 Sample PROPERTIES

| property_id | owner_id | survey_number | property_type | area | district |
|---|---|---|---|---|---|
| P001 | U001 | 125/2 | Residential | 1200.00 | Nashik |
| P002 | U001 | 87/1 | Agricultural | 2.50 | Pune |

*Area units are illustrative and should be stored explicitly in the area_unit column.*

### 8.3 Sample APPLICATIONS

| application_id | application_number | property_id | applicant_id | assigned_officer_id | status |
|---|---|---|---|---|---|
| A001 | GT-2026-0001 | P001 | U001 | U002 | UNDER_REVIEW |
| A002 | GT-2026-0002 | P002 | U001 | NULL | SUBMITTED |

### 8.4 Sample DOCUMENTS

| document_id | property_id | uploaded_by | document_type | file_name |
|---|---|---|---|---|
| D001 | P001 | U001 | PROPERTY_RECORD | property_record.pdf |
| D002 | P001 | U001 | TAX_RECEIPT | tax_receipt.pdf |
| D003 | P002 | U001 | SURVEY_MAP | survey_map.pdf |

### 8.5 Sample VERIFICATION_RECORDS

| verification_id | application_id | officer_id | decision | remarks |
|---|---|---|---|---|
| V001 | A001 | U002 | IN_PROGRESS | Documents are under review. |

### 8.6 Sample APPLICATION_STATUS_HISTORY

| history_id | application_id | previous_status | new_status | changed_by |
|---|---|---|---|---|
| H001 | A001 | NULL | SUBMITTED | U001 |
| H002 | A001 | SUBMITTED | UNDER_REVIEW | U002 |

### 8.7 Sample NOTIFICATIONS

| notification_id | user_id | title | is_read |
|---|---|---|---|
| N001 | U001 | Application Submitted | TRUE |
| N002 | U001 | Application Under Review | FALSE |

### 8.8 Sample AUDIT_LOGS

| log_id | user_id | action | entity_type | entity_id |
|---|---|---|---|---|
| L001 | U001 | CREATE | PROPERTY | P001 |
| L002 | U001 | SUBMIT | APPLICATION | A001 |

*The sample identifiers above are shortened for readability. Actual database records shall use valid UUID values.*

---

## 9. Database Indexing Strategy

Indexes shall be created on frequently searched columns to improve query performance.

| Table | Indexed Column | Purpose |
|---|---|---|
| USERS | email | Fast user authentication lookup. |
| PROPERTIES | survey_number | Property identification search. |
| PROPERTIES | district | Location-based filtering. |
| APPLICATIONS | application_number | Application tracking. |
| APPLICATIONS | applicant_id | User-specific application retrieval. |
| APPLICATIONS | assigned_officer_id | Officer-specific application retrieval. |
| APPLICATIONS | status | Status-based filtering. |
| DOCUMENTS | uploaded_by | User document retrieval. |
| VERIFICATION_RECORDS | application_id | Verification history lookup. |
| APPLICATION_STATUS_HISTORY | application_id | Application timeline retrieval. |
| NOTIFICATIONS | user_id, is_read | Unread notification retrieval. |
| AUDIT_LOGS | created_at | Time-based activity retrieval. |

Indexes should be selected based on actual query patterns and database performance testing.

---

## 10. GIS and Spatial Data Design

GIS functionality is an important component of GeoTrust.

### 10.1 Initial Implementation

The initial database shall store:

- Latitude.
- Longitude.
- Property address.
- District.
- Village.
- Taluka.

The latitude and longitude values will be used to represent property locations on the map.

### 10.2 Future GIS Enhancement

The database may be extended using the PostgreSQL PostGIS extension.

This would support:

- Spatial geometry storage.
- Property boundary representation.
- Polygon-based land parcel visualization.
- Spatial queries.
- Distance-based property searches.
- Geographical intersection analysis.

### 10.3 GIS Limitation

A geographical marker represents a location, not an authenticated property boundary.

Actual parcel boundaries require reliable spatial datasets from appropriate sources.

---

## 11. Data Security and Backup Strategy

### 11.1 Data Security

- Passwords shall be stored as secure hashes.
- Private document paths shall not be exposed publicly.
- Database credentials shall be stored in environment variables.
- Database access shall be restricted.
- Role-based authorization shall protect sensitive records.
- Audit logs shall record important operations.

### 11.2 Backup Strategy

- Perform scheduled database backups.
- Maintain backups in a separate secure location.
- Include document storage in the backup strategy.
- Test database restoration periodically.
- Restrict backup access to authorized administrators.

---

## 12. Database Implementation Considerations

The database shall be implemented using PostgreSQL with Prisma ORM.

The Prisma schema shall define:

- Models corresponding to database tables.
- UUID primary keys.
- Foreign key relationships.
- Enumerated roles and statuses.
- Unique constraints.
- Required and optional fields.
- Timestamps.
- Database indexes.

Database migrations shall be used to manage schema changes throughout development.

---

## 13. Future Database Enhancements

The following tables or modules may be added in future versions:

| Proposed Module | Purpose |
|---|---|
| Property Boundaries | Store GIS polygon information. |
| External Data Sources | Track imported government and public datasets. |
| Data Discrepancies | Record inconsistencies between available records. |
| Document Verification | Store detailed document verification outcomes. |
| Payment Records | Support future fee or payment workflows. |
| System Settings | Store configurable application settings. |
| Property Transactions | Maintain property transaction-related information. |

These enhancements are optional and are not required for the initial implementation.

---

## 14. Database Design Acceptance Criteria

The database design shall be considered complete when:

1. All major entities are identified.
2. Primary keys and foreign keys are defined.
3. Relationships between entities are established.
4. Database tables support all major GeoTrust modules.
5. Constraints maintain data integrity.
6. Sample records can be inserted successfully.
7. Application status history can be maintained.
8. Property geographical information can be stored.
9. Database queries can retrieve role-specific information.
10. The design supports future GIS and external data integration.

---

## 15. Conclusion

The GeoTrust database design provides a structured relational foundation for managing property information and verification workflows.

By using PostgreSQL and Prisma ORM, the system can maintain relationships between users, properties, documents, applications and verification records.

The design emphasizes data integrity, traceability, security and scalability while allowing future integration of advanced GIS capabilities and authoritative land datasets.
