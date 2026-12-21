# Patient Management System

A full-stack MERN application for managing hospital patients, doctors, and appointments.

## Features
- **Authentication**: Role-based login (Patient, Doctor, Admin).
- **Dashboards**: Dedicated dashboards for each role.
- **Appointments**: (Data models ready, UI placeholders).
- **Tech Stack**: MongoDB, Express, React, Node.js, Tailwind CSS, Vite.

## Prerequisites
- Node.js installed
- MongoDB installed and running locally

## Setup Instructions

### 1. Backend Setup
1. Navigate to `backend` folder:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure Environment Variables:
   - Copy `env.example` to `.env`.
   - Update `MONGO_URI` if needed.
4. Start the server:
   ```bash
   npm run dev
   ```
   Server runs on http://localhost:5000.

### 2. Frontend Setup
1. Navigate to `frontend` folder:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
   App runs on http://localhost:5173.

## Usage
1. Open http://localhost:5173.
2. Register a new user (Patient or Doctor). Admins cannot register publicly.
3. System will redirect to the appropriate Dashboard.
4. Logout using the Navbar button.

## Tests

The API has automated tests (about 700 checks: sign-in and sessions, queue, family members, maps,
health readings, earnings and more). They start the real server on a throwaway database, so a
MongoDB must be running (set `MONGO_TEST_URI` if it is not on `localhost:27017`).

```bash
cd backend
npm test              # everything
node tests/run.js map # only files with "map" in the name
cd ../frontend
npm run i18n          # every screen text must have a Hindi translation
```

GitHub runs both on every push (`.github/workflows/tests.yml`).

## Front-desk staff, doctor leave and visit reminders
- **Reception staff:** an admin adds them in *Reception Staff* (no public sign-up). They sign in at the normal
  login page and land on the front desk: token queue, walk-in tokens and their own password. Starting or
  finishing a consultation, medical records, payments and admin pages stay closed to them (the server
  checks this, not only the screens).
- **Doctor leave:** doctors add *Days Off* on their profile (admins can do it for any doctor). Patients cannot
  book those days, booked patients are told, and nothing is cancelled automatically.
- **Visit reminders:** a message the evening before (from 6 pm) and about two hours before a booked visit,
  sent once per visit time by the same watcher that sends the other reminders.

## Admin Accounts
**First admin** (needs database access; run inside `backend`, the password is asked without being shown):
```bash
npm run create-admin -- --email you@example.com --name "Your Name"
```
To use another database, set `MONGO_URI` for that command. Other options:
`--list`, `--authorize` (grant access to an old admin account) and `--reset-password`.

**More admins:** sign in as an admin, open *Settings → Admin Access* and send an invitation.
The new admin opens the emailed link (valid for 48 hours, single use) and sets their own password.

**Email:** set `BREVO_API_KEY`, `MAIL_FROM` and `FRONTEND_URL` (see `backend/env.example`).
With `NODE_ENV=development` and no email settings, links are printed in the backend terminal.

**Secrets:** keep `.env` files out of git and use a long random `JWT_SECRET`.

## Folder Structure
- **backend/**: API server, models, controllers, routes.
- **frontend/**: React application, pages, components, context.

## Models
- User
- Appointment
- Prescription
- MedicalRecord
- Department
- Payment
