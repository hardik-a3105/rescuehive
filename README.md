# RescueHive — AI-Powered Multi-Robot Disaster Intelligence System

## 1. Project Overview

RescueHive is a local-first disaster response and multi-robot monitoring platform built for search and rescue operations. It helps incident commanders and field operators monitor deployed robots, track mission coverage, inspect AI-assisted victim and hazard detections, manage alerts, and generate printable mission reports.

> **Simulation Boundary Notice:**  
> Robotics physics simulation runs externally (e.g., Webots today, or Gazebo / ROS 2 in the future) and communicates with RescueHive through a simulator-agnostic REST telemetry contract (`POST /api/v1/robots/{id}/telemetry`).

---

## 2. Tools, Database & Why We Used Them

### Frontend Tools
| Tool / Library | What It Is Used For | Why We Chose It |
| :--- | :--- | :--- |
| **React 18** (`react`, `react-dom`) | Interactive SPA (`Dashboard`, `Robots`, `Detections`, `Missions`, `Reports`, `Settings`). | Component-based state updates let live robot telemetry, alerts, and map pins refresh smoothly without full page reloads. |
| **Vite 5** (`vite`, `@vitejs/plugin-react`) | Local development server (`5173`) and production bundler (`npm run build`). | Sub-second hot module replacement during development and fast, lightweight static production builds. |
| **Tailwind CSS 3** | UI styling, responsive layout, dark navy/cyan + light themes, and `@media print` PDF formatting. | Rapid consistent styling across cards/tables and built-in print styles so reports export cleanly to PDF without extra libraries. |
| **React Router DOM 6** | Client-side navigation and role/auth route guards (`ProtectedRoute`). | Clean multi-page routing while keeping the sidebar and top bar mounted. |
| **Lucide React** | Icons for robots, hazards, victims, alerts, and settings categories. | Lightweight tree-shakable SVG icons with uniform visual style. |
| **Web Audio API** (Browser built-in) | Plays audible alert chimes for incoming hazards and critical alerts. | Zero external dependencies and works offline in disaster environments. |

### Backend & Security Tools
| Tool / Library | What It Is Used For | Why We Chose It |
| :--- | :--- | :--- |
| **Python 3.11 + FastAPI** | Async REST API server (`http://localhost:8000`) for auth, missions, robots, detections, alerts, AI analysis, and settings. | High async performance, automatic interactive Swagger docs (`/docs`), and native compatibility with Python AI tooling. |
| **Uvicorn** (`uvicorn[standard]`) | ASGI web server running FastAPI. | Production-ready async server supporting fast concurrent API requests. |
| **Pydantic v2 & Pydantic-Settings** | Request/response validation, threshold checks, and `.env` loading. | Prevents invalid telemetry, malformed settings, or bad inputs from corrupting system state. |
| **python-jose & bcrypt** | JWT (`HS256`) login tokens, password hashing, password change verification, and RBAC. | Enforces strict permissions separating `FIELD_OPERATOR`, `INCIDENT_COMMANDER`, and `ADMIN`. |
| **python-multipart** | Handles uploaded disaster scene image files (`multipart/form-data`). | Required by FastAPI for safe image upload parsing. |

### Database & Data Layer
| Tool / Technology | What It Is Used For | Why We Chose It |
| :--- | :--- | :--- |
| **PostgreSQL 16** (`postgres:16-alpine`) | Primary relational database storing users, missions, robots, detections, alerts, mission events, and system settings. | **ACID-compliant reliability**—critical life-safety data (victim locations, hazard logs, mission status) is durable, relational, and structured rather than fragile flat files. |
| **SQLAlchemy 2.0 + psycopg2-binary** | ORM data models (`domain.py`) and PostgreSQL connection pooling. | Clean, type-safe Python queries with transactional integrity across related tables (e.g., syncing robot coverage to missions). |
| **Alembic** | Versioned database schema migrations (`001`, `002`, `003`). | Safely evolves table columns (`target_area`, `robot_type`, `system_settings`) without dropping existing data. |
| **Adminer** (port `8080`) | Web-based database inspection UI. | Lightweight (~10MB) browser interface to inspect and verify PostgreSQL tables without installing heavy desktop DB clients. |

