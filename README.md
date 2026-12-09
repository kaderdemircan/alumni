# Alumni Tracking System

A comprehensive Alumni Tracking System designed to manage, connect, and engage with university/school alumni. The platform provides a centralized hub for tracking alumni data, fostering networking opportunities, and maintaining strong relationships between the institution and its graduates.

**Live demo:** [Alumni Tracking System](https://alumni-c2zy.onrender.com/) · [Health check](https://alumni-c2zy.onrender.com/api/health)

> 📖 **Documentation Links:** [Domain-Driven Design (DDD)](ddd.md) · [🎨 Brand Identity (brand.md)](brand.md) · [📐 Ease Health Design System (DESIGN.md)](DESIGN.md) · [🔌 Swagger UI Docs](#-rest-api-endpoints)

## 🚀 Technologies Used

- **Backend:** Node.js (built-in `http` module — no external frameworks)
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Architecture:** MVC (Model-View-Controller)
- **API Docs:** Swagger / OpenAPI 3.0

## ✨ Features

- **Full CRUD** for alumni records via both a Web UI and a REST JSON API
- **Role-based access** for students, alumni, staff, and administrators
- **Member profiles, mentorship, and events**, with sample events when no upcoming events are scheduled
- **Request Logger:** Every request printed to the terminal with color-coded status codes and response times
- **Error Logging:** All 4xx/5xx responses automatically appended to `logs/error.log`
- **Themed Error Pages:** Custom 404 and 5xx pages with context-aware reasons, matching the project's design
- **Swagger UI** interactive API documentation at `/api/swagger`
- **Responsive Design** with consistent Alumni Network branding

---

## 🗂️ Project Structure

```
alumni/
├── controllers/
│   ├── apiUserController.js    # [CONTROLLER] REST API — JSON responses
│   └── userController.js       # [CONTROLLER] Web UI — HTML template rendering
├── middleware/
│   ├── logger.js               # [MIDDLEWARE] Terminal request logger (color-coded)
│   ├── errorLogger.js          # [MIDDLEWARE] File logger → logs/error.log
│   ├── notFoundHandler.js      # [MIDDLEWARE] 404 Guardian — themed 404 page
│   └── errorHandler.js         # [MIDDLEWARE] 5xx Guardian — themed server error page
├── models/
│   └── userModel.js            # [MODEL] PostgreSQL persistence, local fallback, and validation
├── services/
│   ├── mailService.js          # Mailtrap transport and email templates
│   └── geoWeatherService.js    # City geocoding and current weather
├── routes/
│   ├── apiUserRoutes.js        # [ROUTER] /api/users endpoints
│   └── userRoutes.js           # [ROUTER] /users endpoints (Web UI)
├── views/
│   ├── users.html              # Alumni directory + registration form
│   ├── user-detail.html        # Single alumnus profile
│   ├── user-edit.html          # Edit form
│   ├── 404.html                # Themed 404 error page
│   └── 5xx.html                # Themed 5xx error page
├── logs/
│   ├── .gitkeep                # Keeps the logs/ folder in git
│   └── error.log               # Auto-generated — all error requests (gitignored)
├── index.html                  # Home page
├── about.html                  # About page
├── swagger.html                # Swagger UI
├── swagger.json                # OpenAPI 3.0 spec
├── server.js                   # Entry point — HTTP server + middleware wiring
├── brand.md                    # Brand identity & design system guide
├── DESIGN.md                   # Ease Health architectural design specification
├── ddd.md                      # Domain-Driven Design rules & validation
├── README.md                   # This file
└── .gitignore
```

---

## 🏛️ MVC Architecture

| Layer | Responsibility |
|-------|----------------|
| Routing and middleware | `server.js`, `routes/`, and `middleware/` dispatch HTTP requests, enforce access, and handle errors. |
| Controllers | `controllers/` coordinate account workflows and build HTML or JSON responses. |
| Models | `models/` validate and persist application data through `config/db.js`, with local JSON fallback where implemented. |
| Views | `views/` and `public/` render the web interface. |
| Outbound services | `services/` builds email messages and calls external providers for mail, geocoding, and weather. |

```mermaid
flowchart TD
    Client["Client / Browser / Postman"]

    subgraph Middleware ["🔧 Middleware Layer"]
        Logger["Logger (terminal)"]
        ErrorLogger["ErrorLogger (logs/error.log)"]
        NotFound["404 Guardian"]
        ErrorGuard["5xx Guardian"]
    end

    subgraph ControllerLayer ["🎮 Controller Layer"]
        Router["server.js — Route Dispatcher"]
        UserCtrl["UserController (Web UI)"]
        ApiCtrl["ApiUserController (REST API)"]
    end

    subgraph ModelLayer ["📦 Model Layer"]
        UserModel["UserModel — PostgreSQL / Local Fallback"]
        Validation["Validation (name, surname, age, birthday)"]
    end

    subgraph ViewLayer ["👁️ View Layer"]
        HTMLViews["HTML Templates (users, detail, edit)"]
        ErrorPages["Error Pages (404.html, 5xx.html)"]
        JSONView["JSON Responses"]
    end

    Client -->|HTTP Request| Logger
    Logger --> Router
    Router --> UserCtrl
    Router --> ApiCtrl
    Router -->|No match| NotFound
    UserCtrl --> UserModel
    ApiCtrl --> UserModel
    UserModel --> Validation
    UserCtrl --> HTMLViews
    ApiCtrl --> JSONView
    NotFound --> ErrorPages
    ErrorGuard --> ErrorPages
    HTMLViews -->|HTTP Response| Client
    JSONView -->|HTTP Response| Client
    ErrorPages -->|HTTP Response| Client
    ErrorLogger -.->|writes| LogFile["logs/error.log"]
```

---

## 🔌 REST API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/register` | Register as a student or staff member, or submit an alumni application |
| GET | `/api/users` | List all alumni |
| GET | `/api/users/:id` | Get a single alumnus by ID |
| POST | `/api/users` | Create a new alumnus |
| PUT | `/api/users/:id` | Full update (all fields required) |
| PATCH | `/api/users/:id` | Partial update |
| DELETE | `/api/users/:id` | Delete an alumnus |
| GET | `/api/swagger` | Interactive Swagger UI |
| GET | `/api/swagger.json` | OpenAPI 3.0 spec |
| GET | `/api/health` | Health check |

## 🌐 Web UI Routes

| Method | URL | Description |
|--------|-----|-------------|
| GET | `/register` | Account registration |
| GET | `/login` | Sign in |
| GET | `/profile` | Member profile or application status |
| GET | `/users` | Member directory |
| POST | `/users` | Create a member record (admin) |
| GET | `/events` | Upcoming events |
| GET | `/mentorship` | Networking and mentorship |
| GET | `/admin/alumni-review` | Review pending alumni applications (admin) |
| GET | `/users/:id` | View alumnus profile |
| GET | `/users/:id/edit` | Edit form (pre-filled) |
| POST | `/users/:id/edit` | Submit edit form |
| POST | `/users/:id/delete` | Delete via form submit |

---

## 🔧 Middleware

### 1. Logger (`middleware/logger.js`)
Logs **every** HTTP request to the terminal:
```
[2026-11-11 23:40:00] GET     /users 200 12ms - Mozilla/5.0...
```
Color codes: 🟢 2xx · 🟡 3xx · 🔴 4xx · 🟣 5xx

### 2. Error Logger (`middleware/errorLogger.js`)
Automatically appends all 4xx/5xx responses to **`logs/error.log`**:
```
[2026-11-11T20:40:00.000Z] 404 | GET /users/999
Error: HTTP 404
UA: Mozilla/5.0...
IP: ::1
---
```
Also exposes `logError(req, error, statusCode)` for manual logging.

### 3. 404 Guardian (`middleware/notFoundHandler.js`)
Handles all unmatched routes with:
- **Context-aware reasons** (different messages for `/api/*`, `/users/*`, etc.)
- **Themed HTML page** (`views/404.html`) for browser requests
- **JSON response** for API requests (`Accept: application/json` or `/api/*`)

### 4. 5xx Guardian (`middleware/errorHandler.js`)
Handles all server errors with:
- **Sanitized messages** (no stack traces exposed to clients)
- **Themed HTML page** (`views/5xx.html`) for browser requests
- **JSON response** for API consumers

---

## 📋 Validation Rules (see `ddd.md` for full detail)

| Field | Required | Type | Constraints |
|-------|----------|------|-------------|
| `name` | ✅ | String | Max 50 chars |
| `surname` | ✅ | String | Max 50 chars |
| `age` | ✅ | Number | 0–120, integer |
| `birthday` | ✅ | String | YYYY-MM-DD format |

---

## 🎨 Brand Identity Guidelines

The platform's visual identity, mission, voice, and strict 4-color palette are documented in:

👉 **Anchor Link:** [**`brand.md` — Brand Identity Guidelines**](brand.md)

- **Brand Title:** Alumni Tracking System
- **Strict Color Palette:** Black (`#111111`), White (`#ffffff`), Yellow (`#f1c40f`), and Blue (`#3498db`)
- **Component Standards:** Header, Navigation Menu, Logo, Product Page, Alumni Directory List, and Alumni Profile Card.

---

## 📐 Ease Health Design System

The platform's UI architecture and design tokens follow the **Ease Health Design System** (Refero Styles UUID: `e9f5e976-53f7-42f5-a882-4e63b3c2f734`):

👉 **Anchor Link:** [**`DESIGN.md` — Ease Health Design System Specification**](DESIGN.md)

- **Typography Pairing:** Faire Octave / Cormorant Garamond (Weight 300 Light display serif) paired with Suisse Intl / Inter (Humanist sans with 11px tracked uppercase eyebrows).
- **Flat Surface Elevation:** Zero drop-shadows (`box-shadow: none`); depth created via layered fills: Cream Paper (`#fffefc`) → Keylime Wash (`#fef9e7`) → Sage Mist (`#fef08a`) → Slate Hush (`#b6ced5`).
- **Exact Radii:** 14px on cards/buttons, 999px on pill tags, 7px on navigation items.

---

## ▶️ Getting Started

```bash
npm ci
npm start
```

Copy `.example.env` to `.env` to configure PostgreSQL, mail, and the public application URL. Open `http://localhost:8080` for the app and `http://localhost:8080/api/swagger` for the API documentation.

For a local Docker setup, copy `.example.env` to `.env` and run `docker compose up --build -d` to start the app and PostgreSQL.

## Registration and alumni review

| Role | Registration requirements | Access |
|------|---------------------------|--------|
| Student | `@ogr.iu.edu.tr` email and student number | Immediate |
| Staff | `@istanbul.edu.tr` email | Immediate |
| Alumni | Student number and graduation year | After administrator approval |

Student and staff registration checks the email domain. Mailbox ownership verification is currently unavailable. Public registration offers the three roles listed above. Administrators can review alumni applications at `/admin/alumni-review` and compare the submitted student number with academic records. Pending and rejected applicants can sign in to see their status at `/profile`. Rejecting an application preserves the account.

## Render deployment

The live demo runs on a free Render Docker Web Service and PostgreSQL instance configured in the Render dashboard. The web service builds the repository's `Dockerfile`, reads its PostgreSQL connection from `DATABASE_URL`, and uses `/api/health` to check readiness. The app applies database migrations at startup. Render's **On Commit** setting deploys pushes to GitHub's `main` branch.

The repository's [`render.yaml`](render.yaml) defines a separate paid Blueprint with persistent storage. The free demo can sleep during inactivity, and its local application files are ephemeral. The current free database expires on **January 8, 2027**. Account records and administrator roles are stored in PostgreSQL. [Render free plan limits](https://render.com/docs/free)

## Outbound Services

### Mailtrap

1. Create or sign in to a [Mailtrap account](https://mailtrap.io/). In **Email Testing → Sandboxes → My Sandbox → Integration**, select SMTP and copy the host, port, username, and password. [Mailtrap Sandbox SMTP guide](https://docs.mailtrap.io/email-sandbox/setup/sandbox-smtp-integration)
2. Set `MAILTRAP_MODE=sandbox_smtp` and fill in `MAILTRAP_HOST`, `MAILTRAP_PORT`, `MAILTRAP_USER`, and `MAILTRAP_PASS` in `.env`, then restart the app. The environment takes precedence for `MAILTRAP_MODE` and `MAIL_FROM_EMAIL`. HTTP API tokens come exclusively from `MAILTRAP_API_TOKEN`. Set `APP_BASE_URL` to the URL recipients can use to open sign-in and reset links.
3. Sign in as an administrator and send a message from **Mail Test** at `/admin/mail-test`. To grant the role to an existing active account, run `npm run auth:grant-admin -- <registered-email>` and sign in again.
4. Confirm the message appears in the Mailtrap sandbox inbox. Without credentials, the app records a simulated send in the admin log. Sandbox messages appear in the sandbox inbox. For delivery to actual recipients, use `live_api` with an authorized `MAILTRAP_API_TOKEN` and `MAIL_FROM_EMAIL` on a verified sending domain. To use the Sandbox HTTP API instead of SMTP, set `MAILTRAP_MODE=sandbox_api`, `MAILTRAP_API_TOKEN`, and `MAILTRAP_INBOX_ID`.
5. Register a test account at `/register` and request a password reset at `/forgot-password`. Check the welcome email and the reset link in the sandbox. Open the reset link within 30 minutes, set a new password, and sign in with it. The equivalent JSON endpoints are `POST /api/auth/register` (also `POST /api/register`), `POST /api/auth/forgot-password`, and `POST /api/auth/reset-password`.

#### Live Sending API

1. Set `MAILTRAP_MODE=live_api` and paste a new sending token into `MAILTRAP_API_TOKEN` in the local `.env`, without angle brackets. Move any previously saved API token from the admin configuration to the environment. Rotate any token that has been shared.
2. Set `MAIL_FROM_EMAIL` to the sender shown in your Mailtrap demo integration for a demo test. For registration and password reset emails to application users, set it to an address on your verified sending domain. `MAIL_FROM_NAME` controls the displayed sender name.
3. Restart with `npm start`. Enter an allowed recipient in `/admin/mail-test` to send a test. The registration and password reset workflows obtain recipients from the account email. Check the result in [Mailtrap Email Logs](https://mailtrap.io/sending/email_logs).

### Location and weather

OpenStreetMap Nominatim resolves a city to coordinates and Open-Meteo returns the current conditions for those coordinates. Try a city in `/admin/services` or call `GET /api/services/location-weather?city=Istanbul`. `GET /api/services/status` lists both outbound integrations. Set `GEO_USER_AGENT` to identify your deployment when using the public Nominatim service. [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/)

---

## 📅 Changelog

### Week 7 — November 11, 2026
- **`ddd.md`** — Added Domain-Driven Design rules & validation documentation (Alumni, Job Posting, Event entities)
- **`middleware/logger.js`** — Request logger middleware: color-coded terminal output for every request
- **`middleware/errorLogger.js`** — Error file logger: auto-writes 4xx/5xx requests to `logs/error.log`
- **`middleware/notFoundHandler.js`** — 404 Guardian: context-aware themed 404 page or JSON
- **`middleware/errorHandler.js`** — 5xx Guardian: themed server error page or JSON (sanitized)
- **`views/404.html`** — Themed 404 error page with animations and helpful links
- **`views/5xx.html`** — Themed 5xx error page with animations and retry option
- **`logs/.gitkeep`** — Error log directory (tracked in git, log files excluded)
- **`server.js`** — Integrated all middleware; generic 404 now uses notFoundHandler
- **`.gitignore`** — Added to exclude log files and OS artifacts

### Week 6
- Defined full CRUD operations on user route, controller, and view
- Added `views/user-detail.html` and `views/user-edit.html` templates
- Implemented edit form (GET/POST `/users/:id/edit`) and delete via form POST
- Added Actions column (view/edit/delete) to alumni table


---

## 📅 Week 7 — November 11, 2026

### New: Middleware Layer

| File | Description |
|------|-------------|
| `middleware/logger.js` | Terminal request logger — color-coded output for every request (green 2xx, yellow 3xx, red 4xx, magenta 5xx) |
| `middleware/errorLogger.js` | File logger — auto-writes all 4xx/5xx responses to `logs/error.log` |
| `middleware/notFoundHandler.js` | 404 Guardian — context-aware themed 404 page or JSON |
| `middleware/errorHandler.js` | 5xx Guardian — themed server error page or JSON (sanitized messages) |

### New: Themed Error Pages

| File | Description |
|------|-------------|
| `views/404.html` | Animated 404 page with context-aware reason, project design theme, and helpful navigation |
| `views/5xx.html` | Animated 5xx page with error code, reason placeholder, and retry button |

### New: Error Logging

- `logs/` directory created (tracked via `.gitkeep`, log files gitignored)
- All 4xx/5xx requests are automatically appended to `logs/error.log`

### Updated: `server.js`

- Integrated all 4 middleware layers on every request
- Generic 404 fallback now uses themed `notFoundHandler` instead of plain text
- All file-read errors bubble to `errorHandler` (500)

### New: `ddd.md` additions

- Updated with Job Posting and Event entity validation rules
- Added validation summary table, aggregates, and bounded context definitions
