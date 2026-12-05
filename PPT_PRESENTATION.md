# RescueHive — PowerPoint (PPT) Presentation Guide

Use this slide-by-slide content to build your project presentation in PowerPoint, Google Slides, or Canva. Each slide includes concise bullet points, recommended visuals/screenshots, and brief speaker notes.

> For full setup instructions and API reference, see [README.md](README.md).

---

## Slide 1: Title Slide
* **Title:** RescueHive — AI-Powered Multi-Robot Disaster Intelligence System
* **Subtitle:** Offline-Capable Search & Rescue Monitoring, Fleet Coordination, and Local Vision Triage
* **Metadata:** Team Members | Roll Numbers | Guide Name | Department & Date
* **Visual:** RescueHive logo / screenshot of Login or Dashboard dark-navy UI.

---

## Slide 2: Problem Statement
* First responders entering earthquake, fire, or collapsed building zones face:
  * **High Life Risk:** Unstable structures, toxic gas leaks, and active fires.
  * **Zero Connectivity:** Cloud APIs fail when internet and cellular networks go down.
  * **Fragmented Data:** Difficulty tracking multiple ground rovers and aerial drones simultaneously.
  * **Unverified AI Outputs:** False positives without human confirmation waste critical rescue time.
* **Speaker Note:** Emphasize that real disaster sites often lose internet access, so a rescue system cannot rely solely on cloud AI or external SaaS tools.

---

## Slide 3: Proposed Solution & Objectives
* **RescueHive** provides a unified, local-first command platform for disaster search & rescue.
* **Core Objectives:**
  1. Monitor live robot telemetry, battery health, and positions on a 2D metric map.
  2. Track rescue missions with accurate duration and exploration progress (`m²` / `%`).
  3. Analyze disaster imagery locally using **Ollama + Gemma 3 4B** with zero internet required.
  4. Enforce **Human-in-the-Loop verification** before detections are confirmed.
  5. Maintain a **simulator-agnostic** telemetry boundary for Webots today and Gazebo / ROS 2 in the future.

---

## Slide 4: Tools & Technologies Used (And Why We Chose Them)
| Layer | Tools Used | Why We Chose Them |
| :--- | :--- | :--- |
| **Frontend** | **React 18**, **Vite 5**, **Tailwind CSS 3**, **React Router 6**, **Lucide React** | React updates live telemetry without page reloads; Vite gives fast dev/build speed; Tailwind provides dark/light themes + clean PDF `@media print` styling. |
| **Backend** | **Python 3.11**, **FastAPI**, **Uvicorn**, **Pydantic v2** | Fast async API server with strict data validation, automatic Swagger docs (`/docs`), and native Python AI library compatibility. |
| **Security** | **JWT (`python-jose`)**, **`bcrypt`** | Stateless token authentication, salted password hashing, and Role-Based Access Control (`ADMIN`, `INCIDENT_COMMANDER`, `FIELD_OPERATOR`). |
| **Local AI** | **Ollama**, **Gemma 3 4B**, **Pillow**, **`httpx`** | Runs multimodal scene analysis **100% locally without internet**—critical in disaster blackouts; Pillow verifies image integrity before inference. |
| **DevOps & QA** | **Docker**, **Docker Compose**, **Pytest** (`44` tests) | Packages DB, backend, frontend, and Adminer for consistent one-command deployment; Pytest verifies reliability automatically. |

---

## Slide 5: Database Architecture & Why PostgreSQL
* **Database Used:** **PostgreSQL 16** (`postgres:16-alpine`), managed with **SQLAlchemy 2.0 ORM**, **Alembic** migrations (`001`–`003`), and **Adminer** (web DB UI on port `8080`).
* **Why PostgreSQL Was Chosen:**
  * **ACID Reliability:** Mission-critical data (victim locations, hazard status, mission timelines) is never lost or partially written.
  * **Relational Integrity:** Foreign keys cleanly link Missions ↔ Robots ↔ Detections ↔ Alerts ↔ Events.
  * **Migration Safety:** Alembic evolves schema safely without wiping operational data.
* **7 Core Tables in `rescuehive_db`:**
  1. `users` — Operator/Commander/Admin accounts, `bcrypt` hashes, roles.
  2. `missions` — Mission status, elapsed duration, explored vs target area (`m²`).
  3. `robots` — UGV/UAV status, connection state, battery %, coordinates `(x,y,z)`, speed, temp, signal, `last_seen`.
  4. `detections` — Victim & hazard findings (`PERSON`, `FIRE`, `GAS_CYLINDER`, `DEBRIS`, `EMERGENCY_EXIT`), `PENDING`/`CONFIRMED`/`DISMISSED` status, image path.
  5. `alerts` — Low/critical battery and incident alerts with acknowledgment tracking.
  6. `mission_events` — Timestamped audit trail (`START`, `PAUSE`, `RESUME`, `STOP`).
  7. `system_settings` — Persisted simulator adapter, heartbeat/battery thresholds, and Ollama AI settings.

---

## Slide 6: System Architecture
* **Visual:** Draw a 4-layer block diagram:
  1. **Presentation Layer:** React 18 + Vite SPA (`localhost:5173`)
  2. **API & Logic Layer:** FastAPI + JWT/RBAC + Services (`localhost:8000/api/v1`)
  3. **Data & Local AI Layer:** PostgreSQL (`5432`) + Ollama Vision Daemon (`11434`, Gemma 3 4B)
  4. **External Simulator / Hardware Layer:** Webots / Gazebo / ROS 2 sending telemetry via `POST /api/v1/robots/{id}/telemetry`
