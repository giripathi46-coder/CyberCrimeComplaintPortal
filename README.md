# CyberShield Portal — Cyber Crime Complaint Management System

A full-stack, role-based **Cyber Crime Complaint Portal** built with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, JWT, bcrypt, and MySQL 8.0**.

---

## Architecture & Project Structure

```
cyber-crime-complaint-portal/
├── frontend/                  # Responsive HTML5 / CSS3 / Vanilla JS Portal (Vercel-ready)
│   ├── index.html             # Public portal landing page
│   ├── login.html             # Unified Citizen / Officer / Admin login
│   ├── register.html          # Citizen self-registration
│   ├── dashboard.html         # Citizen dashboard
│   ├── submit-complaint.html  # 10-field cybercrime complaint + evidence upload
│   ├── my-complaints.html     # Search, filter, sort, and paginated complaint list
│   ├── complaint-details.html # Case dossier, evidence viewer, chronological timeline
│   ├── profile.html           # Profile management & password change (all roles)
│   ├── admin/                 # Admin Command Center (dashboard, complaints, officers, users, reports)
│   ├── officer/               # Cyber Crime Officer investigation workspace
│   ├── css/                   # Dark Navy & White cybersecurity design system
│   ├── js/                    # Config, Fetch API client, Auth RBAC, UI & Role controllers
│   ├── assets/                # Brand SVG logo
│   └── vercel.json            # Security headers & API proxy rewrite configuration
├── backend/                   # Node.js + Express REST API (Railway-ready)
│   ├── config/db.js           # MySQL2 connection pool & transaction helper
│   ├── controllers/           # Auth, Complaints, Evidence, Admin, Officer business logic
│   ├── middleware/            # JWT auth, role RBAC, Multer file validation, input validators, errors
│   ├── models/                # Parameterized MySQL data access layer
│   ├── routes/                # Express route definitions + rate limiting
│   ├── uploads/               # Secure server-side evidence storage (authenticated download only)
│   ├── utils/                 # ID generator, sanitizer, and database seed script
│   ├── tests/api.test.js      # End-to-end automated API & MySQL integration test suite
│   ├── server.js              # Express application entrypoint
│   ├── railway.json           # Railway deployment configuration
│   └── .env.example           # Environment template
├── database/
│   └── schema.sql             # Normalized MySQL 8.0 schema (6 tables, FKs, indexes)
└── postman/
    └── Cyber_Crime_Portal.postman_collection.json
```

---

## Local Setup & Running Instructions

### 1. Database Setup (MySQL 8.0 / MySQL Workbench)
1. Open **MySQL Workbench** (or MySQL CLI) connected to your local MySQL 8.0 instance on port `3306`.
2. Execute `database/schema.sql` to create the `cyber_crime_portal` database and all 6 tables (`users`, `officers`, `complaints`, `complaint_updates`, `evidence`, `complaint_assignments`).

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` and set your MySQL password (`DB_PASSWORD`) and a strong random `JWT_SECRET` (at least 32 characters).

Seed sample accounts (Admin, Officers, Citizen) and sample complaints:
```bash
npm run seed
```
Start the backend API server:
```bash
npm start
```
The API runs at `http://localhost:5000/api` (`GET /api/health` verifies MySQL connectivity).

### 3. Run Automated API & Database Tests
```bash
cd backend
npm test
```

### 4. Frontend Local Preview
Serve the `frontend/` directory using VS Code **Live Server** (port `5500`) or:
```bash
npx serve frontend -l 3000
```
Open `http://localhost:3000` (or `http://localhost:5500`) in your browser.

---

## Deployment Guide (Railway + Vercel)

### Backend + MySQL on Railway
1. Create a new Railway project and add a **MySQL** database service.
2. Add a **Node.js service** rooted at `/backend`.
3. Set Railway environment variables:
   - `NODE_ENV=production`
   - `MYSQL_URL=${{MySQL.MYSQL_URL}}` (or `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`)
   - `DB_SSL=true` (set `false` if connecting over Railway's private internal network without TLS)
   - `JWT_SECRET=<strong-64-char-random-secret>`
   - `CORS_ORIGIN=https://<your-vercel-app>.vercel.app`
4. Initialize the schema on Railway MySQL by running `npm run db:init` (via Railway CLI/shell, or by executing [schema.sql](database/schema.sql) against the Railway MySQL database).
5. Optionally run `npm run seed` once via Railway CLI/shell with strong `SEED_*_PASSWORD` values.

### Frontend on Vercel
1. Update `frontend/vercel.json` rewrite destination from `https://YOUR-RAILWAY-BACKEND.up.railway.app/api/:path*` to your live Railway backend URL (or set `<meta name="api-base-url" content="https://your-backend.up.railway.app/api">` in the HTML files).
2. Deploy the `frontend/` directory as the Root Directory on **Vercel**.
3. Ensure `CORS_ORIGIN` on Railway matches your deployed Vercel domain.
