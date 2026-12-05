"""
Tests for Robot Endpoints
"""


def _get_auth_headers(client) -> dict:
    """Helper: register + login and return auth headers."""
    client.post("/api/v1/auth/register", json={
        "name": "Robot Test User",
        "email": "robot_test@rescuehive.dev",
        "password": "robotpass",
        "role": "ADMIN",
    })
    resp = client.post("/api/v1/auth/login", json={
        "email": "robot_test@rescuehive.dev",
        "password": "robotpass",
    })
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_create_robot(client):
    """POST /api/v1/robots should register a new robot."""
    headers = _get_auth_headers(client)
    response = client.post("/api/v1/robots", json={
        "robot_id": "TEST-GRD-01",
        "name": "Test Ground Bot",
        "status": "IDLE",
        "battery": 100.0,
    }, headers=headers)
    assert response.status_code == 201
    data = response.json()
    assert data["robot_id"] == "TEST-GRD-01"
    assert data["name"] == "Test Ground Bot"


def test_list_robots(client):
    """GET /api/v1/robots should return a list."""
    headers = _get_auth_headers(client)
    response = client.get("/api/v1/robots", headers=headers)
    assert response.status_code == 200
    data = response.json()
    assert "robots" in data
    assert "total" in data


def test_get_robot_detail(client):
    """GET /api/v1/robots/{id} should return robot details."""
    headers = _get_auth_headers(client)
    create_resp = client.post("/api/v1/robots", json={
        "robot_id": "TEST-GRD-DETAIL",
        "name": "Detail Bot",
    }, headers=headers)
    robot_uuid = create_resp.json()["id"]

    response = client.get(f"/api/v1/robots/{robot_uuid}", headers=headers)
    assert response.status_code == 200
    assert response.json()["robot_id"] == "TEST-GRD-DETAIL"


def test_duplicate_robot_id(client):
    """Creating a robot with duplicate robot_id should fail."""
    headers = _get_auth_headers(client)
    client.post("/api/v1/robots", json={
        "robot_id": "DUPE-BOT-01",
        "name": "Original Bot",
    }, headers=headers)
    response = client.post("/api/v1/robots", json={
        "robot_id": "DUPE-BOT-01",
        "name": "Duplicate Bot",
    }, headers=headers)
    assert response.status_code == 400


def test_robot_unauthorized(client):
    """Accessing robots without token should fail with 401."""
    response = client.get("/api/v1/robots")
    assert response.status_code == 401


def test_offline_robot_cannot_be_activated_and_telemetry_ingest(client):
    """Disconnected robots must reject ACTIVE transitions; telemetry updates metrics & mission area."""
    headers = _get_auth_headers(client)

    msn_resp = client.post("/api/v1/missions", json={
        "name": "Telemetry Sync Mission",
        "target_area": 100.0,
    }, headers=headers)
    mission_id = msn_resp.json()["id"]

    offline_resp = client.post("/api/v1/robots", json={
        "robot_id": "OFFLINE-BOT-01",
        "name": "Offline Bot",
        "status": "OFFLINE",
        "connection_status": "DISCONNECTED",
        "mission_id": mission_id,
    }, headers=headers)
    assert offline_resp.status_code == 201
    robot_uuid = offline_resp.json()["id"]

    # Trying to set DISCONNECTED robot to ACTIVE should fail with 400
    bad_resp = client.put(f"/api/v1/robots/{robot_uuid}", json={"status": "ACTIVE"}, headers=headers)
    assert bad_resp.status_code == 400

    # Telemetry connecting robot and reporting coverage should succeed & sync mission
    tel_resp = client.post(f"/api/v1/robots/{robot_uuid}/telemetry", json={
        "connection_status": "CONNECTED",
        "status": "ACTIVE",
        "x": 4.5,
        "y": 6.0,
        "battery": 76.0,
        "explored_area": 35.0,
        "signal_strength": -54.0,
        "speed": 1.8,
        "temperature": 37.1,
    }, headers=headers)
    assert tel_resp.status_code == 200
    tdata = tel_resp.json()
    assert tdata["status"] == "ACTIVE"
    assert tdata["explored_area"] == 35.0
    assert tdata["signal_strength"] == -54.0

    msn_detail = client.get(f"/api/v1/missions/{mission_id}", headers=headers).json()
    assert msn_detail["explored_area"] == 35.0
    assert msn_detail["explored_area_percent"] == 35.0
