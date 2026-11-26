# 03. UI/UX Design Document

## 1. Introduction

### 1.1 Purpose

The purpose of this document is to define the user interface and user experience requirements of GeoTrust – Land Governance Platform.

It describes how the application should look, how users should navigate between pages, how information should be presented and how the interface should adapt to different screen sizes.

### 1.2 Design Objectives

The primary UI/UX objectives are:

- Provide a clean and professional interface.
- Establish trust through consistent visual design.
- Make property information easy to understand.
- Simplify property submission and verification workflows.
- Provide intuitive dashboards for different user roles.
- Make geographical information easy to explore.
- Ensure accessibility across desktop, tablet and mobile devices.
- Maintain consistency across all application modules.

### 1.3 Design Philosophy

GeoTrust follows five major design principles:

1. **Trust:** Use professional colours, clear information and consistent layouts.
2. **Simplicity:** Avoid unnecessary visual elements and complicated navigation.
3. **Transparency:** Display application status and verification progress clearly.
4. **Accessibility:** Ensure readable typography, sufficient contrast and responsive layouts.
5. **Consistency:** Reuse common buttons, forms, cards, tables and navigation elements.

---

## 2. Visual Design Direction

### 2.1 Overall Theme

The platform shall use a modern institutional dashboard design inspired by digital governance platforms and professional real estate management applications.

The interface should combine:

- Clean white and light-grey surfaces.
- Deep navy and green branding.
- Clear typography.
- Structured information cards.
- Interactive GIS maps.
- Simple navigation.
- Professional data tables.

### 2.2 Design References

The following websites can be used as visual references for design inspiration.

| Reference Website | Design Inspiration |
|---|---|
| India.gov.in | Government-oriented design and information presentation. |
| Digital India | Institutional branding and accessible layouts. |
| BhuNaksha | Land parcel and geographical visualization concepts. |
| Google Maps | Interactive map navigation and location exploration. |
| Stripe Dashboard | Clean dashboards, cards and data presentation. |
| Zillow | Property information presentation and real estate interfaces. |

Reference websites are inspiration sources only. GeoTrust shall maintain its own branding and interface structure.

### 2.3 Reference Screenshots

Reference screenshots should be collected during the design phase and stored in the project documentation.

Suggested screenshots:

- Government portal homepage.
- Land parcel map interface.
- Property information page.
- Professional administrative dashboard.
- Mobile navigation layout.

Screenshots should be used for studying layout patterns, navigation and visual hierarchy rather than copying complete designs.

---

## 3. Branding and Colour Palette

### 3.1 Brand Identity

**Project Name:** GeoTrust

**Brand Concept:** Geographic Information + Trust

The visual identity should communicate transparency, security, land information management and digital governance.

### 3.2 Primary Colour Palette

| Colour | Hex Code | Usage |
|---|---|---|
| Deep Navy | #142B4A | Primary branding, headers and navigation. |
| Trust Green | #21865B | Primary actions and verification indicators. |
| White | #FFFFFF | Main content backgrounds and cards. |
| Light Grey | #F4F6F8 | Application background. |
| Dark Grey | #344054 | Main text. |
| Medium Grey | #667085 | Secondary text and labels. |
| Border Grey | #E4E7EC | Borders and dividers. |

### 3.3 Status Colours

| Status | Colour | Hex Code |
|---|---|---|
| Approved | Green | #21865B |
| Pending | Amber | #D99019 |
| Under Review | Blue | #3478C5 |
| Rejected | Red | #D64545 |
| Additional Information Required | Orange | #E58A2B |

Status colours should always be accompanied by readable text labels rather than relying on colour alone.

### 3.4 Colour Usage Guidelines

- Navy shall represent the primary brand identity.
- Green shall represent important actions and successful verification states.
- White shall be used for content cards and panels.
- Light grey shall provide visual separation between sections.
- Red shall be reserved for errors and rejected states.
- Colours shall maintain sufficient contrast for readability.

---

## 4. Typography

The platform shall use a clean, modern sans-serif typography system.

### 4.1 Recommended Fonts

- Primary Font: Inter.
- Alternative Font: Roboto.
- Fallback: Arial, sans-serif.

### 4.2 Typography Hierarchy

| Element | Font Size | Font Weight |
|---|---|---|
| Main Page Heading | 28–32 px | 700 |
| Section Heading | 20–24 px | 600 |
| Card Heading | 16–18 px | 600 |
| Body Text | 14–16 px | 400 |
| Form Labels | 13–14 px | 500 |
| Helper Text | 12–13 px | 400 |
| Navigation Text | 14–15 px | 500 |

