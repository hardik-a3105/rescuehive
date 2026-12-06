# RescueHive

[![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB?logo=react&logoColor=white)](https://react.dev/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2016-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Ollama](https://img.shields.io/badge/Vision%20AI-Ollama%20Gemma%203-000000)](https://ollama.com/)
[![ROS 2 + Gazebo](https://img.shields.io/badge/Simulation-ROS%202%20%2B%20Gazebo%20%2B%20YOLO-EE4C2C)](https://gazebosim.org/)
[![Docker](https://img.shields.io/badge/Containers-Docker%20Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)

RescueHive is a full-stack disaster response command center that connects a simulated autonomous search-and-rescue robot running **Gazebo + ROS 2 + YOLO** over **Tailscale** to a **FastAPI** backend, **PostgreSQL** database, **Ollama (`gemma3:4b`)** vision analysis pipeline, and **React** operator dashboard.

---

## Table of Contents

- [Problem Statement & Overview](#problem-statement--overview)
- [Implemented Features vs. Planned Scope](#implemented-features-vs-planned-scope)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Simulation, AI, and Visualization Workflow](#simulation-ai-and-visualization-workflow)
- [Project Folder Structure](#project-folder-structure)
- [Prerequisites](#prerequisites)
- [Environment Configuration](#environment-configuration)
- [Running the Project](#running-the-project)
- [API Endpoints](#api-endpoints)
- [User Interface Views and Screenshots](#user-interface-views-and-screenshots)
- [Team and Contributions](#team-and-contributions)
- [Current Limitations and Future Scope](#current-limitations-and-future-scope)

---

## Problem Statement & Overview

During natural disasters such as earthquakes, building collapses, and fires, search and rescue operations become challenging due to hazardous environments, limited visibility, unstable structures, and inaccessible areas. Traditional rescue methods rely heavily on manual searching, which is time-consuming and puts rescue personnel at significant risk.

RescueHive addresses this challenge by giving incident commanders and field operators a centralized web interface to:

- Monitor live simulated robot telemetry (position, heading, front obstacle range, and simulation state).
- Inspect annotated YOLO camera detection frames streamed from a remote Gazebo + ROS 2 simulation over Tailscale.
- Run secondary image analysis locally via Ollama (`gemma3:4b`) and manage human-in-the-loop confirmation or dismissal of detected victims and hazards.
- Track mission lifecycles, pose history trails, and system health backed by persistent PostgreSQL storage.

---

## Implemented Features vs. Planned Scope

### Implemented Features

- **Role-Based Authentication & Security**: JWT login and registration (`ADMIN`, `INCIDENT_COMMANDER`, `FIELD_OPERATOR`), profile updates, and password management using `python-jose` and `bcrypt`.
- **Remote Gazebo + ROS 2 + YOLO Integration**: Backend integration service (`backend/app/services/simulator_service.py`) fetches `/status.json` and `/latest_detection.jpg` from the remote simulation host over Tailscale, validates payloads and JPEG images via Pillow, handles timeouts/stale states, avoids duplicate detection records, and archives detection evidence images locally.
- **Live Telemetry & Interactive Tactical Map**: `MapView` displays real-time robot coordinates (`x`, `y`), heading (`yaw`), historical movement trail (`robot_pose_history`), front obstacle distance projections, zoom/pan/reset controls, and a clear legend separating live simulation data from the reference coordinate grid.
- **AI Detections & Evidence Review**: Live annotated detection feed served exclusively through FastAPI (`/api/v1/simulator/latest-image`), full-frame image enlargement modal, detection table (`PERSON`, `FIRE`, `GAS_CYLINDER`, `HELMET`, `DEBRIS`, `EMERGENCY_EXIT`, `BACKPACK`), operator `CONFIRM` / `DISMISS` triage workflow, and on-demand image analysis using local Ollama (`gemma3:4b`).
- **Mission & Fleet Management**: Create, start, pause, resume, stop, and inspect missions (`PLANNED`, `ACTIVE`, `PAUSED`, `COMPLETED`, `ABORTED`) with duration tracking; register and monitor robots (`ACTIVE`, `IDLE`, `RETURNING`, `OFFLINE`, `ERROR`) and telemetry updates.
- **Categorized Settings Center**: Persistent database configuration (`system_settings`) across **General**, **Profile & Security**, **Simulation**, **Robot Configuration**, **AI Models**, **Notifications**, and **System Health**, with role-based edit restrictions (`403` for `FIELD_OPERATOR`, robot/telemetry subset for `INCIDENT_COMMANDER`, full access for `ADMIN`).
- **Incident Reports & Alerts**: Dedicated Reports page and active alert acknowledgement workflow (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`).

### Planned / Not Yet Implemented

- **Bidirectional Robot Control**: The dashboard is monitoring-only and does not send movement commands or navigation waypoints back into Gazebo.
- **Multi-Robot Swarm Simulation**: Remote sync currently maps telemetry from one active simulated robot configured via `REMOTE_SIMULATOR_ROBOT_ID`.
- **Occupancy Grid / SLAM Map Streaming**: The map renders robot pose trails and obstacle range markers; full 2D/3D occupancy grids from ROS 2 SLAM are not streamed yet.
- **Full WebSocket Push Telemetry**: Live dashboard and detection views currently synchronize through FastAPI REST polling and sync endpoints rather than a persistent WebSocket push stream.
- **Local YOLO / Segmentation Inference**: The `/ai/` directory contains placeholder scaffolding; object detection runs on the remote Gazebo + ROS 2 host while local AI inference uses Ollama (`gemma3:4b`).
- **External Alert Delivery**: Notification preferences persist in the database, but external email, SMS, and webhook dispatchers are not implemented.

---

## Technology Stack

| Layer | Technologies Used | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 18, Vite 5, React Router 6, Tailwind CSS 3, Lucide React | Responsive command UI, interactive canvas/SVG map, detection viewer, and settings center |
| **Backend** | FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, Alembic, HTTPX, Pillow | REST API, JWT auth, simulator sync client, image validation, and persistence |
| **Database** | PostgreSQL 16 (Adminer optional via Docker) | Persistent storage for users, missions, robots, pose history, detections, alerts, events, and settings |
| **AI & Computer Vision** | Ollama (`gemma3:4b`) + Remote YOLO | Secondary multimodal image analysis (`POST /api/v1/ai/analyze-image`) and remote object detection |
| **Simulation & Networking** | Gazebo, ROS 2, Tailscale | Physics disaster environment, robot/camera publishing, and encrypted peer-to-peer connectivity |
| **Testing & Containers** | Pytest, `pytest-asyncio`, Docker, Docker Compose | Automated backend API/service tests and containerized multi-service deployment |

---

## System Architecture

```mermaid
flowchart LR
    subgraph Remote["Remote Simulation Host (Teammate Machine)"]
        GZ["Gazebo + ROS 2 Simulation"]
        YOLO["YOLO Detector"]
        SIMHTTP["Simulation HTTP Endpoint (/status.json & /latest_detection.jpg)"]
        GZ --> YOLO --> SIMHTTP
    end

    subgraph Network["Private Mesh Network"]
        TS["Tailscale Encrypted Tunnel"]
    end

    subgraph LocalHost["RescueHive Backend & AI Host"]
        API["FastAPI Backend (REST API + simulator_service.py)"]
        OLLAMA["Ollama Vision Server (gemma3:4b)"]
        DB[("PostgreSQL 16 (8 Domain Tables)")]
        FILES["Local Evidence Storage (uploads/)"]
        API <--> OLLAMA
        API <--> DB
        API <--> FILES
    end

    subgraph Client["Operator Browser"]
        UI["React + Vite Frontend (MapView, LiveDetectionFeed, Settings)"]
    end

    SIMHTTP -->|HTTP over Tailscale| TS -->|Polled & Validated| API
    UI <-->|REST JSON & Proxied JPEG (/api/v1/*)| API
```

### Communication Workflow

1. **Simulation Publishing**: The teammate's host runs **Gazebo + ROS 2 + YOLO**, publishing current robot telemetry (`state`, `people_detected`, `detections`, `frames_processed`, `robot.x`, `robot.y`, `robot.yaw`, `front_obstacle_m`, `updated`) at `/status.json` and the latest annotated frame at `/latest_detection.jpg`.
2. **Backend Proxy & Validation**: The React frontend never connects directly to the simulation host. FastAPI fetches `/status.json` and `/latest_detection.jpg` over Tailscale with configurable timeouts and stale-threshold tracking.
3. **Database Deduplication & History**: Telemetry updates upsert the configured simulator robot row, append coordinate trails to `robot_pose_history`, and insert non-duplicate detections (`source_timestamp`, `source_frame`, and evidence archive paths) into PostgreSQL.
4. **Vision Analysis & Operator Triage**: Operators can inspect enlarged detection frames, run Ollama `gemma3:4b` analysis via `/api/v1/ai/analyze-image`, and confirm or dismiss detections (`PATCH /api/v1/detections/{id}/confirm|dismiss`).

---

## Simulation, AI, and Visualization Workflow

### Gazebo, ROS 2, YOLO & Tailscale Integration
- **Configuration**: Controlled via `REMOTE_SIMULATOR_BASE_URL` and sibling environment variables so no remote Tailscale IP is hardcoded in application code.
- **Health & Stale Handling**: `GET /api/v1/simulator/status` and `POST /api/v1/simulator/sync` report connectivity (`online`, `stale`, `offline`, or error details), preventing dashboard freezes when the remote host pauses or disconnects.
- **Secure Image Proxying**: `GET /api/v1/simulator/latest-image` validates JPEG frames with Pillow, writes `sim_latest.jpg` and archived evidence under `uploads/sim_evidence/`, and returns frames with `Cache-Control: no-store`.

### React, FastAPI, PostgreSQL & Ollama Gemma 3 Integration
- **Database Schema (Alembic migrations `001`–`004`)**: `users`, `missions`, `robots`, `robot_pose_history`, `detections`, `alerts`, `mission_events`, and `system_settings`.
- **Ollama Vision Analysis**: Backend queries `OLLAMA_BASE_URL` using `OLLAMA_VISION_MODEL` (default `gemma3:4b`) with explicit timeout and offline fallbacks so core operations keep running even when Ollama is stopped.

### Live Robot Telemetry, Dashboard Map & Detection Monitoring
- **Interactive Map (`MapView`)**: Displays robot location, heading arrow, obstacle distance indicator, and movement trail with zoom, pan, reset, and legend controls. Reference grid elements are kept distinct from live telemetry data.
- **Detection Monitoring (`LiveDetectionFeed` & `DetectionTable`)**: Auto-refreshes annotated images when new frames arrive, shows confidence/class/robot/timestamp metadata, opens an enlarged preview modal, and keeps waiting/offline states explicit.

---

## Project Folder Structure

```text
rescuehive/
├── .env.example                 # Root environment variable template
├── .gitignore                   # Git exclusions (venv, node_modules, .env, uploads)
├── docker-compose.yml           # PostgreSQL, FastAPI backend, Adminer, and Vite frontend
├── README.md                    # Project documentation
├── rescuhive.srs                # Software Requirements Specification document
├── ai/                          # Placeholder scaffolding for future local AI modules
│   ├── README.md
│   ├── depth/
│   ├── detection/
│   ├── models/
│   └── segmentation/
├── backend/
│   ├── .env.example             # Backend-only environment template
│   ├── Dockerfile
│   ├── alembic.ini
│   ├── requirements.txt
│   ├── alembic/versions/        # Migrations 001 through 004
│   ├── app/
│   │   ├── api/v1/endpoints/    # auth, ai, alerts, dashboard, detections, health, missions, robots, settings, simulator
│   │   ├── core/                # config.py, security.py
│   │   ├── db/                  # Database session setup and helpers
│   │   ├── models/              # SQLAlchemy domain models
│   │   ├── schemas/             # Pydantic request/response schemas
│   │   ├── services/            # simulator_service.py & domain helpers
│   │   └── websocket/           # WebSocket handler scaffolding
│   └── tests/                   # Pytest suite (auth, ai, detections, health, missions, robots, settings, simulator)
├── docs/
│   ├── API_CONTRACT.md
│   └── ARCHITECTURE.md
├── frontend/
│   ├── .env.example             # Frontend API base URL template
│   ├── Dockerfile
│   ├── index.html
│   ├── package.json
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── components/          # common/ (MapView, LiveDetectionFeed, DetectionTable, ImageAnalysisSection, etc.) & ui/
│       ├── context/             # AuthContext, SettingsContext
│       ├── layouts/             # AppLayout, Sidebar, TopBar
│       ├── pages/               # LoginPage, DashboardPage, RobotFleetPage, DetectionsPage, MissionsPage, ReportsPage, SettingsPage, NotFoundPage
│       ├── services/api/        # API client modules per resource
│       └── App.jsx
└── simulator/
    └── README.md                # Legacy simulator directory notes
```

---

## Prerequisites

- **Node.js** `18+` and **npm** (for the React + Vite frontend)
- **Python** `3.11+` and `pip` (for the FastAPI backend)
- **PostgreSQL** `16` (local service or Docker container)
- **Docker & Docker Compose** (optional, for containerized startup)
- **Ollama** (optional for local vision analysis, with `gemma3:4b` pulled: `ollama pull gemma3:4b`)
- **Tailscale** (connected to the tailnet hosting the remote Gazebo + ROS 2 + YOLO simulator)

---

## Environment Configuration

Create local `.env` files from the provided examples before starting the app. **Never commit real `.env` files, secrets, passwords, or private Tailscale IPs.**

```bash
cp .env.example .env
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

### Key Environment Variables

| Variable | Scope | Description | Example / Placeholder |
| :--- | :--- | :--- | :--- |
| `ENVIRONMENT` | Backend | Runtime environment (`development`, `production`) | `development` |
| `DATABASE_URL` | Backend | PostgreSQL SQLAlchemy connection URI | `postgresql://<postgres-user>:<postgres-password>@localhost:5432/rescuehive` |
| `JWT_SECRET` | Backend | Signing key for JWT access tokens | `<change-to-strong-random-secret>` |
| `FRONTEND_URL` | Backend | Allowed CORS origin for the frontend | `http://localhost:5173` |
| `OLLAMA_BASE_URL` | Backend | Local or container URL for Ollama server | `http://localhost:11434` |
| `OLLAMA_VISION_MODEL` | Backend | Multimodal vision model name | `gemma3:4b` |
| `AI_ANALYSIS_TIMEOUT_SECONDS` | Backend | Timeout for Ollama vision inference requests | `45` |
| `MAX_UPLOAD_SIZE_MB` | Backend | Maximum upload image size in MB | `10` |
| `REMOTE_SIMULATOR_BASE_URL` | Backend | Remote Gazebo + ROS 2 + YOLO HTTP URL over Tailscale | `http://<simulator-tailscale-ip>:8000` |
| `REMOTE_SIMULATOR_POLL_INTERVAL_SECONDS` | Backend | Recommended background/UI poll cadence | `2.0` |
| `REMOTE_SIMULATOR_TIMEOUT_SECONDS` | Backend | HTTP request timeout to remote simulator | `3.0` |
| `REMOTE_SIMULATOR_STALE_SECONDS` | Backend | Threshold before telemetry is marked stale | `15` |
| `REMOTE_SIMULATOR_ROBOT_ID` | Backend | Internal robot ID mapped to live simulator feed | `sim-robot-1` |
| `REMOTE_SIMULATOR_ROBOT_NAME` | Backend | Display name for the simulated robot | `RescueBot Alpha` |
| `VITE_API_BASE_URL` | Frontend | FastAPI base URL consumed by React | `http://localhost:8000/api/v1` |

---

## Running the Project

### Option 1: Run Backend & Frontend Locally

#### 1. Start PostgreSQL & Run Backend
```bash
cd backend
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1
# Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

#### 2. Start Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

#### 3. Optional: Enable Local Ollama Vision Analysis
```bash
ollama pull gemma3:4b
ollama serve
```

#### 4. Connect the Remote Gazebo + ROS 2 + YOLO Simulator
1. Ensure Tailscale is active on both the simulation host and the RescueHive backend machine.
2. Verify the remote simulator serves `/status.json` and `/latest_detection.jpg` on port `8000`.
3. Set `REMOTE_SIMULATOR_BASE_URL=http://<simulator-tailscale-ip>:8000` in `backend/.env`.
4. Trigger a sync or open the **Dashboard**, **AI Detections**, or **Settings -> Simulation** view to verify live status.

### Option 2: Run with Docker Compose

From the repository root (with `.env` configured):

```bash
docker compose up --build
```

This starts:
- `db` (PostgreSQL 16 on port `5432`)
- `backend` (FastAPI + Uvicorn on port `8000`)
- `frontend` (Vite dev server on port `5173`)
- `adminer` (Database UI on port `8080`)

### Running Backend Tests

```bash
cd backend
pytest
```

---

## API Endpoints

All endpoints are served under `/api/v1` unless noted otherwise.

| Group | Endpoints | Description |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Basic backend health check |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`, `POST /auth/change-password` | User registration, JWT login, profile, and password updates |
| **Dashboard** | `GET /dashboard/summary` | Mission KPIs, fleet counts, alerts, and detection summary (supports `?mission_id=`) |
| **Simulator** | `GET /simulator/status`, `POST /simulator/sync`, `GET /simulator/latest-image` | Tailscale remote simulator health, telemetry sync, and proxied JPEG frame |
| **Robots** | `GET /robots`, `GET /robots/{id}`, `POST /robots`, `PUT /robots/{id}`, `DELETE /robots/{id}`, `POST /robots/{id}/telemetry` | Fleet CRUD and telemetry ingestion |
| **Missions** | `GET /missions`, `GET /missions/{id}`, `POST /missions`, `PUT /missions/{id}`, `DELETE /missions/{id}`, `POST /missions/{id}/start\|pause\|resume\|stop` | Mission creation and lifecycle state transitions |
| **Detections** | `GET /detections`, `GET /detections/{id}`, `POST /detections`, `PATCH /detections/{id}/confirm`, `PATCH /detections/{id}/dismiss` | Detection history listing and human-in-the-loop triage |
| **AI Vision** | `GET /ai/status`, `POST /ai/analyze-image` | Ollama model readiness check and uploaded/frame image analysis |
| **Alerts** | `GET /alerts`, `PATCH /alerts/{id}/acknowledge` | Active hazard/victim alert retrieval and acknowledgement |
| **Settings** | `GET /settings`, `PATCH /settings`, `GET /settings/health` | Role-guarded configuration management and system health status |

---

## User Interface Views and Screenshots

No static screenshot images are currently committed to this repository. Once captured, store screenshots under `docs/screenshots/` and embed them here.

Implemented application routes in `frontend/src/App.jsx`:

- `/login` — Operator sign-in and registration portal
- `/dashboard` — Live telemetry KPIs, interactive `MapView` with pose trails, mission status, and active alerts
- `/robots` — Fleet overview, robot status, coordinates, obstacle clearance, and simulation metrics
- `/detections` — Live YOLO annotated frame feed, zoom inspection modal, detection evidence table, triage actions, and Ollama `gemma3:4b` analysis
- `/missions` — Mission planning, start/pause/resume/stop controls, and mission history
- `/reports` — Operational and detection incident reporting summaries
- `/settings` — Categorized configuration center (**General**, **Profile & Security**, **Simulation**, **Robot Configuration**, **AI Models**, **Notifications**, **System Health**)

---

## Team and Contributions

| Contributor | Primary Area | Key Contributions |
| :--- | :--- | :--- |
| **Hardik Agrawal** (`@hardikagrawal736`) | Full-Stack Web App, Backend API, Database & AI Integration | React frontend architecture, FastAPI REST API, PostgreSQL + Alembic schema, Tailscale simulator sync service, Ollama `gemma3:4b` integration, Settings Center, and Pytest suite |
| **Simulation Teammate** | Robotics & Computer Vision Simulation | Gazebo disaster world setup, ROS 2 robot control/sensor pipeline, YOLO real-time detection inference, and Tailscale HTTP endpoint (`/status.json`, `/latest_detection.jpg`) |

---

## Current Limitations and Future Scope

### Current Limitations
- Single-robot simulation synchronization mapped to one configured robot ID (`REMOTE_SIMULATOR_ROBOT_ID`).
- Monitoring-only UI: operators cannot issue teleoperation velocity commands or navigation goals back to Gazebo.
- Map visualization shows live robot pose, heading, movement trail, and obstacle clearance distance over a reference grid rather than a streamed 2D/3D SLAM occupancy map.
- Telemetry and camera frames rely on HTTP polling and manual/periodic sync rather than continuous WebSocket streaming.
- Local Ollama vision inference depends on host CPU/GPU capacity and requires `ollama serve` running locally.

### Future Scope
- Bidirectional ROS 2 bridge (e.g., `rosbridge` or FastAPI command publisher) for waypoint dispatch and teleoperation.
- Live SLAM occupancy grid and PointCloud streaming on the dashboard map.
- Multi-robot fleet simulation with autonomous sector assignment.
- Real-time WebSocket event broadcasting for sub-second telemetry and alert push updates.
- Dedicated local YOLO / depth estimation models inside `/ai/` and external webhook/SMS alert notifications.