#### PostgreSQL Database Tables (`rescuehive_db`)
- **`users`**: Accounts, `bcrypt` password hashes, and roles (`ADMIN`, `INCIDENT_COMMANDER`, `FIELD_OPERATOR`).
- **`missions`**: Mission metadata, lifecycle state, elapsed duration (`duration`, `last_resumed_at`), `explored_area`, and `target_area`.
- **`robots`**: Registered UGVs/UAVs, status (`ACTIVE`, `IDLE`, `RETURNING`, `OFFLINE`, `ERROR`), connection status, battery %, coordinates `(x, y, z)`, signal, speed, temperature, and `last_seen`.
- **`detections`**: Victim & hazard detections (`PERSON`, `FIRE`, `GAS_CYLINDER`, `DEBRIS`, `EMERGENCY_EXIT`, `HELMET`, `BACKPACK`), confidence, review state (`PENDING`, `CONFIRMED`, `DISMISSED`), image path, and AI notes.
- **`alerts`**: Operational and low/critical battery alerts with severity and acknowledgment status.
- **`mission_events`**: Audit log of mission start, pause, resume, and stop events.
- **`system_settings`**: Persisted runtime settings for simulator adapter, robot heartbeat/battery thresholds, and Ollama vision model config.

### AI Vision, Simulation & Testing Tools
| Tool / Technology | What It Is Used For | Why We Chose It |
| :--- | :--- | :--- |
| **Ollama** (Local AI Daemon, port `11434`) | Local inference runtime serving vision models on host hardware/GPU. | **Zero internet/cloud dependency**—essential in disaster blackouts and keeps sensitive disaster imagery on-premise. |
| **Gemma 3 4B** (`gemma3:4b`) | Multimodal vision model analyzing uploaded disaster photos into structured JSON findings. | Runs efficiently on local consumer GPUs/CPUs while extracting victims, fire, gas hazards, debris, and exits. |
| **Pillow (PIL) & httpx** | Image verification (JPEG/PNG/WebP integrity) and async HTTP calls to Ollama. | Rejects corrupted/oversized uploads safely and prevents inference from blocking FastAPI. |
| **Docker & Docker Compose** | Containerizes `db` (PostgreSQL), `backend` (FastAPI), `frontend` (Vite), and `adminer`. | Ensures reproducible one-command startup across machines without manual PostgreSQL installation. |
| **Pytest & pytest-asyncio** | Automated backend test suite (`44` tests). | Verifies auth, RBAC, password updates, mission duration math, telemetry threshold alerts, and AI error handling. |
| **External Simulator Bridge** (`REST_BRIDGE`, `ROS2_GAZEBO`, `WEBOTS`) | Simulator-agnostic configuration allowing external simulators to push telemetry via REST API. | Decouples frontend from Webots so migrating to **Gazebo + ROS 2** or physical robots requires zero UI changes. |

---

## 3. System Architecture & Workflow

```
┌───────────────────────────────────────────────────────────────────────────┐
│                      React 18 + Vite Frontend (Port 5173)                 │
│  Dashboard  │  Robots  │  Detections  │  Missions  │  Reports  │ Settings │
└─────────────────────────────────────┬─────────────────────────────────────┘
                                      │ REST API (JSON + JWT)
                                      ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                        FastAPI Backend (Port 8000)                        │
│  /auth  │  /dashboard  │  /missions  │  /robots  │  /detections  │  /ai   │
│  /alerts  │  /settings                                                    │
└──────────────┬───────────────────────────────────────┬────────────────────┘
               │ SQLAlchemy 2.0                        │ HTTP (Port 11434)
               ▼                                       ▼
┌──────────────────────────────┐         ┌──────────────────────────────────┐
│   PostgreSQL 16 (Port 5432)  │         │  Ollama Vision AI (Gemma 3 4B)   │
│  users, missions, robots,    │         │  Offline scene analysis ->       │
│  detections, alerts,         │         │  PENDING detections for review   │
│  mission_events,             │         └──────────────────────────────────┘
│  system_settings             │
└──────────────────────────────┘
               ▲
               │ Telemetry Ingest (POST /api/v1/robots/{id}/telemetry)
┌──────────────┴────────────────────────────────────────────────────────────┐
│           External Simulator / Field Robots (Webots / ROS 2 / Gazebo)     │
└───────────────────────────────────────────────────────────────────────────┘
```