### 4.3 Typography Guidelines

- Headings shall have a clear visual hierarchy.
- Body text shall remain readable.
- Important property information shall use medium or semibold weights.
- Tables shall use consistent font sizing.
- Long descriptions shall use appropriate line spacing.

---

## 5. Global Layout Structure

### 5.1 Public Website Layout

The public-facing pages shall consist of:

1. Header and navigation.
2. Hero section.
3. Platform introduction.
4. Key features.
5. How GeoTrust works.
6. Call-to-action section.
7. Footer.

### 5.2 Authenticated Application Layout

The authenticated application shall follow a dashboard layout.

**Desktop Structure:**

- Left sidebar for navigation.
- Top header for page title and user profile.
- Main content area.
- Cards, tables, forms and map panels depending on the selected module.

**Mobile Structure:**

- Compact top navigation.
- Collapsible navigation drawer.
- Full-width content.
- Vertically stacked cards and forms.

### 5.3 Layout Grid

Recommended desktop content width: 1200–1440 px.

Recommended sidebar width: 240–260 px.

Recommended spacing system:

- 4 px: Very small spacing.
- 8 px: Compact spacing.
- 16 px: Standard spacing.
- 24 px: Section spacing.
- 32 px: Major content spacing.

---

## 6. Navigation Design

### 6.1 Public Navigation

The public header shall contain:

- GeoTrust logo.
- Home.
- About.
- Features.
- How It Works.
- Contact.
- Sign In.
- Verify a Property.

### 6.2 User Dashboard Navigation

The registered user sidebar shall contain:

- Dashboard.
- My Properties.
- Add Property.
- Verification Applications.
- Track Applications.
- Documents.
- Notifications.
- Profile.
- Logout.

### 6.3 Verification Officer Navigation

The verification officer sidebar shall contain:

- Dashboard.
- Assigned Applications.
- Pending Reviews.
- Document Review.
- Verification History.
- Profile.
- Logout.

### 6.4 Administrator Navigation

The administrator sidebar shall contain:

- Dashboard.
- User Management.
- Property Management.
- All Applications.
- Officer Management.
- Application Assignment.
- Verification Records.
- Reports and Analytics.
- System Settings.
- Logout.

Navigation items shall be displayed according to the authenticated user's role.

---

## 7. Page Layouts and Screen Specifications

### 7.1 Homepage

**Purpose:** Introduce GeoTrust and explain its services.

**Layout:**

- Header with logo and navigation.
- Hero section with project title and description.
- Primary CTA: Verify a Property.
- Secondary CTA: Explore Platform.
- Feature cards.
- How It Works section.
- Benefits section.
- Footer.

**Expected Elements:**

- Project branding.
- Short platform introduction.
- GIS/property-related visual.
- Feature descriptions.
- Clear action buttons.

### 7.2 Login Page

**Purpose:** Allow registered users to access their accounts.

**Layout:**

- GeoTrust logo.
- Welcome heading.
- Email input.
- Password input.
- Login button.
- Registration link.
- Forgot password link, if implemented.

**Expected Behaviour:**

- Validate required fields.
- Display authentication errors.
- Redirect users to their role-specific dashboards.

### 7.3 Registration Page

**Purpose:** Allow new users to create accounts.

**Layout:**

- Registration heading.
- Full name field.
- Email field.
- Phone number field, if required.
- Password field.
- Confirm password field.
- Terms acceptance, if applicable.
- Create Account button.
- Login link.

### 7.4 User Dashboard

**Purpose:** Provide a summary of the user's property-related activities.

**Layout:**

Top section:
- Welcome message.
- User profile information.

Summary cards:
- Total Properties.
- Total Applications.
- Pending Applications.
- Approved Applications.

Main sections:
- Recent Applications table.
- Property overview.
- Recent notifications.
- Quick action buttons.

### 7.5 Property Management Page

**Purpose:** Display and manage property records.

**Layout:**

- Page heading.
- Add Property button.
- Search bar.
- Filters.
- Property table or card layout.

**Property Information:**

- Property ID.
- Survey Number.
- Property Type.
- Location.
- Area.
- Verification Status.
- Actions.

### 7.6 Add Property Page

**Purpose:** Collect property information from registered users.

**Form Sections:**

**A. Property Identification**
- Survey Number.
- Property Type.
- Property Area.

**B. Ownership and Applicant Information**
- Applicant Name.
- Owner Details, where applicable.