* **Key Highlight:** Clean separation between UI, backend, database, AI engine, and robotics simulator.

---

## Slide 7: End-to-End Operational Workflow
* **Visual:** 5-step horizontal flowchart:
  1. **Authenticate:** Operator/Commander logs in with JWT role credentials.
  2. **Create & Start Mission:** Define mission name, directive, and target search area (`m²`).
  3. **Ingest Telemetry:** Robots/simulators stream `(x, y, z)` coordinates, battery %, speed, temperature, and explored area.
  4. **Local AI Vision Triage:** Upload scene photos → Gemma 3 4B extracts findings → stored as `PENDING` → Human **Confirms** or **Dismisses**.
  5. **Alerting & Reporting:** Low/critical battery alerts trigger automatically; mission debrief exports cleanly to PDF.

---

## Slide 8: Dashboard & Live Area Map
* **Screenshot:** Capture `/dashboard` showing KPI cards, Area Map, Mission Progress, Alerts, Robots, and Detections.
* **Key Features:**
  * 4 concise KPI cards: **Robots Online**, **Area Explored**, **Victims Detected**, **Hazards**.
  * Interactive **Area Map**: drag-to-pan, zoom controls, layer toggles (`Paths`, `Victims`, `Hazards`), clickable markers with quick actions.
  * **Mission Progress** card with live elapsed timer and exploration percentage.
  * **Recent Alerts** panel with one-click acknowledgment.

---

## Slide 9: Robot Fleet & Mission Management
* **Screenshots:** Capture `/robots` and `/missions`.
* **Robots (`/robots`):**
  * Live status (`ACTIVE`, `IDLE`, `RETURNING`, `OFFLINE`), battery color thresholds, signal, position, and area explored.
  * Commander actions: `Pause` / `Resume`, `Return`, `Assign` mission/task, `Recall Online`, and detailed telemetry modal (`Details`).
  * Automatic heartbeat timeout & low/critical battery alert generation.
* **Missions (`/missions`):**
  * Full lifecycle: `Create` → `Start` → `Pause` → `Resume` → `Complete` / `Delete`.
  * Accurate elapsed duration tracking across pause/resume cycles and milestone checklist.

---

## Slide 10: Local AI Vision & Human-in-the-Loop Safety
* **Screenshot:** Capture `/detections` (Image Analysis upload card + Detections queue + Inspection modal).
* **How It Works:**
  * Accepts JPEG, PNG, or WebP images (validated up to 10MB via Pillow).
  * Local Ollama (`gemma3:4b`) returns structured scene summary and findings (`PERSON`, `FIRE`, `GAS_CYLINDER`, `DEBRIS`, `EMERGENCY_EXIT`, `HELMET`, `BACKPACK`).
  * Findings below configured `ai_min_confidence` are filtered out automatically.
* **Safety Safeguards:**
  * All AI findings start as `PENDING` and require human operator verification.
  * Unsupported real-time **YOLO object detection** is transparently marked *Not Supported* until integrated.

---

## Slide 11: Role-Based Security & Categorized Settings Center
* **Screenshot:** Capture `/settings` showing the 7-category Settings Center.
* **Role-Based Access Control (RBAC):**
  * `FIELD_OPERATOR`: Monitors data, verifies detections, updates own profile/password & workstation preferences.
  * `INCIDENT_COMMANDER`: Controls missions, commands robots, configures heartbeat/battery thresholds & telemetry ingest toggles.
  * `ADMIN`: Full access including simulator adapter configuration and Ollama AI model parameters.
* **7 Settings Categories:**
  * **General** | **Profile & Security** | **Simulation** | **Robot Configuration** | **AI Models** | **Notifications** | **System Health** (live DB latency, storage, Ollama & fleet status).

---

## Slide 12: Simulator Independence (Webots -> Gazebo & ROS 2)
* **Why This Matters:** Robotics projects often start in Webots and migrate to **Gazebo + ROS 2** or real hardware.
* **Design Decision:**
  * Zero Webots-specific logic in the React frontend.
  * All simulators push standardized telemetry JSON to `POST /api/v1/robots/{id}/telemetry`.
  * `Settings -> Simulation` allows switching adapters (`REST_BRIDGE`, `ROS2_GAZEBO`, `WEBOTS`, `DISABLED`) and bridge endpoints without changing UI code.

---

## Slide 13: Testing, Verification & Future Scope
* **Verification Summary:**
  * **Backend:** `44` automated Pytest test cases passing (authentication, password change, missions, robots, telemetry alerts, detections, AI vision error handling, and settings RBAC).
  * **Frontend:** Production Vite build verified cleanly (`npm run build`).
  * **Runtime Stack:** Live Docker Compose services (`PostgreSQL`, `FastAPI`, `Adminer`) verified.
* **Future Enhancements:**
  * Live RTSP / WebRTC / ROS 2 camera streaming.
  * YOLOv11 bounding-box object detection, SAM 2 segmentation, and MiDaS depth estimation (`ai/` directory prepared).
  * Multi-robot autonomous path planning integration.
