"""
Tests for Mission Endpoints
"""
import pytest


def _get_auth_headers(client) -> dict:
    """Helper: register + login and return auth headers."""
    client.post("/api/v1/auth/register", json={
        "name": "Mission Test User",
        "email": "mission_test@rescuehive.dev",
        "password": "missionpass",
        "role": "INCIDENT_COMMANDER",
    })
    resp = client.post("/api/v1/auth/login", json={
        "email": "mission_test@rescuehive.dev",
        "password": "missionpass",
    })
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_create_mission(client):
    """POST /api/v1/missions should create a new mission."""
    headers = _get_auth_headers(client)
    response = client.post("/api/v1/missions", json={
        "name": "Test Mission Alpha",
        "description": "Automated test mission",
    }, headers=headers)
    assert response.status_code == 201
    data = response.json()
    assert data["name"] == "Test Mission Alpha"
    assert data["status"] == "PLANNED"


def test_list_missions(client):
    """GET /api/v1/missions should return a list."""
    headers = _get_auth_headers(client)
    response = client.get("/api/v1/missions", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "missions" in data
    assert "total" in data
    assert data["total"] >= 0


def test_get_mission_detail(client):
    """GET /api/v1/missions/{id} should return mission details."""
    headers = _get_auth_headers(client)
    create_resp = client.post("/api/v1/missions", json={
        "name": "Detail Test Mission",
    }, headers=headers)
    mission_id = create_resp.json()["id"]

    response = client.get(f"/api/v1/missions/{mission_id}", headers=headers)
    assert response.status_code == 200
    assert response.json()["name"] == "Detail Test Mission"


def test_start_and_stop_mission(client):
    """Test mission lifecycle: create → start → stop."""
    headers = _get_auth_headers(client)

    # Create
    resp = client.post("/api/v1/missions", json={
        "name": "Lifecycle Mission",
    }, headers=headers)
    mission_id = resp.json()["id"]
    assert resp.json()["status"] == "PLANNED"

    # Start
    resp = client.post(f"/api/v1/missions/{mission_id}/start", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["status"] == "ACTIVE"

    # Stop
    resp = client.post(f"/api/v1/missions/{mission_id}/stop", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["status"] == "COMPLETED"


def test_mission_not_found(client):
    """GET /api/v1/missions/{invalid_id} should return 404."""
    headers = _get_auth_headers(client)
    response = client.get(
        "/api/v1/missions/00000000-0000-0000-0000-000000000000",
        headers=headers,
    )
    assert response.status_code == 404


def test_mission_unauthorized(client):
    """Accessing missions without token should fail with 401."""
    response = client.get("/api/v1/missions")
    assert response.status_code == 401


def test_mission_duration_percentage_and_delete(client):
    """Test target_area, pause/resume duration tracking, assigned robots, and clean deletion."""
    headers = _get_auth_headers(client)

    resp = client.post("/api/v1/missions", json={
        "name": "Telemetry Sortie",
        "description": "Verify real percentage & duration",
        "target_area": 200.0,
    }, headers=headers)
    assert resp.status_code == 201
    mission = resp.json()
    mission_id = mission["id"]
    assert mission["target_area"] == 200.0
    assert mission["explored_area_percent"] == 0.0
    assert mission["duration"] == 0.0

    # Assign a robot and update explored area
    robot_resp = client.post("/api/v1/robots", json={
        "robot_id": "MSN-BOT-01",
        "name": "Mission Bot 1",
        "status": "IDLE",
        "connection_status": "CONNECTED",
        "mission_id": mission_id,
    }, headers=headers)
    assert robot_resp.status_code == 201

    upd_resp = client.put(f"/api/v1/missions/{mission_id}", json={"explored_area": 50.0}, headers=headers)
    assert upd_resp.status_code == 200
    assert upd_resp.json()["explored_area_percent"] == 25.0
    assert len(upd_resp.json()["assigned_robots"]) == 1

    # Start -> Pause -> Resume -> Stop
    assert client.post(f"/api/v1/missions/{mission_id}/start", headers=headers).status_code == 200
    pause_resp = client.post(f"/api/v1/missions/{mission_id}/pause", headers=headers)
    assert pause_resp.status_code == 200
    assert pause_resp.json()["status"] == "PAUSED"
    assert client.post(f"/api/v1/missions/{mission_id}/resume", headers=headers).status_code == 200
    stop_resp = client.post(f"/api/v1/missions/{mission_id}/stop", headers=headers)
    assert stop_resp.status_code == 200
    assert stop_resp.json()["status"] == "COMPLETED"

    # Delete should cleanly detach robots and delete mission events
    del_resp = client.delete(f"/api/v1/missions/{mission_id}", headers=headers)
    assert del_resp.status_code == 204
    assert client.get(f"/api/v1/missions/{mission_id}", headers=headers).status_code == 404