### Operational Workflow
1. **Authentication & RBAC:** Users log in with JWT credentials (`ADMIN`, `INCIDENT_COMMANDER`, or `FIELD_OPERATOR`).
2. **Mission Setup:** Commanders create and start missions (`PLANNED` -> `ACTIVE` -> `PAUSED` -> `COMPLETED`) with target coverage area.
3. **Telemetry & Map Tracking:** External simulators or robots send pose, battery, speed, temperature, signal, and explored area to FastAPI, updating the live Area Map and triggering automatic low/critical battery alerts when thresholds are crossed.
4. **AI Vision Scene Analysis:** Operators upload scene images on the Detections page. FastAPI validates the image, queries local Ollama (`gemma3:4b`), filters findings above the configured confidence threshold, and stores detections as `PENDING`.
5. **Human-in-the-Loop Verification:** Operators confirm or dismiss pending detections before final action.
6. **Reporting & Settings:** Commanders print/save PDF mission reports, and Administrators/Commanders manage General, Profile & Security, Simulation, Robot Configuration, AI Models, Notifications, and System Health in the Settings Center.

---

## 4. Key API Endpoints (`/api/v1`)

Interactive Swagger documentation is available at `http://localhost:8000/docs`.

- **Auth (`/auth`)**: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password`
- **Dashboard (`/dashboard`)**: `GET /dashboard/summary` (supports optional `?mission_id=...`)
- **Missions (`/missions`)**: `GET /missions`, `POST /missions`, `GET /missions/{id}`, `PUT /missions/{id}`, `DELETE /missions/{id}`, `POST /missions/{id}/start`, `POST /missions/{id}/pause`, `POST /missions/{id}/resume`, `POST /missions/{id}/stop`
- **Robots (`/robots`)**: `GET /robots`, `GET /robots/{id}`, `POST /robots`, `PUT /robots/{id}`, `DELETE /robots/{id}`, `POST /robots/{id}/telemetry`
- **Detections (`/detections`)**: `GET /detections`, `GET /detections/{id}`, `POST /detections`, `PATCH /detections/{id}/confirm`, `PATCH /detections/{id}/dismiss`
- **AI Vision (`/ai`)**: `GET /ai/status`, `POST /ai/analyze-image`
- **Simulator Bridge (`/simulator`)**: `GET /simulator/status`, `POST /simulator/sync`, `GET /simulator/latest-image`
- **Alerts (`/alerts`)**: `GET /alerts`, `PATCH /alerts/{id}/acknowledge`
- **Settings & Diagnostics (`/settings`, `/health`)**: `GET /settings`, `PATCH /settings` (role-protected), `GET /settings/health`, `GET /health`

---

## 5. Folder Structure

```
rescuehive/
├── frontend/
│   ├── src/
│   │   ├── components/       # UI primitives & common components (MapView, RobotCard, LiveDetectionFeed, DetectionTable, etc.)
│   │   ├── context/          # AuthContext, MissionContext, SettingsContext, ThemeContext
│   │   ├── layouts/          # AppShell layout (Sidebar + Topbar)
│   │   ├── pages/            # LoginPage, DashboardPage, RobotsPage, DetectionsPage, MissionsPage, ReportsPage, SettingsPage
│   │   ├── services/api/     # Modular Fetch API clients
│   │   └── App.jsx           # Router & provider tree
│   └── package.json
├── backend/
│   ├── alembic/versions/     # Database migrations (001, 002, 003, 004)
│   ├── app/
│   │   ├── api/v1/endpoints/ # FastAPI route handlers
│   │   ├── core/             # Config & JWT/bcrypt security helpers
│   │   ├── db/               # Session, Base, seed script
│   │   ├── models/           # SQLAlchemy models
│   │   ├── schemas/          # Pydantic schemas
│   │   └── services/         # Business logic services
│   ├── tests/                # Pytest suite (46 tests)
│   └── requirements.txt
├── ai/                       # Future computer vision module placeholders
├── simulator/                # External simulator integration boundary docs
├── docs/                     # Architecture & API contract docs
├── docker-compose.yml        # PostgreSQL, FastAPI, Frontend, Adminer
├── PPT_PRESENTATION.md       # Slide-by-slide PPT guide
└── README.md
```

---

## 6. Running Locally

### 1. Configure Environment Variables
Copy the example environment templates before starting:
```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```
Update `JWT_SECRET` and `REMOTE_SIMULATOR_BASE_URL` (e.g., `http://<simulator-tailscale-ip>:8000`) in `.env` and `backend/.env` as needed.

