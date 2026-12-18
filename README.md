# Kelantan Dhamma Volunteer Group — Activity Management & Registration System

A responsive web application for **Kelantan Dhamma Volunteer Group** (*"Serving with Compassion"* · `info.dvgkel@gmail.com`) built with **HTML5**, **CSS3**, **Vanilla JavaScript (ES6+)**, **Google Apps Script**, and **Google Sheets**.

---

## Application Architecture (3 Pages)

1. **`index.html` — DVG Activity Hub** *(Public Linktree-style directory)*
   - Displays all published activities with category tabs, keyword search, status filter, multi-day date ranges, venue, remaining spots, **Open Form**, and **Share Form** modal (WhatsApp, Telegram, Email, Device Share, Full Group Invitation Copy, Direct Link Copy).
   - Contains **no public link to the Admin Dashboard**.
2. **`activity.html?id=ACT-XXX` — Individual Registration Form** *(Public Shareable Programme Page)*
   - Displays programme details, poster, multi-day schedule, Google Maps link, PIC contact details, dynamic custom registration fields, validation, duplicate email protection, live capacity checks, Share Form button, and printable confirmation slip with registration reference (`DVG-YYYY-XXXX`).
3. **`admin.html` — DVG Activity Management Dashboard** *(Private Bookmark-Only Workspace)*
   - Password-authenticated portal for **Super Admins** and **Activity PICs** with First-Run Super Admin Setup, Dashboard Overview metrics, Activity CRUD (including manual cover image upload & multi-day date support), Interactive Custom Form Builder (11 field types), Participant Management (search, filters, waitlist promotion, cancellations, CSV export, printable roster), Coordinator Account RBAC, and Google Sheets connection dialog.

---

## Project Structure

```text
dhamma-volunteer/
├── index.html          # Page 1: Public DVG Activity Hub
├── activity.html       # Page 2: Individual Registration Form & Details
├── admin.html          # Page 3: Private DVG Activity Management Dashboard
├── css/
│   ├── style.css       # Core design tokens, public hub, form & share modal styles
│   ├── admin.css       # Admin dashboard, login, form builder & coordinator styles
│   └── responsive.css  # Desktop, tablet, and mobile breakpoints
├── js/
│   ├── api.js          # Google Apps Script API client, URL validator & session token store
│   ├── app.js          # Data helpers, validation, date formatting & DVG Activity Hub
│   ├── share.js        # Share Form modal (WhatsApp, Telegram, Email, Copy Invitation/Link)
│   ├── activity.js     # Activity detail loader & Google Maps link rendering
│   ├── registration.js # Dynamic registration form renderer & confirmation slip
│   ├── admin.js        # Auth gate, Activity CRUD, Participants, RBAC & Sheets setup
│   └── form-builder.js # Drag-and-drop Custom Form Builder (11 field types)
├── backend/
│   └── Code.gs         # Complete Google Apps Script backend & Sheets database schema
├── public/
│   └── assets/aistudio/DVGK_logo_a6cf64a5.png
└── README.md
```

---

## Step 1: Google Sheets & Google Apps Script Setup

Follow these steps once to create your live database inside your own Google Drive:

