"""
RescueHive — Remote Simulator Bridge Service
=============================================
Fetches, validates, and persists live telemetry and YOLO-annotated images from
an external robotics simulation HTTP bridge (e.g., Gazebo + ROS 2 + YOLO over Tailscale).
"""

import asyncio
import hashlib
import io
import logging
import math
import os
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional, Dict, Any

import httpx
from PIL import Image
from sqlalchemy.orm import Session

from app.core.config import settings as app_config
from app.models.domain import (
    Robot, RobotStatus, ConnectionStatus, Mission, MissionStatus,
    Detection, DetectionType, DetectionStatus,
    Alert, AlertSeverity, AlertStatus,
    RobotPoseHistory,
)
from app.schemas.simulator import (
    RemoteSimulatorPayload,
    SimulatorStatusResponse,
    TrailPoint,
    ObstaclePoint,
)
from app.services.settings_service import get_or_create_settings

logger = logging.getLogger("rescuehive.simulator")

SIM_TYPE_MAP = {
    "PERSON": DetectionType.PERSON,
    "VICTIM": DetectionType.PERSON,
    "HUMAN": DetectionType.PERSON,
    "SURVIVOR": DetectionType.PERSON,
    "FIRE": DetectionType.FIRE,
    "FLAME": DetectionType.FIRE,
    "SMOKE": DetectionType.FIRE,
    "GAS": DetectionType.GAS_CYLINDER,
    "GAS_CYLINDER": DetectionType.GAS_CYLINDER,
    "DEBRIS": DetectionType.DEBRIS,
    "RUBBLE": DetectionType.DEBRIS,
    "EXIT": DetectionType.EMERGENCY_EXIT,
    "EMERGENCY_EXIT": DetectionType.EMERGENCY_EXIT,
    "HELMET": DetectionType.HELMET,
    "BACKPACK": DetectionType.BACKPACK,
}


class SimulatorRuntimeState:
    """In-memory runtime tracker for remote simulator health, backoff, and image hash."""

    def __init__(self) -> None:
        self.lock = asyncio.Lock()
        self.status: str = "OFFLINE"
        self.connected: bool = False
        self.is_stale: bool = False
        self.stale_seconds: Optional[float] = None
        self.consecutive_failures: int = 0
        self.backoff_seconds: int = app_config.REMOTE_SIMULATOR_POLL_INTERVAL_SECONDS
        self.last_fetch_at: Optional[datetime] = None
        self.last_remote_updated: Optional[datetime] = None
        self.last_error: Optional[str] = None
        self.latest_telemetry: Optional[RemoteSimulatorPayload] = None
        self.latest_image_available: bool = False
        self.latest_image_hash: Optional[str] = None
        self.latest_image_updated_at: Optional[datetime] = None
        self.last_processed_frame: Optional[int] = None
        self.last_processed_updated: Optional[str] = None


runtime_state = SimulatorRuntimeState()


