# RescueHive — Project Review & Architecture Guide

---

## 1. What is RescueHive? (Basic Overview)
**RescueHive** is an AI-powered command center for search and rescue operations during disasters (such as earthquakes, building collapses, or fires).

* **The Problem:** In disaster zones, first responders face dangerous conditions, zero visibility, and lack of real-time situational awareness.
* **Our Solution:** A swarm of robots (aerial drones and ground rovers) explore the disaster area, capture telemetry and camera feeds, run **local AI vision analysis** to detect trapped victims and hazards, and present everything on a unified mission dashboard for human commanders.

---

## 2. Why We Chose These Tools

| Tool / Technology | What It Is | Why We Use It for This Project |
| :--- | :--- | :--- |
| **React 18 + Vite** | Frontend UI Framework | Fast performance, instant page updates without reloading, and smooth UI for real-time fleet telemetry. |
| **Tailwind CSS** | Styling Engine | Allows quick design of a dark tactical command center and clean light mode, with built-in mobile responsiveness and print styles. |
| **FastAPI (Python)** | Backend Web Framework | Extremely fast (asynchronous), has built-in data validation (Pydantic), and integrates natively with Python AI/ML libraries. |
| **PostgreSQL** | Relational Database | Reliable, ACID-compliant storage ensuring critical life-safety data (victims, hazards, mission logs) is never lost. |
| **Docker & Docker Compose** | Container Platform | Packages the database, backend, and database UI so anyone can run the whole system with a single command. |
| **Ollama + Gemma 3 4B** | Local Vision AI Model | Runs multimodal vision AI directly on the local GPU. **Zero cloud dependency**—crucial for disaster zones where the internet is completely down. |
| **Adminer** | Web Database UI | Lightweight (~10MB) browser tool running on port 8080 to visually inspect, view, and manage database tables without installing extra desktop software. |
| **Webots (External)** | Robotics Simulator | Allows safe testing of robot swarms, sensors, and GPS navigation in 3D physics worlds before building physical robots. |

---

## 3. How the System Works (Workflow)

```
[ Field Camera / Upload ] ──▶ [ Local AI Engine (Ollama) ]
                                         │ (Detects victims & fire)
                                         ▼
[ Webots Swarm Robots ]   ──▶ [ FastAPI Backend ] ──▶ [ PostgreSQL Database ]
 (Telemetry & GPS)                       │
                                         ▼
                              [ React Command Center ]
                                         │
                                         ▼
                              [ Human Commander Verification ]
                                         │
                                         ▼
                              [ Export PDF Debrief Report ]
```

### The 5-Step Operational Flow:
1. **Mission Start:** The commander creates a search mission on the dashboard and assigns robots (e.g., Drone Alpha, Rover Bravo).
2. **Telemetry Ingestion:** Robots stream coordinates, battery %, and surveyed area back to the backend.
3. **AI Scene Analysis:** Photos captured by drones are analyzed by the local **Gemma 3 4B** model to identify trapped victims, structural cracks, fire, and gas cylinders.
4. **Human-in-the-Loop Triage:** AI findings enter as `PENDING`. The commander inspects the photographic evidence and clicks **Confirm** or **Dismiss** (preventing false alarms).
5. **Debrief & Reporting:** The commander generates and prints a formal PDF mission report containing real telemetry and casualty triage data for field rescue teams.

---

## 4. Simple API Guide (How Frontend & Backend Talk)

All backend communication happens over RESTful HTTP APIs with JSON data.

* **Base URL:** `http://localhost:8000/api/v1`
* **Interactive API Docs (Swagger):** `http://localhost:8000/docs`

### Key Endpoints:

#### 🔐 Authentication
* `POST /api/v1/auth/login`  
  * **Purpose:** Logs in operators or commanders and returns a secure JWT access token.

#### 🎯 Missions
* `GET /api/v1/missions`  
  * **Purpose:** Fetches all rescue missions and their current status (`ACTIVE`, `PAUSED`, `COMPLETED`).
* `POST /api/v1/missions`  
  * **Purpose:** Creates a new rescue operation with designated search parameters.
* `PATCH /api/v1/missions/{id}/status`  
  * **Purpose:** Starts, pauses, or terminates an active mission.

#### 🤖 Robots & Swarm Fleet
* `GET /api/v1/robots`  
  * **Purpose:** Retrieves the list of all robots, battery levels, connection signals, and surveyed area.

#### 👁️ AI Detections & Computer Vision
* `GET /api/v1/detections`  
  * **Purpose:** Lists all detected victims, debris, and fire hazards.
* `PATCH /api/v1/detections/{id}/status`  
  * **Purpose:** Updates detection status to `CONFIRMED` or `DISMISSED` by a human operator.
* `POST /api/v1/ai/analyze-scene`  
  * **Purpose:** Uploads an image file to the local **Gemma 3 4B** AI engine, returning structured triage findings.

#### 🩺 Health & Diagnostic
* `GET /api/v1/health`  
  * **Purpose:** Checks if the backend, database, and local AI daemon are operational.

---

## 5. Key Points to Mention in Your Review Presentation

1. **Local-First & Offline Capable:** The AI and system run entirely on the local machine with no external internet or cloud API dependencies, making it resilient in actual disaster blackouts.
2. **Safety First (Human-in-the-Loop):** AI recommendations are clearly labeled as advisory. A human commander must verify casualty findings before rescue personnel are sent into dangerous collapsed structures.
3. **Real Telemetry & Printable Reports:** Debrief reports use live database metrics (area surveyed, duration, victim locations) and can be saved directly as PDF for handoff to incident command.
4. **Modular Architecture:** Clean separation between Frontend (React), Backend (FastAPI), Database (PostgreSQL), and Simulation (Webots).