### Option A: Docker Compose (DB + Backend + Adminer)
```bash
docker compose up -d db backend adminer
```
- Backend API & Swagger: `http://localhost:8000/docs`
- Adminer Database UI: `http://localhost:8080` (`System: PostgreSQL`, `Server: db`, `Username: rescuehive`, `Password: rescuehive_secure_pass`, `Database: rescuehive_db`)

### Option B: Native Frontend & Backend
1. **Backend:**
   ```powershell
   cd backend
   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   alembic upgrade head
   python -m app.db.seed
   uvicorn app.main:app --reload
   ```
2. **Frontend:**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   Open `http://localhost:5173`.

3. **Local Ollama Vision AI (Optional, for image analysis):**
   ```powershell
   ollama serve
   ollama pull gemma3:4b
   ```

4. **Run Backend Tests:**
   ```powershell
   backend\venv\Scripts\python.exe -m pytest backend\tests -v
   ```

---

## 7. Remote Gazebo + ROS 2 + YOLO Integration & Limitations

The backend connects to the remote simulation monitoring server (`REMOTE_SIMULATOR_BASE_URL` in `backend/.env`, e.g., `http://<simulator-tailscale-ip>:8000` over Tailscale) via `simulator_service.py`:
- Polls `/status.json` (`state`, `people_detected`, `detections`, `frames_processed`, `robot: {x, y, yaw}`, `front_obstacle_m`, `updated`) and `/latest_detection.jpg`.
- Validates payloads, stores robot pose/heading/obstacle readings in `robots` and `robot_pose_history`, and deduplicates `GAZEBO_YOLO` detections with preserved evidence frames in `uploads/sim_evidence/`.
- Tracks connection health (`CONNECTED`, `STALE`, `RECONNECTING`, `OFFLINE`, `DISABLED`) with exponential backoff reconnection.

### Current Limitations (From Remote Endpoints)
- **Read-only monitoring bridge:** The remote endpoint serves `/status.json` and `/latest_detection.jpg` only (`HEAD` returns `501`, and no command/control endpoint exists), so browser `Pause`/`Resume`/`Return` or world reset controls cannot move the remote Gazebo rover.
- **No SLAM occupancy grid or explored area (`m²`) in `/status.json`:** The Dashboard Map renders a reference metric grid, recorded movement trail, heading cone, and forward obstacle ray—not a full 2D occupancy map.
- **Pre-rendered bounding boxes:** YOLO draws boxes onto `/latest_detection.jpg` directly; `/status.json` provides `class` and `confidence` without per-box pixel coordinates.
- **Battery, signal, speed, and temperature:** Not reported by `/status.json` (`—` displayed rather than synthetic values).
