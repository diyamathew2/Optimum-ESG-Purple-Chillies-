# Optimum ESG — Setup Guide (MySQL edition)

This folder is the whole app: the ESG dashboard (frontend) and the server that
stores all its data in a real **MySQL** database (backend), wired together and
ready to run.

Every account, profile, and custom energy source gets saved permanently in
MySQL — not in the browser, not in a single file, in an actual database server.

## The pieces

```
optimum-esg-app/
├── server.js              <- starts the server AND serves the app itself
├── db.js                  <- connects to MySQL, creates tables + starter data
├── public/
│   └── index.html          <- the ESG dashboard (this is the actual app UI)
├── .env.example             <- copy to .env and fill in your own values
├── middleware/auth.js        <- checks login tokens
├── utils/                    <- email sending, CO2e math, audit logging
└── routes/                   <- one file per group of API endpoints
```

## Step 1 — Install MySQL

You need an actual MySQL server running somewhere before this app can start.

**Easiest for your own PC — MySQL Installer for Windows:**
1. Go to https://dev.mysql.com/downloads/installer/
2. Download **MySQL Installer for Windows**
3. Run it, choose **"Developer Default"**, click through the setup
4. When it asks you to set a **root password** — pick one and **remember it**,
   you'll need it in Step 3 below
5. Let it finish — it installs MySQL as a Windows service that starts
   automatically, so it's always running in the background from then on

**Mac:** `brew install mysql && brew services start mysql`

**Already have MySQL running somewhere (a work server, a cloud database,
XAMPP, etc)?** Skip straight to Step 3 — you just need its host/port/username/
password/database name.

## Step 2 — Create the database

Open a terminal and log into MySQL:
```bash
mysql -u root -p
```
(enter the root password you set in Step 1)

Then run:
```sql
CREATE DATABASE optimum_esg;
EXIT;
```

That's it — the app creates all its own tables inside `optimum_esg`
automatically the first time it starts.

## Step 3 — Install the app's dependencies

Inside this project folder:
```bash
npm install
```
This finishes in a few seconds — nothing here needs compiling.

## Step 4 — Set up your settings file

```bash
cp .env.example .env
```
(Windows: `copy .env.example .env`)

Open `.env` and fill in:
- `DB_HOST` — usually `localhost` if MySQL is on the same machine
- `DB_PORT` — usually `3306`
- `DB_USER` — usually `root` unless you made a separate MySQL user
- `DB_PASSWORD` — the root password you set in Step 1
- `DB_NAME` — `optimum_esg` (matches what you created in Step 2)
- `JWT_SECRET` — any long random sentence of your own
- `SMTP_*` — optional, only needed for real signup-notification emails

## Step 5 — Run it

```bash
npm start
```

You should see:
```
✅ Optimum ESG backend is running at http://localhost:4000
```

If instead you see `❌ Could not connect to the MySQL database`, it means
either MySQL isn't running, or one of the `DB_*` values in `.env` is wrong —
double check the password and that MySQL is actually started.

## Step 6 — Open it in Chrome

Go to **http://localhost:4000** — that one URL is the whole app (dashboard +
API, same server, no separate frontend file to open).

## Where your data actually lives now

Everything is inside the `optimum_esg` database on your MySQL server — not a
file in this folder. To look at it directly, use a free tool like
**MySQL Workbench** (https://dev.mysql.com/downloads/workbench/) or
**DBeaver** (https://dbeaver.io) — connect with the same host/user/password
from your `.env`, and you'll see tables like `users`, `profiles`,
`energy_sources`, `meters`, `readings`, and `audit_log`.

## Backing up or resetting your data

- **Back up:** `mysqldump -u root -p optimum_esg > backup.sql`
- **Restore:** `mysql -u root -p optimum_esg < backup.sql`
- **Start fresh:** drop and recreate the database:
  ```sql
  DROP DATABASE optimum_esg;
  CREATE DATABASE optimum_esg;
  ```
  then restart the server — empty tables and the starter energy sources /
  emission factors get recreated automatically.

## What's actually stored vs. what's still demo content

Wired up to real, persistent, per-account storage:
- **Accounts** — register/login/logout (`users` table, passwords hashed with bcrypt)
- **Profile tab** — phone, DOB, website, profile picture (`profiles` table)
- **Custom Energy Sources panel** — anything you add there (`energy_sources` table)
- **Organisations panel** — registering a new organisation there (`organizations` table)
  now saves for real and shows up in every organisation dropdown across the app,
  including the sign-up screen
- **User Management panel (admin)** — adding a user there now creates a real,
  permanent account in the `users` table (the same table real sign-ups land in),
  instead of a fake row that only lived in the browser

Ready-to-use endpoints also exist for **meters**, **readings**, and
**emission factors** — the current dashboard UI doesn't call them yet because
those panels are still populated with static demo data. Wiring any of those up
follows the same pattern as energy sources — happy to do that next.

## All the available routes (URLs)

Every route except register/login needs a header: `Authorization: Bearer <token>`.

| Method | URL | What it does |
|---|---|---|
| POST | `/api/auth/register` | Create an account |
| POST | `/api/auth/login` | Log in, get a token |
| GET  | `/api/auth/me` | "Who am I?" check |
| GET  | `/api/auth/users` | List all accounts (admins only) |
| POST | `/api/auth/admin-create-user` | Create a real account for someone else (admins only) |
| GET  | `/api/profile` | Get your saved profile fields |
| PUT  | `/api/profile` | Save/update your profile fields |
| GET  | `/api/organizations` | List all organisations (no login required) |
| POST | `/api/organizations` | Register a new organisation |
| DELETE | `/api/organizations/:id` | Delete an organisation |
| GET  | `/api/energy-sources` | List all energy sources (built-in + everyone's custom) |
| POST | `/api/energy-sources` | Add a custom energy source |
| PUT  | `/api/energy-sources/:id` | Edit one you created |
| DELETE | `/api/energy-sources/:id` | Delete one you created |
| GET  | `/api/meters` | List your meters |
| POST | `/api/meters` | Create a meter |
| PUT / DELETE | `/api/meters/:id` | Edit / delete a meter |
| GET  | `/api/readings?meter_id=5` | List readings for a meter |
| POST | `/api/readings` | Add a reading (auto-calculates CO2e) |
| DELETE | `/api/readings/:id` | Delete a reading |
| GET  | `/api/readings/summary/totals` | Total CO2e grouped by category |
| GET  | `/api/emission-factors` | List emission factors |
| POST / PUT / DELETE | `/api/emission-factors` | Add / edit / delete one |
| GET  | `/api/audit-log` | View the audit trail (admins only) |

## Hosting this for real (a public website)

Running this on your own PC only works while your PC is on and connected.
For a real public website with its own domain, you'll need:
1. A hosting provider that keeps the Node server running 24/7 (e.g. Render, Railway)
2. A hosted MySQL database (many hosts offer one, or use something like PlanetScale)
3. A domain name pointed at your host

Happy to walk through that step by step whenever you're ready — just say the word.