def _parse_remote_timestamp(raw_ts: Optional[str]) -> Optional[datetime]:
    if not raw_ts:
        return None
    try:
        dt = datetime.fromisoformat(raw_ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        return None


def _get_latest_image_path() -> str:
    upload_dir = os.path.abspath(app_config.UPLOAD_DIR)
    os.makedirs(upload_dir, exist_ok=True)
    return os.path.join(upload_dir, "sim_latest.jpg")


def _save_evidence_image(img_bytes: bytes) -> str:
    evidence_dir = os.path.join(os.path.abspath(app_config.UPLOAD_DIR), "sim_evidence")
    os.makedirs(evidence_dir, exist_ok=True)
    filename = f"sim_{uuid.uuid4().hex[:12]}.jpg"
    fs_path = os.path.join(evidence_dir, filename)
    with open(fs_path, "wb") as f:
        f.write(img_bytes)
    return f"/uploads/sim_evidence/{filename}"


def _write_latest_image_atomic(img_bytes: bytes) -> None:
    dest = _get_latest_image_path()
    tmp = f"{dest}.tmp"
    with open(tmp, "wb") as f:
        f.write(img_bytes)
    os.replace(tmp, dest)


def _validate_jpeg_bytes(content: bytes) -> bool:
    if not content:
        return False
    try:
        img = Image.open(io.BytesIO(content))
        img.verify()
        return True
    except Exception:
        return False


def _map_sim_detection_type(raw_class: str) -> DetectionType:
    key = (raw_class or "").strip().upper().replace(" ", "_")
    if key in SIM_TYPE_MAP:
        return SIM_TYPE_MAP[key]
    try:
        return DetectionType(key)
    except ValueError:
        return DetectionType.DEBRIS


def _compute_obstacle_point(x: float, y: float, yaw: Optional[float], dist_m: Optional[float]):
    if dist_m is None or dist_m <= 0.0 or dist_m > 20.0:
        return None, None
    heading = float(yaw or 0.0)
    ox = round(x + math.cos(heading) * dist_m, 3)
    oy = round(y + math.sin(heading) * dist_m, 3)
    return ox, oy


def _get_or_create_sim_robot(db: Session) -> Robot:
    robot_id_code = app_config.REMOTE_SIMULATOR_ROBOT_ID
    robot = db.query(Robot).filter(Robot.robot_id == robot_id_code).first()
    if robot is None:
        active_mission = (
            db.query(Mission)
            .filter(Mission.status == MissionStatus.ACTIVE)
            .order_by(Mission.created_at.desc())
            .first()
        )
        robot = Robot(
            robot_id=robot_id_code,
            name=app_config.REMOTE_SIMULATOR_ROBOT_NAME,
            robot_type="UGV",
            status=RobotStatus.IDLE,
            battery=None,
            connection_status=ConnectionStatus.DISCONNECTED,
            x=0.0,
            y=0.0,
            z=0.0,
            explored_area=0.0,
            current_task="Awaiting simulator telemetry",
            mission_id=active_mission.id if active_mission else None,
        )
        db.add(robot)
        db.commit()
        db.refresh(robot)
    return robot


def _mark_robot_offline_if_needed(db: Session) -> None:
    robot = db.query(Robot).filter(Robot.robot_id == app_config.REMOTE_SIMULATOR_ROBOT_ID).first()
    if robot and (robot.status != RobotStatus.OFFLINE or robot.connection_status != ConnectionStatus.DISCONNECTED):
        robot.status = RobotStatus.OFFLINE
        robot.connection_status = ConnectionStatus.DISCONNECTED
        robot.current_task = "Simulator connection lost"
        db.commit()


def _record_pose_history_if_changed(
    db: Session,
    robot: Robot,
    x: float,
    y: float,
    yaw: Optional[float],
    front_obstacle_m: Optional[float],
) -> None:
    last = (
        db.query(RobotPoseHistory)
        .filter(RobotPoseHistory.robot_id == robot.id)
        .order_by(RobotPoseHistory.recorded_at.desc())
        .first()
    )
    moved = True
    if last is not None:
        dist = math.hypot(x - last.x, y - last.y)
        yaw_diff = abs((yaw or 0.0) - (last.yaw or 0.0))
        obs_diff = abs((front_obstacle_m or 0.0) - (last.front_obstacle_m or 0.0))
        moved = dist >= 0.05 or yaw_diff >= 0.1 or obs_diff >= 0.1

    if moved:
        ox, oy = _compute_obstacle_point(x, y, yaw, front_obstacle_m)
        db.add(
            RobotPoseHistory(
                robot_id=robot.id,
                mission_id=robot.mission_id,
                x=x,
                y=y,
                yaw=yaw,
                front_obstacle_m=front_obstacle_m,
                obstacle_x=ox,
                obstacle_y=oy,
                recorded_at=datetime.now(timezone.utc),
            )
        )
        db.commit()


def _persist_yolo_detections(
    db: Session,
    robot: Robot,
    payload: RemoteSimulatorPayload,
    remote_dt: Optional[datetime],
    image_bytes: Optional[bytes],
) -> None:
    if not payload.detections:
        return

    # Skip if exact frame & timestamp were already processed
    existing_frame = (
        db.query(Detection)
        .filter(
            Detection.robot_id == robot.id,
            Detection.analysis_source == "GAZEBO_YOLO",
            Detection.source_frame == payload.frames_processed,
        )
        .first()
    )
    if existing_frame is not None:
        return

    # Group multiple detections of the same class in the same frame to avoid duplicates
    grouped: Dict[DetectionType, Dict[str, Any]] = {}
    for item in payload.detections:
        det_type = _map_sim_detection_type(item.class_name)
        prev = grouped.get(det_type)
        if prev is None:
            grouped[det_type] = {
                "raw_class": item.class_name,
                "max_conf": float(item.confidence),
                "count": 1,
            }
        else:
            prev["count"] += 1
            if float(item.confidence) > prev["max_conf"]:
                prev["max_conf"] = float(item.confidence)

    now = datetime.now(timezone.utc)
    recent_cutoff = now - timedelta(seconds=30)
    saved_evidence_url: Optional[str] = None

    for det_type, info in grouped.items():
        # Check for a recent detection of same type near current robot position (dedup window)
        recent = (
            db.query(Detection)
            .filter(
                Detection.robot_id == robot.id,
                Detection.analysis_source == "GAZEBO_YOLO",
                Detection.detection_type == det_type,
                Detection.status != DetectionStatus.DISMISSED,
                Detection.timestamp >= recent_cutoff,
            )
            .order_by(Detection.timestamp.desc())
            .first()
        )

        is_nearby = (
            recent is not None
            and recent.x is not None
            and recent.y is not None
            and math.hypot(robot.x - recent.x, robot.y - recent.y) < 0.75
        )

        desc = (
            f"YOLO detected {info['count']} {info['raw_class']} target(s) in Gazebo camera frame #{payload.frames_processed}."
        )
        if payload.front_obstacle_m is not None:
            desc += f" Front obstacle distance: {payload.front_obstacle_m:.2f}m."

        if is_nearby and recent is not None:
            recent.confidence = max(float(recent.confidence or 0.0), info["max_conf"])
            recent.source_frame = payload.frames_processed
            recent.source_timestamp = remote_dt or now
            recent.description = desc
            if image_bytes and not recent.image_path:
                if saved_evidence_url is None:
                    saved_evidence_url = _save_evidence_image(image_bytes)
                recent.image_path = saved_evidence_url
        else:
            if image_bytes and saved_evidence_url is None:
                saved_evidence_url = _save_evidence_image(image_bytes)
            db.add(
                Detection(
                    mission_id=robot.mission_id,
                    robot_id=robot.id,
                    detection_type=det_type,
                    confidence=info["max_conf"],
                    x=robot.x,
                    y=robot.y,
                    z=robot.z or 0.0,
                    image_path=saved_evidence_url,
                    status=DetectionStatus.PENDING,
                    timestamp=remote_dt or now,
                    description=desc,
                    evidence=f"Gazebo YOLO state: {payload.state}",
                    location_description=f"Gazebo Pose ({robot.x:.2f}m, {robot.y:.2f}m)",
                    analysis_source="GAZEBO_YOLO",
                    model_name="YOLO",
                    review_priority="HIGH" if det_type == DetectionType.PERSON else "MEDIUM",
                    source_timestamp=remote_dt or now,
                    source_frame=payload.frames_processed,
                )
            )

        # Create/deduplicate victim alert if person detected
        if det_type == DetectionType.PERSON:
            existing_alert = (
                db.query(Alert)
                .filter(
                    Alert.robot_id == robot.id,
                    Alert.status == AlertStatus.ACTIVE,
                    Alert.title == f"Victim detected by {robot.name}",
                )
                .first()
            )
            if existing_alert is None:
                db.add(
                    Alert(
                        mission_id=robot.mission_id,
                        robot_id=robot.id,
                        severity=AlertSeverity.HIGH,
                        title=f"Victim detected by {robot.name}",
                        message=f"YOLO confidence {round(info['max_conf'] * 100)}% near ({robot.x:.2f}m, {robot.y:.2f}m).",
                        status=AlertStatus.ACTIVE,
                    )
                )

    db.commit()


async def sync_remote_simulator_once(db: Session) -> SimulatorStatusResponse:
    """
    Fetch /status.json and /latest_detection.jpg from the configured remote simulator,
    validate payloads, persist robot pose/trail/detections without duplicates, and update health state.
    """
    async with runtime_state.lock:
        sys_cfg = get_or_create_settings(db)
        base_url = (sys_cfg.simulator_bridge_url or app_config.REMOTE_SIMULATOR_BASE_URL).strip().rstrip("/")
        poll_interval = int(sys_cfg.simulator_poll_interval_sec or app_config.REMOTE_SIMULATOR_POLL_INTERVAL_SECONDS)
        stale_timeout = int(sys_cfg.simulator_stale_timeout_sec or app_config.REMOTE_SIMULATOR_STALE_SECONDS)
        adapter = sys_cfg.simulator_adapter

        if adapter == "DISABLED" or not sys_cfg.simulator_sync_enabled:
            runtime_state.status = "DISABLED"
            runtime_state.connected = False
            runtime_state.is_stale = False
            runtime_state.last_error = None
            return build_simulator_status_response(db)

        if not sys_cfg.telemetry_ingest_enabled:
            runtime_state.status = "DISABLED"
            runtime_state.connected = False
            runtime_state.last_error = "Telemetry ingestion is disabled in Simulation settings."
            return build_simulator_status_response(db)

        timeout_sec = float(app_config.REMOTE_SIMULATOR_TIMEOUT_SECONDS)
        now = datetime.now(timezone.utc)

        try:
            async with httpx.AsyncClient(timeout=timeout_sec) as client:
                status_resp = await client.get(f"{base_url}/status.json")
                if status_resp.status_code != 200:
                    raise RuntimeError(f"Remote /status.json returned HTTP {status_resp.status_code}")

                payload = RemoteSimulatorPayload(**status_resp.json())

                # Determine whether frame or timestamp changed before downloading image again
                frame_changed = (
                    runtime_state.last_processed_frame != payload.frames_processed
                    or runtime_state.last_processed_updated != payload.updated
                    or not runtime_state.latest_image_available
                )

                fetched_img_bytes: Optional[bytes] = None
                if frame_changed:
                    try:
                        img_resp = await client.get(f"{base_url}/latest_detection.jpg")
                        if img_resp.status_code == 200 and _validate_jpeg_bytes(img_resp.content):
                            fetched_img_bytes = img_resp.content
                            img_hash = hashlib.sha256(fetched_img_bytes).hexdigest()
                            if img_hash != runtime_state.latest_image_hash or not os.path.exists(_get_latest_image_path()):
                                _write_latest_image_atomic(fetched_img_bytes)
                                runtime_state.latest_image_hash = img_hash
                                runtime_state.latest_image_updated_at = now
                            runtime_state.latest_image_available = True
                    except Exception as img_exc:
                        logger.warning("Failed fetching remote /latest_detection.jpg: %s", img_exc)

            remote_dt = _parse_remote_timestamp(payload.updated)
            stale_age = (now - remote_dt).total_seconds() if remote_dt else 0.0
            is_stale = remote_dt is not None and stale_age > stale_timeout

            robot = _get_or_create_sim_robot(db)
            robot.x = round(float(payload.robot.x), 3)
            robot.y = round(float(payload.robot.y), 3)
            robot.yaw = round(float(payload.robot.yaw or 0.0), 4)
            robot.front_obstacle_m = (
                round(float(payload.front_obstacle_m), 3)
                if payload.front_obstacle_m is not None
                else None
            )
            robot.sim_state = payload.state
            robot.frames_processed = payload.frames_processed
            robot.current_task = f"{payload.state} (Frame #{payload.frames_processed})"
            robot.status = RobotStatus.ACTIVE
            robot.connection_status = ConnectionStatus.WEAK if is_stale else ConnectionStatus.CONNECTED
            robot.last_seen = remote_dt or now
            db.commit()
            db.refresh(robot)

            _record_pose_history_if_changed(
                db=db,
                robot=robot,
                x=robot.x,
                y=robot.y,
                yaw=robot.yaw,
                front_obstacle_m=robot.front_obstacle_m,
            )

            # Reuse saved latest JPEG on disk for evidence if frame had no fresh download
            evidence_bytes = fetched_img_bytes
            if evidence_bytes is None and payload.detections and os.path.exists(_get_latest_image_path()):
                try:
                    with open(_get_latest_image_path(), "rb") as f:
                        evidence_bytes = f.read()
                except OSError:
                    evidence_bytes = None

            _persist_yolo_detections(
                db=db,
                robot=robot,
                payload=payload,
                remote_dt=remote_dt,
                image_bytes=evidence_bytes,
            )

            runtime_state.consecutive_failures = 0
            runtime_state.backoff_seconds = poll_interval
            runtime_state.last_fetch_at = now
            runtime_state.last_remote_updated = remote_dt
            runtime_state.latest_telemetry = payload
            runtime_state.is_stale = is_stale
            runtime_state.stale_seconds = round(stale_age, 1) if remote_dt else None
            runtime_state.connected = True
            runtime_state.status = "STALE" if is_stale else "CONNECTED"
            runtime_state.last_error = (
                f"Remote telemetry is {int(stale_age)}s old (timeout: {stale_timeout}s)."
                if is_stale
                else None
            )
            runtime_state.last_processed_frame = payload.frames_processed
            runtime_state.last_processed_updated = payload.updated

        except Exception as exc:
            runtime_state.consecutive_failures += 1
            runtime_state.backoff_seconds = min(30, poll_interval * (2 ** min(runtime_state.consecutive_failures - 1, 3)))
            err_msg = str(exc).strip()
            runtime_state.last_error = f"{type(exc).__name__}: {err_msg}" if err_msg else f"{type(exc).__name__} reaching {base_url}"

            offline_after = (
                runtime_state.last_fetch_at is None
                or (now - runtime_state.last_fetch_at).total_seconds() > stale_timeout
            )
            if offline_after:
                runtime_state.connected = False
                runtime_state.is_stale = True
                runtime_state.status = "OFFLINE" if runtime_state.consecutive_failures >= 3 else "RECONNECTING"
                _mark_robot_offline_if_needed(db)
            else:
                runtime_state.connected = True
                runtime_state.is_stale = True
                runtime_state.status = "RECONNECTING"

            logger.debug("Remote simulator sync failed (%s): %s", base_url, exc)

        return build_simulator_status_response(db)


def build_simulator_status_response(db: Session) -> SimulatorStatusResponse:
    """Assemble current simulator status, latest telemetry, trail, and obstacles from DB + runtime."""
    sys_cfg = get_or_create_settings(db)
    base_url = (sys_cfg.simulator_bridge_url or app_config.REMOTE_SIMULATOR_BASE_URL).strip().rstrip("/")
    poll_interval = int(sys_cfg.simulator_poll_interval_sec or app_config.REMOTE_SIMULATOR_POLL_INTERVAL_SECONDS)
    stale_timeout = int(sys_cfg.simulator_stale_timeout_sec or app_config.REMOTE_SIMULATOR_STALE_SECONDS)

    robot = db.query(Robot).filter(Robot.robot_id == app_config.REMOTE_SIMULATOR_ROBOT_ID).first()

    trail_points = []
    obstacle_points = []
    if robot is not None:
        history = (
            db.query(RobotPoseHistory)
            .filter(RobotPoseHistory.robot_id == robot.id)
            .order_by(RobotPoseHistory.recorded_at.desc())
            .limit(200)
            .all()
        )
        history.reverse()
        for pt in history:
            trail_points.append(
                TrailPoint(
                    x=pt.x,
                    y=pt.y,
                    yaw=pt.yaw,
                    front_obstacle_m=pt.front_obstacle_m,
                    obstacle_x=pt.obstacle_x,
                    obstacle_y=pt.obstacle_y,
                    recorded_at=pt.recorded_at,
                )
            )
            if pt.obstacle_x is not None and pt.obstacle_y is not None and pt.front_obstacle_m is not None:
                obstacle_points.append(
                    ObstaclePoint(
                        x=pt.obstacle_x,
                        y=pt.obstacle_y,
                        distance_m=pt.front_obstacle_m,
                        recorded_at=pt.recorded_at,
                    )
                )

    img_exists = os.path.exists(_get_latest_image_path())

    return SimulatorStatusResponse(
        status=runtime_state.status,
        connected=runtime_state.connected,
        is_stale=runtime_state.is_stale,
        stale_seconds=runtime_state.stale_seconds,
        adapter=sys_cfg.simulator_adapter,
        base_url=base_url,
        poll_interval_sec=poll_interval,
        stale_timeout_sec=stale_timeout,
        sync_enabled=sys_cfg.simulator_sync_enabled,
        consecutive_failures=runtime_state.consecutive_failures,
        backoff_seconds=runtime_state.backoff_seconds,
        last_fetch_at=runtime_state.last_fetch_at,
        last_remote_updated=runtime_state.last_remote_updated,
        last_error=runtime_state.last_error,
        robot_uuid=robot.id if robot else None,
        robot_id=app_config.REMOTE_SIMULATOR_ROBOT_ID,
        robot_name=robot.name if robot else app_config.REMOTE_SIMULATOR_ROBOT_NAME,
        telemetry=runtime_state.latest_telemetry,
        image_available=runtime_state.latest_image_available and img_exists,
        image_hash=runtime_state.latest_image_hash,
        image_updated_at=runtime_state.latest_image_updated_at,
        trail=trail_points,
        obstacles=obstacle_points[-60:],
    )


def get_latest_simulator_image_path() -> Optional[str]:
    path = _get_latest_image_path()
    return path if os.path.exists(path) else None


async def simulator_background_loop(session_factory) -> None:
    """Continuous background polling loop with exponential backoff on connection errors."""
    logger.info("Starting remote simulator polling loop")
    while True:
        sleep_sec = app_config.REMOTE_SIMULATOR_POLL_INTERVAL_SECONDS
        try:
            db = session_factory()
            try:
                status_res = await sync_remote_simulator_once(db)
                sleep_sec = (
                    status_res.backoff_seconds
                    if not status_res.connected
                    else status_res.poll_interval_sec
                )
            finally:
                db.close()
        except asyncio.CancelledError:
            logger.info("Stopping remote simulator polling loop")
            raise
        except Exception as exc:
            logger.warning("Unexpected simulator background loop error: %s", exc)
            sleep_sec = 5

        await asyncio.sleep(max(1, sleep_sec))
