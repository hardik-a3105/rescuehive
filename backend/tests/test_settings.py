"""Tests for system settings, RBAC permissions, validation, and runtime effects."""


def _register_and_login(client, email, password, role):
    client.post(
        "/api/v1/auth/register",
        json={"name": role.title(), "email": email, "password": password, "role": role},
    )
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def test_settings_rbac_and_persistence(client):
    op_headers = _register_and_login(client, "op_cfg@rescuehive.dev", "pass12345", "FIELD_OPERATOR")
    cmd_headers = _register_and_login(client, "cmd_cfg@rescuehive.dev", "pass12345", "INCIDENT_COMMANDER")
    admin_headers = _register_and_login(client, "adm_cfg@rescuehive.dev", "pass12345", "ADMIN")

    # All authenticated roles can read settings
    res = client.get("/api/v1/settings", headers=op_headers)
    assert res.status_code == 200
    assert res.json()["simulator_adapter"] == "REST_BRIDGE"

    # Field Operator cannot update operational or AI settings
    res = client.patch(
        "/api/v1/settings",
        json={"battery_warning_threshold": 35},
        headers=op_headers,
    )
    assert res.status_code == 403

    # Incident Commander can update robot/telemetry settings
    res = client.patch(
        "/api/v1/settings",
        json={
            "battery_warning_threshold": 35,
            "battery_critical_threshold": 15,
            "robot_heartbeat_timeout_sec": 90,
            "telemetry_ingest_enabled": True,
        },
        headers=cmd_headers,
    )
    assert res.status_code == 200
    assert res.json()["battery_warning_threshold"] == 35
    assert res.json()["robot_heartbeat_timeout_sec"] == 90

    # Incident Commander cannot update admin-only AI or simulator adapter settings
    res = client.patch(
        "/api/v1/settings",
        json={"ollama_vision_model": "llava:7b"},
        headers=cmd_headers,
    )
    assert res.status_code == 403

    # Admin can update AI & simulator adapter settings (simulator-agnostic)
    res = client.patch(
        "/api/v1/settings",
        json={
            "simulator_adapter": "ROS2_GAZEBO",
            "simulator_bridge_url": "ws://localhost:9090",
            "ollama_vision_model": "gemma3:4b",
            "ai_min_confidence": 0.45,
        },
        headers=admin_headers,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["simulator_adapter"] == "ROS2_GAZEBO"
    assert data["simulator_bridge_url"] == "ws://localhost:9090"
    assert data["ai_min_confidence"] == 0.45

    # Invalid battery threshold order rejected (critical >= warning)
    bad_res = client.patch(
        "/api/v1/settings",
        json={"battery_warning_threshold": 20, "battery_critical_threshold": 25},
        headers=admin_headers,
    )
    assert bad_res.status_code == 400


def test_telemetry_ingest_respects_settings_and_battery_alerts(client):
    admin_headers = _register_and_login(client, "adm_cfg2@rescuehive.dev", "pass12345", "ADMIN")

    robot_res = client.post(
        "/api/v1/robots",
        json={
            "robot_id": "CFG-BOT-1",
            "name": "Config Bot",
            "status": "IDLE",
            "connection_status": "CONNECTED",
            "battery": 80,
        },
        headers=admin_headers,
    )
    assert robot_res.status_code == 201
    robot_uuid = robot_res.json()["id"]

    # Disable telemetry ingest -> telemetry endpoint rejects with 403
    client.patch(
        "/api/v1/settings",
        json={"telemetry_ingest_enabled": False},
        headers=admin_headers,
    )
    blocked = client.post(
        f"/api/v1/robots/{robot_uuid}/telemetry",
        json={"battery": 50},
        headers=admin_headers,
    )
    assert blocked.status_code == 403

    # Re-enable telemetry ingest and report battery below critical threshold -> alert generated
    client.patch(
        "/api/v1/settings",
        json={
            "telemetry_ingest_enabled": True,
            "battery_warning_threshold": 30,
            "battery_critical_threshold": 15,
        },
        headers=admin_headers,
    )
    ok_res = client.post(
        f"/api/v1/robots/{robot_uuid}/telemetry",
        json={"battery": 10},
        headers=admin_headers,
    )
    assert ok_res.status_code == 200

    alerts_res = client.get("/api/v1/alerts", headers=admin_headers)
    assert alerts_res.status_code == 200
    assert any("Critical Battery on Config Bot" in a["title"] for a in alerts_res.json()["alerts"])


def test_system_health_endpoint(client):
    headers = _register_and_login(client, "health_cfg@rescuehive.dev", "pass12345", "FIELD_OPERATOR")
    res = client.get("/api/v1/settings/health", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert body["api_status"] == "ok"
    assert body["database_status"] == "healthy"
    assert body["upload_dir_writable"] is True