**C. Location Information**
- Address.
- District.
- State.
- PIN Code.
- Latitude and Longitude, where available.

**D. Supporting Documents**
- Property-related documents.
- Supporting ownership records.
- Other relevant attachments.

**Actions:**
- Save Draft, if supported.
- Submit Property.

### 7.7 Verification Application Page

**Purpose:** Allow users to request property verification.

**Layout:**

- Application heading.
- Property selection.
- Application details.
- Supporting document selection.
- Declaration or confirmation.
- Submit Application button.

After submission, the system shall display an application reference number.

### 7.8 Application Tracking Page

**Purpose:** Allow users to monitor verification progress.

**Layout:**

- Application reference.
- Property information.
- Current status badge.
- Timeline of application stages.
- Verification remarks.
- Additional document requirements, if applicable.

### 7.9 GIS Map Page

**Purpose:** Provide geographical visualization of property locations.

**Layout:**

- Full or large map panel.
- Search location field.
- Map controls.
- Property markers.
- Optional property filters.
- Property information panel.

**Expected Interactions:**

- Zoom in and zoom out.
- Pan across the map.
- Select a property marker.
- View available property information.
- Display property boundaries when spatial data is available.

### 7.10 Verification Officer Dashboard

**Purpose:** Help verification officers manage assigned applications.

**Layout:**

Summary cards:
- Assigned Applications.
- Pending Reviews.
- Under Review.
- Completed Reviews.

Main sections:
- Assigned applications table.
- Priority or ageing indicators, if implemented.
- Recent verification activity.

**Application Review Screen:**

- Application details.
- Property information.
- Document preview.
- GIS location view.
- Verification remarks form.
- Request Additional Information action.
- Recommend Approval action.
- Recommend Rejection action.

### 7.11 Administrator Dashboard

**Purpose:** Provide centralized system management.

**Layout:**

Summary cards:
- Total Users.
- Total Properties.
- Total Applications.
- Pending Applications.
- Completed Applications.

Main sections:
- Application overview.
- Recent activities.
- User management.
- Officer assignment.
- Application monitoring.
- Reports and analytics.

### 7.12 Reports Page

**Purpose:** Display structured verification information.

**Layout:**

- Report title.
- Application reference.
- Property details.
- Applicant information.
- Verification remarks.
- Final workflow status.
- Reviewing officer details.
- Relevant dates.

---

## 8. Component Design System

### 8.1 Buttons

| Button Type | Appearance | Usage |
|---|---|---|
| Primary | Green background, white text | Main actions and submissions. |
| Secondary | White background, navy border | Alternative actions. |
| Danger | Red background, white text | Delete or destructive operations. |
| Text Button | Transparent background | Minor navigation actions. |
| Disabled | Muted grey appearance | Unavailable actions. |

Buttons shall have consistent padding, border radius and hover states.

### 8.2 Form Components

The following form components shall be standardized:

- Text input.
- Email input.
- Password input.
- Number input.
- Dropdown/select.
- Date picker.
- Text area.
- File upload.
- Checkbox.
- Radio button.

Each field shall support:

- Visible labels.
- Required-field indicators.
- Validation messages.
- Helper text where necessary.
- Focus and disabled states.

### 8.3 Cards

Cards shall be used for:

- Dashboard statistics.
- Property summaries.
- Application summaries.
- Notifications.
- Feature descriptions.

Cards shall use white backgrounds, subtle borders and consistent spacing.

### 8.4 Tables

Tables shall be used for administrative and application management.

Common table features:

- Column headings.
- Search.
- Filters.
- Pagination.
- Status indicators.
- Row-level actions.

### 8.5 Status Badges

Status badges shall use the defined status colours.

Examples:

- Approved.
- Pending.
- Under Review.
- Rejected.
- Additional Information Required.

### 8.6 Modals and Dialogs

Modals shall be used for:

- Confirmation before destructive operations.
- Application assignment.
- Important status updates.
- Document or property detail previews.

---

## 9. Dashboard Design Standards

All dashboards shall follow a consistent design pattern.

### Standard Dashboard Structure

1. Sidebar navigation.
2. Top header.
3. Page heading.
4. Summary cards.
5. Main data section.
6. Recent activity section.

### Dashboard Guidelines

- Important statistics shall appear near the top.
- Tables shall have readable column widths.
- Filters shall be easy to locate.
- Actions shall be clearly identifiable.
- Empty states shall provide helpful instructions.
- Loading states shall be displayed while data is being retrieved.

---

## 10. GIS Interface Design Standards

