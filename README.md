# IIC Events Firebase Migration

## Overview

This is the **production-ready, fully migrated** version of the IIC Events Management Platform. The legacy PHP/MySQL stack has been replaced with a modern Firebase-first architecture while preserving **100% visual and functional fidelity** with the original application.

| Layer | Before (Legacy) | After (Migrated) |
|---|---|---|
| **Frontend** | Vanilla HTML/CSS/JS | Next.js 15 (TypeScript) |
| **Backend** | PHP 8.4 (procedural) | Firebase Cloud Functions v2 |
| **Database** | MySQL 8 (InnoDB) | Cloud Firestore |
| **Auth** | PHP sessions + Google OAuth | Firebase Auth (Google + Email/Password) |
| **Storage** | Local PHP server filesystem | Firebase Cloud Storage |
| **Email** | PHPMailer/SMTP | Nodemailer via Gmail SMTP |
| **Hosting** | XAMPP (Apache) | Firebase App Hosting |
| **Certificates** | Not yet implemented | @napi-rs/canvas + pdf-lib (PDF) |

---

## Project Structure

```
iic-events-firebase/
├── apps/
│   ├── public/              # Student-facing portal (Next.js 15)
│   │   └── src/
│   │       ├── app/         # Next.js App Router pages
│   │       │   ├── page.tsx                  # Home (carousel + event grid)
│   │       │   ├── events/[id]/page.tsx       # Event detail + registration
│   │       │   ├── login/page.tsx             # Google + Email auth
│   │       │   ├── register/page.tsx          # Student registration
│   │       │   ├── my-registrations/page.tsx  # Student dashboard
│   │       │   └── verify/page.tsx            # Certificate verification
│   │       ├── components/  # Navbar, Footer
│   │       ├── contexts/    # AuthContext
│   │       ├── lib/         # firebase.ts, firestore.ts, utils.ts
│   │       ├── styles/      # Migrated CSS verbatim from legacy
│   │       └── types/       # TypeScript interfaces
│   └── admin/               # Admin portal (Next.js 15)
│       └── src/
│           ├── app/
│           │   ├── page.tsx              # Dashboard
│           │   ├── events/page.tsx       # Event list + create modal
│           │   ├── events/[id]/page.tsx  # 5-tab event management
│           │   ├── participants/page.tsx  # Attendance management
│           │   ├── certificates/page.tsx # Certificate generation
│           │   ├── admins/page.tsx       # Admin management (super_admin)
│           │   └── login/page.tsx        # Admin login
│           ├── components/  # AdminSidebar, AdminTopbar
│           ├── contexts/    # AdminAuthContext
│           ├── lib/         # firebase.ts, firestore.ts, utils.ts
│           └── types/       # TypeScript interfaces
├── functions/               # Firebase Cloud Functions v2 (Node.js/TypeScript)
│   └── src/
│       ├── auth/            # onUserCreate, setAdminRole, removeAdminRole
│       ├── events/          # createEvent, updateEvent, deleteEvent, saveFormFields
│       ├── registration/    # registerForEvent, registerTeam
│       ├── attendance/      # uploadAttendance, toggleAttendance, exportAttendance
│       ├── certificates/    # generateCertificates, verifyCertificate, queueCertEmails
│       └── email/           # sendRegistrationEmail, processCertEmailQueue
├── firestore/
│   ├── firestore.rules      # Security rules
│   └── firestore.indexes.json
├── storage/
│   └── storage.rules
├── scripts/
│   └── migrate-mysql-to-firestore.ts
├── firebase.json
├── .firebaserc
└── .env.example
```

---

## Prerequisites

1. **Node.js 20+** (Firebase Functions requires Node 20)
2. **Firebase CLI**: `npm install -g firebase-tools`
3. **Firebase Project** created at https://console.firebase.google.com

> **Note**: Currently running on Node 24 locally. Functions are configured for Node 20 runtime on Firebase servers. Local development with Node 24 is fine.

---

## Setup (Step-by-Step)

### 1. Create Firebase Project

1. Go to https://console.firebase.google.com → Create project
2. Enable **Authentication** → Sign-in providers: Google, Email/Password
3. Enable **Firestore Database** (Production mode)
4. Enable **Cloud Storage**
5. Enable **Cloud Functions** (requires Blaze billing plan)
6. Register two Web Apps: `public-portal` and `admin-panel`
7. Copy each app's config values

### 2. Configure Environment Variables

```bash
# Copy .env.example to .env.local in each app
cp apps/public/.env.example apps/public/.env.local
cp apps/admin/.env.example apps/admin/.env.local
```

Fill in your Firebase config values in both `.env.local` files.

For Cloud Functions, set secrets:
```bash
firebase functions:secrets:set GMAIL_USER
firebase functions:secrets:set GMAIL_PASS
firebase functions:secrets:set FUNCTIONS_PUBLIC_URL
```

### 3. Set Firebase Project ID

```bash
# Update .firebaserc with your project ID
firebase use --add
```

