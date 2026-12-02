# Student Vault

# Project: Student Vault
## Complete Frontend Development

Build a complete, responsive web application named **Student Vault**.

Tagline: **Your academic files, one vault.**

Student Vault is a file-management and academic-resource-sharing platform for students. Users can explore academic resources, create temporary private folders, upload files, share folders using links or QR codes, preview files inside the website, and download them.

Visual inspiration: A dark file-management dashboard (StackDrive style).

IMPORTANT: Build the complete FRONTEND ONLY. Do not implement the actual backend, database, authentication APIs, cloud storage, or server-side functionality yet. Use realistic mock data and frontend interactions. Keep the project architecture ready for future backend integration.

---

# 1. DESIGN SYSTEM AND VISUAL STYLE

### Colour palette
Dark charcoal and orange theme:
- Main background: #171819
- Sidebar background: #1D1E20
- Card background: #242527
- Secondary surface: #2B2C2F
- Borders: #38393C
- Primary orange: #F47721
- Orange hover: #FF8B38
- Main text: #F2F2F2
- Secondary text: #A1A1A1
- Muted text: #747474
- Success: muted green
- Warning: muted yellow

Avoid:
- Bright blue or purple themes.
- Neon colours.
- Reflective or glowing gradients.
- Excessive glassmorphism.
- Large colourful backgrounds.
- Excessive animations.

### UI style
- Dark professional file-manager appearance.
- Square and slightly rounded rectangular cards.
- Mostly 4–8px border radius for buttons and small elements.
- Larger cards can use 8–12px radius.
- Orange-filled buttons for primary actions.
- Orange-outline buttons for secondary actions.
- Grey borders for ordinary cards.
- Thin separators.
- Clean typography using Inter.
- Lucide icons.
- Subtle hover transitions.
- Clear spacing and alignment.
- No unnecessary decorative elements.

Use orange selectively for active navigation, important actions, selected cards, progress indicators, and small highlights.

The website should feel like a professional storage and file-management platform, not a colourful student landing page.

---

# 2. APPLICATION STRUCTURE

The website must open directly into the user dashboard.
Do not create a separate marketing landing page.
There is no public user registration or login system.

Create these main sections:
1. User Dashboard
2. File Manager
3. Academic Resources
4. Private Folder
5. Create Private Folder
6. Access Private Folder
7. Private Folder Viewer
8. File Preview
9. Admin Dashboard

Use a consistent sidebar and top navigation layout wherever appropriate.

---

# 3. USER DASHBOARD

This is the homepage.

### Sidebar
- Student Vault logo (with vault icon and orange accent)
- Dashboard
- My Files / File Manager
- Academic Resources
- Private Folder
- Recent Files
- Shared Files
- Admin View (toggle or link to Admin Dashboard)
- Help / About

### Top navigation
- Current section title
- Search bar
- Notifications icon (UI with mock dropdown)
- Settings icon (UI modal)

### Main dashboard content
- Welcome header: "Welcome to Student Vault" with subtitle "Your academic files, organized in one place."
- Prominent "Private Folder" button with orange outline / highlight.
- Four category cards: Documents, PDFs, Images, Other Files (icon, file count, storage indicator, category accent).
- Academic resource categories: Computer Science, Programming, Data Structures, Database Management, Python, Java, Web Development, Previous Question Papers. Clickable to open their resource sections.
- Recent uploads table: File name, File type, Size, Uploaded date, Actions (Preview, Download, More options).
- Suggested resources: Grid of document-preview cards with realistic sample academic files (syllabi, lecture notes, lab manuals).

---

# 4. FILE MANAGER

Full file-manager page:
- Search files
- Filter by file type (All, PDF, Docs, Images, Archives, Code)
- Sort by name, date, and size
- Grid / list view toggle
- File cards with icons or thumbnails, file name, size, last modified date
- Multi-select capability and batch action bar (Download, Delete mock)
- Preview and download actions

---

# 5. ACADEMIC RESOURCES

Public academic files:
- Hierarchical folder structure: Academic Resources > CSE / ECE / MECH / IT > Year (1st, 2nd, 3rd, 4th) > Subject / Lab (e.g. ADSA, Python Lab, Operating Systems, Computer Networks).
- Interactive breadcrumbs for navigation.
- Search and filter within the current folder.
- File previews and download simulation.

---

# 6. PRIVATE FOLDER (HUB)

Two large square action cards:
- Card 1: Create Folder (Icon: Folder Plus, "Create a temporary private folder and share files securely", Button: Create Folder)
- Card 2: Access Folder (Icon: Folder Lock, "Access a folder shared with you using its folder code and PIN", Button: Access Folder)

---

# 7. CREATE PRIVATE FOLDER

Folder creation form:
- Folder name
- Optional description
- Folder PIN/passcode (numeric or alphanumeric)
- Expiry duration (1 hour, 1 day, 7 days, 30 days)
- Drag-and-drop file upload area with browse button, file list (name, size, type, remove button), and simulated upload progress.
- Form validation.
- Success state upon creation displaying:
  - Folder name and description
  - Generated access code (e.g., "VAULT-8492")
  - PIN display (toggle visibility)
  - QR code (simulated SVG QR code for quick viewer link)
  - Shareable viewer link (quick access without PIN)
  - Expiry countdown timer
  - Copy link and Copy code buttons
  - Owner management link badge

---

# 8. ACCESS PRIVATE FOLDER

Access screen:
- Folder access code input
- PIN / passcode input
- "Access Folder" button
- Mock validation (pre-filled with a sample code like "VAULT-8492" and PIN "1234" for instant testing, plus custom code entry)
- Unlocks the Private Folder Viewer.

---

# 9. PRIVATE FOLDER VIEWER

Viewer interface:
- Folder name, description, file count, and live expiry countdown timer.
- Share actions: Copy Link, Show QR Code modal.
- Owner controls (if opened as owner: Delete folder, Add more files).
- Uploaded files in grid or list view with file name, icon, size, type, Preview, and Download.

---

# 10. FILE PREVIEW MODAL

Universal preview modal for files:
- Document / PDF reader simulation with page navigation and zoom.
- Image viewer with zoom.
- Code preview with syntax highlights for .py, .java, .js, .cpp.
- File metadata header, download button, and close.

---

# 11. ADMIN DASHBOARD

Administrative portal:
- Metric summary cards (Total Academic Files, Active Private Folders, Total Storage Used, Weekly Downloads).
- Academic Resource Tree manager: Add subject folder, upload public resource file.
- Storage breakdown chart/indicator.
- Recent activity log.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2c13e504-a38c-4a15-98a9-87fb1c1bfee8).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