The GIS interface is one of the major visual components of GeoTrust.

### Design Requirements

- Use a large, interactive map area.
- Display available properties through map markers.
- Use consistent marker styles.
- Provide a clear property information panel.
- Keep map controls accessible.
- Support responsive map dimensions.
- Display a helpful message when geographical information is unavailable.

### Map Information Panel

When a user selects a property marker, the panel may display:

- Property ID.
- Survey Number.
- Property Type.
- Location.
- Area.
- Available Verification Status.
- View Details action.

Only information authorized for the current user shall be displayed.

---

## 11. Responsive Design Requirements

The interface shall adapt to different devices.

### 11.1 Desktop Layout

Target viewport: 1024 px and above.

- Persistent left sidebar.
- Horizontal top navigation.
- Multi-column dashboard cards.
- Full property tables.
- Large GIS map interface.
- Side-by-side content sections.

### 11.2 Tablet Layout

Target viewport: 768–1023 px.

- Collapsible sidebar.
- Two-column dashboard cards where space permits.
- Responsive tables.
- Adaptable map panels.
- Reduced horizontal spacing.

### 11.3 Mobile Layout

Target viewport: Below 768 px.

- Compact navigation header.
- Collapsible navigation drawer.
- Single-column content.
- Vertically stacked dashboard cards.
- Full-width form fields.
- Scrollable or card-based data tables.
- Touch-friendly buttons and controls.
- Responsive GIS map interface.

### 11.4 Responsive Design Rules

- Avoid horizontal overflow.
- Maintain readable text sizes.
- Use flexible widths.
- Ensure adequate spacing between interactive controls.
- Keep primary actions accessible.
- Allow tables to scroll or transform into mobile-friendly layouts.

---

## 12. Accessibility Requirements

The interface should follow common web accessibility practices.

- Use sufficient text and background contrast.
- Provide labels for all form fields.
- Use descriptive button names.
- Support keyboard navigation.
- Display visible focus indicators.
- Avoid relying only on colour to communicate information.
- Provide alternative text for meaningful images.
- Maintain a logical heading structure.

---

## 13. User Experience and Interaction Guidelines

### 13.1 Navigation Feedback

The currently selected navigation item shall be visually highlighted.

### 13.2 Loading Feedback

The system shall display loading indicators during data retrieval and submission.

### 13.3 Success Feedback

Successful actions shall display confirmation messages.

Examples:
- Property submitted successfully.
- Application created successfully.
- Document uploaded successfully.

### 13.4 Error Feedback

Errors shall be presented near the relevant form field or action.

### 13.5 Empty States

When no records are available, the system shall display a meaningful message and an appropriate next action.

### 13.6 Confirmation Dialogues

Important or destructive operations shall require confirmation where appropriate.

---

## 14. Figma Design Requirements

Figma shall be used as the preferred design and prototyping tool, if available.

### Recommended Figma Pages

1. Design System.
2. Public Website.
3. Authentication.
4. User Dashboard.
5. Property Management.
6. Verification Workflow.
7. GIS Interface.
8. Verification Officer Dashboard.
9. Administrator Dashboard.
10. Responsive Mobile Designs.

### Recommended Design Frames

| Device | Frame Size |
|---|---|
| Desktop | 1440 × 900 px |
| Laptop | 1280 × 800 px |
| Tablet | 768 × 1024 px |
| Mobile | 390 × 844 px |

These are reference frame sizes, not strict device limitations.

### Figma Deliverables

- High-fidelity page designs.
- Reusable component library.
- Typography and colour styles.
- Interactive navigation prototype.
- Responsive layout variations.
- Design annotations for developers.

No Figma file is assumed to exist at the time of writing this document.

---

## 15. UI/UX Design Acceptance Criteria

The design shall be considered complete when:

1. All major application pages have defined layouts.
2. A consistent colour palette and typography system is established.
3. Navigation is defined for every user role.
4. Buttons and form components follow a common design system.
5. User, officer and administrator dashboards are designed.
6. The GIS interface has a defined layout.
7. Application tracking and verification screens are designed.
8. Desktop, tablet and mobile layouts are considered.
9. Loading, error, success and empty states are defined.
10. Accessibility and usability requirements are addressed.

---

## 16. Conclusion

The GeoTrust UI/UX design focuses on providing a professional, accessible and trustworthy digital experience for land governance and property verification.

A consistent visual identity, role-based navigation, structured dashboards and GIS-based property visualization will make the platform easier to understand and operate.

This document serves as the design reference for frontend development and future UI improvements.