1. **Create the Google Sheet**
   - Go to [Google Sheets](https://sheets.google.com) signed in with your organisation Google account (e.g., `info.dvgkel@gmail.com`).
   - Create a new **Blank spreadsheet** and name it: `Kelantan DVG Database`.
2. **Open Apps Script & Paste Backend Code**
   - In the spreadsheet menu bar, click **Extensions → Apps Script**.
   - Delete any placeholder code (`function myFunction() {}`) inside `Code.gs`.
   - Open `backend/Code.gs` from this project, copy the entire file, and paste it into the Apps Script editor.
   - Click the **Save** icon (`Ctrl+S` / `Cmd+S`) and name the project `Kelantan DVG API`.
3. **Initialize the 4 Database Tabs**
   - In the top toolbar of the Apps Script editor, select **`setupDatabase`** in the function dropdown next to *Debug*, then click **Run**.
   - Approve the permission prompt (*Review permissions → Choose your Google account → Advanced → Go to Kelantan DVG API (unsafe) → Allow*).
   - Return to your Google Sheet tab to confirm 4 formatted tabs now exist: `Activities`, `FormFields`, `Registrations`, and `Users`.
   - Uploaded posters and volunteer documents are automatically stored in a Google Drive folder named **`Kelantan DVG Uploads`**.
4. **Deploy as a Web App**
   - Back in Apps Script, click **Deploy → New deployment**.
   - Click the gear icon next to *Select type* and choose **Web app**.
   - Set **Description**: `Kelantan DVG Web App v1`
   - Set **Execute as**: `Me`
   - Set **Who has access**: `Anyone`
   - Click **Deploy** and copy the **`Web app URL`** ending in `/exec` (e.g., `https://script.google.com/macros/s/.../exec`).

> **Tip**: Whenever you edit `backend/Code.gs` in the future, choose **Deploy → Manage deployments → Edit (pencil icon) → Version: New version → Deploy** so the same `/exec` URL remains valid.

---

## Step 2: Connect the Frontend & Set Up Your Super Admin Account

1. **Make the Connection Permanent for All Public Visitors (Recommended Before Hosting)**
   - Open `/js/api.js` and paste your copied `/exec` URL into `DEPLOYED_GAS_URL`:
     ```js
     export const DEPLOYED_GAS_URL = 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec';
     ```
2. **Quick Connect via Admin Browser Setup (For Immediate Testing)**
   - Open `/admin.html` in your browser and bookmark it privately for coordinators.
   - Click **Connect Google Sheets**, paste your `/exec` Web App URL, click **Test Connection**, and click **Save Connection**.
3. **First-Run Super Admin Registration**
   - When the connected Google Sheet has no users yet, `/admin.html` automatically displays the **First-Run Super Admin Setup** screen.
   - Enter your coordinator name, email (`info.dvgkel@gmail.com`), and an 8+ character password.
   - Passwords are salted and hashed with 1,000 rounds of SHA-256 on the server before being written to the `Users` tab; plaintext passwords are never stored.
4. **Create Coordinator (`Activity PIC`) Accounts**
   - Once signed in, open **Coordinator Accounts** in the admin sidebar to create accounts for Activity PICs and assign only their specific programmes.

---

## Step 3: Build & Deploy to Static Hosting

1. Install dependencies (first time only):
   ```bash
   npm install
   ```
2. Build the production static bundle into `dist/`:
   ```bash
   npm run build
   ```
3. Upload the generated `dist/` folder to any static host (**Netlify Drop**, **Cloudflare Pages**, **Vercel**, **GitHub Pages**, or **Firebase Hosting**).
4. Share only the public URLs:
   - Public Volunteer Directory: `https://your-domain.org/`
   - Direct Programme Form: `https://your-domain.org/activity.html?id=ACT-001#register` *(accessible anytime via **Share Form**)*
   - Coordinator Dashboard *(do not share publicly)*: `https://your-domain.org/admin.html`

---

## Stage 7 End-to-End Verification Checklist

All core flows have been audited and verified:

- [x] **Database Initialization**: `setupDatabase()` creates `Activities`, `FormFields`, `Registrations`, and `Users` sheets with text number formatting (`@`) to preserve dates, times, and phone numbers.
- [x] **Auth & Security**: First-run Super Admin setup locks once `USR-001` exists; passwords stored as `v1$<salt>$<hash>`; 6-hour session tokens verified via `CacheService`; server-side RBAC restricts `Activity PIC` accounts to assigned activities and blocks `saveUser`.
- [x] **Public Visibility**: Draft activities remain hidden from `doGet?action=publicActivities` and `activityDetail`; published programmes appear immediately.
- [x] **Multi-Day & Poster Uploads**: Activities support optional `activity_end_date` multi-day ranges and manual image file uploads (automatically resized client-side and stored in Google Drive in live mode).
- [x] **Custom Form Builder**: Per-activity fields (`Short Text`, `Email`, `Phone`, `Number`, `Long Text`, `Dropdown`, `Radio Button`, `Checkbox`, `Date`, `File Upload`, `Consent`) reorder cleanly and render identically on `activity.html`.
- [x] **Registration Guards & Capacity Sync**: Server `LockService` prevents duplicate email submissions on active registrations, rejects over-capacity sign-ups, transitions `Registration Open` → `Fully Booked` automatically, and frees spots when a record is cancelled or deleted.
- [x] **Share Form Workflow**: Public Hub cards, Individual Registration Form, and Admin Dashboard include **Share Form** with WhatsApp, Telegram, Email, Device Share, Copy Invitation Message, and Copy Link fallbacks.