### 4. Install Dependencies

```bash
# Root
npm install

# Functions
cd functions && npm install

# Public portal
cd apps/public && npm install

# Admin portal
cd apps/admin && npm install
```

### 5. Deploy Firestore Rules & Indexes

```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### 6. Deploy Cloud Functions

```bash
cd functions
npm run build
cd ..
firebase deploy --only functions
```

### 7. Migrate Existing Data (Optional)

If migrating from the legacy MySQL database:

```bash
# Place your service-account.json in scripts/
# Set MYSQL_* env vars
cd scripts
npx ts-node migrate-mysql-to-firestore.ts
```

### 8. Deploy Frontend Apps

```bash
# Build and deploy public portal
cd apps/public
npm run build
firebase deploy --only hosting:public

# Build and deploy admin portal
cd apps/admin
npm run build
firebase deploy --only hosting:admin
```

---

## Local Development

### Run with Firebase Emulators (Recommended)

```bash
# Terminal 1: Start emulators
firebase emulators:start --import=./emulator-data --export-on-exit=./emulator-data

# Terminal 2: Public portal
cd apps/public && npm run dev

# Terminal 3: Admin portal
cd apps/admin && npm run dev

# Terminal 4: Build & watch functions
cd functions && npm run build:watch
```

The emulator UI is available at http://localhost:4000.

### Run Without Emulators

Set `NEXT_PUBLIC_USE_EMULATOR=false` in your `.env.local` files and use live Firebase project.

---

## Key Architecture Decisions

### 1. Domain Restriction (Option A — Enforced at onUserCreate)
All Google sign-ins are checked in the `onUserCreate` Cloud Function. Accounts with non-`@vitstudent.ac.in` email addresses are **immediately disabled**. This is enforced server-side and cannot be bypassed client-side.

### 2. Certificate Generation (PDF — @napi-rs/canvas + pdf-lib)
- `@napi-rs/canvas` renders text/QR code onto the certificate template image (no C++ Visual Studio required — pure WASM)
- `pdf-lib` wraps the rendered image in a PDF document
- PDF is uploaded to Cloud Storage with a signed download URL
- QR code encodes a unique verification token
- Verification is a public HTTP endpoint (`/verifyCertificate?token=...`)

### 3. Team Registration (Admin-configurable size)
Team size min/max is stored per-event in Firestore. The `registerTeam` Cloud Function validates team size server-side before writing any registration documents. Uses Firestore batched writes for atomicity.

### 4. Internal/External Event Distinction — REMOVED
As per requirement: the application is exclusively for VIT students (authenticated via domain restriction). The internal/external distinction has been removed from the event creation form.

### 5. Security
- All Firestore write operations are blocked client-side (`allow write: if false`)
- Only Firebase Admin SDK (Cloud Functions) can write to Firestore
- All business logic runs server-side in Cloud Functions
- RBAC via Firebase Custom Claims (`role: student | admin | super_admin`)

---

## Available Scripts

| Directory | Command | Purpose |
|---|---|---|
| `apps/public` | `npm run dev` | Start public portal dev server (port 3000) |
| `apps/admin` | `npm run dev` | Start admin portal dev server (port 3001) |
| `functions` | `npm run build` | Compile TypeScript functions |
| `functions` | `npm run build:watch` | Watch mode for functions |
| root | `firebase emulators:start` | Start all emulators |
| root | `firebase deploy` | Deploy everything |

---

## Migration Checklist

- [x] All legacy CSS migrated verbatim (variables, base, components, layout, pages, admin)
- [x] All images migrated verbatim
- [x] Home page: hero carousel, event grid, filter dropdown, pagination
- [x] Event detail page: 3-part poster hero, coordinators, registration form, team support
- [x] Login page: Google SSO + Email/Password + VIT domain restriction messaging
- [x] Register page: Email/Password sign-up with email verification
- [x] My Registrations page: student dashboard
- [x] Certificate Verification page: public token-based verification
- [x] Admin Dashboard: stat cards, upcoming events, recent registrations
- [x] Admin Events list: full table with create event modal
- [x] Admin Event Detail: 5-tab interface (Details, Form Builder, Registrations, Attendance, Certificates)
- [x] Form Builder: all field types (text, textarea, number, email, tel, dropdown, checkbox)
- [x] Attendance: bulk CSV/XLSX upload, manual toggle, export
- [x] Certificates: template upload, drag-to-position builder, PDF generation, email queue
- [x] Admins management: SUPER_ADMIN-only role assignment
- [x] Cloud Functions: all 16+ functions migrated from PHP
- [x] Firestore security rules: all client writes blocked
- [x] Internal/External distinction removed

---

## Security Notes

- Never commit `.env.local` files or `service-account.json`
- Rotate `GMAIL_PASS` periodically (use App Password for Google)
- Firestore rules enforce read-only client access to all collections
- `verifyCertificate` is the only unauthenticated HTTP endpoint
- Certificate download URLs expire after 7 days (re-generate if needed)
