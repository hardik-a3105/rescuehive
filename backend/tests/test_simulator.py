"""Tests for remote Gazebo + ROS 2 + YOLO simulator integration service and endpoints."""

import io
from datetime import datetime, timezone, timedelta
from unittest.mock import patch, AsyncMock, MagicMock
from PIL import Image

from app.services import simulator_service


def _register_and_login(client, email, password, role="ADMIN"):
    client.post(
        "/api/v1/auth/register",
        json={"name": "Sim Tester", "email": email, "password": password, "role": role},
    )
    resp = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


def _make_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(10, 140, 180))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def test_simulator_sync_dedup_trail_and_image(client):
    headers = _register_and_login(client, "sim_sync@rescuehive.dev", "pass12345")
    jpeg_bytes = _make_jpeg_bytes()
    now_iso = datetime.now(timezone.utc).isoformat()

    payload_json = {
        "state": "VICTIM DETECTED",
        "people_detected": 1,
        "detections": [
            {"confidence": 0.448, "class": "victim"},
            {"confidence": 0.261, "class": "victim"},
        ],
        "frames_processed": 182,
        "robot": {"x": -0.217, "y": -3.169, "yaw": 0.5},
        "front_obstacle_m": 1.62,
        "updated": now_iso,
    }

    def _mock_get(url, *args, **kwargs):
        resp = MagicMock()
        if url.endswith("/status.json"):
            resp.status_code = 200
            resp.json.return_value = payload_json
        elif url.endswith("/latest_detection.jpg"):
            resp.status_code = 200
            resp.content = jpeg_bytes
        else:
            resp.status_code = 404
        return resp

    # Reset runtime state cleanly
    simulator_service.runtime_state.last_processed_frame = None
    simulator_service.runtime_state.last_processed_updated = None
    simulator_service.runtime_state.latest_image_hash = None

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock, side_effect=_mock_get):
        sync_resp = client.post("/api/v1/simulator/sync", headers=headers)
        assert sync_resp.status_code == 200
        body = sync_resp.json()
        assert body["status"] == "CONNECTED"
        assert body["connected"] is True
        assert body["is_stale"] is False
        assert body["image_available"] is True
        assert len(body["trail"]) == 1
        assert len(body["obstacles"]) == 1
        assert body["telemetry"]["robot"]["x"] == -0.217

        # Second sync with same frame/pose must NOT create duplicate detections or trail points
        sync_resp_2 = client.post("/api/v1/simulator/sync", headers=headers)
        assert sync_resp_2.status_code == 200
        assert len(sync_resp_2.json()["trail"]) == 1

    # Verify detection persisted once with preserved evidence image
    det_resp = client.get("/api/v1/detections", headers=headers)
    assert det_resp.status_code == 200
    sim_dets = [d for d in det_resp.json()["detections"] if d["analysis_source"] == "GAZEBO_YOLO"]
    assert len(sim_dets) == 1
    assert sim_dets[0]["confidence"] == 0.448
    assert sim_dets[0]["status"] == "PENDING"
    assert sim_dets[0]["image_path"].startswith("/uploads/sim_evidence/")

    # Latest image endpoint serves valid JPEG
    img_resp = client.get("/api/v1/simulator/latest-image", headers=headers)
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"].startswith("image/jpeg")


def test_simulator_stale_and_offline_handling(client):
    headers = _register_and_login(client, "sim_stale@rescuehive.dev", "pass12345")
    old_iso = (datetime.now(timezone.utc) - timedelta(minutes=5)).isoformat()
    jpeg_bytes = _make_jpeg_bytes()

    stale_json = {
        "state": "SEARCHING",
        "people_detected": 0,
        "detections": [],
        "frames_processed": 205,
        "robot": {"x": 1.0, "y": 2.0, "yaw": 0.0},
        "front_obstacle_m": 2.4,
        "updated": old_iso,
    }

    def _mock_stale(url, *args, **kwargs):
        resp = MagicMock()
        if url.endswith("/status.json"):
            resp.status_code = 200
            resp.json.return_value = stale_json
        else:
            resp.status_code = 200
            resp.content = jpeg_bytes
        return resp

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock, side_effect=_mock_stale):
        res = client.post("/api/v1/simulator/sync", headers=headers)
        assert res.status_code == 200
        assert res.json()["status"] == "STALE"
        assert res.json()["is_stale"] is True

    # Simulate network failure -> status becomes RECONNECTING / OFFLINE cleanly
    simulator_service.runtime_state.last_fetch_at = None
    simulator_service.runtime_state.consecutive_failures = 2
    with patch("httpx.AsyncClient.get", new_callable=AsyncMock, side_effect=RuntimeError("Tailscale timeout")):
        err_res = client.post("/api/v1/simulator/sync", headers=headers)
        assert err_res.status_code == 200
        assert err_res.json()["connected"] is False
        assert err_res.json()["status"] == "OFFLINE"
        assert "Tailscale timeout" in err_res.json()["last_error"]
