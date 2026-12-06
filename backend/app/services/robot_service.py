from datetime import datetime, timezone
from uuid import UUID

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.domain import (
    Robot, RobotStatus, ConnectionStatus, Mission, Detection,
    Alert, AlertSeverity, AlertStatus, MissionEvent, RobotPoseHistory,
)
from app.services.settings_service import get_or_create_settings


def _as_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _apply_heartbeat_timeouts(db: Session) -> None:
    """If auto_offline_on_timeout is enabled, mark stale connected robots offline."""
    sys_cfg = get_or_create_settings(db)
    if not sys_cfg.auto_offline_on_timeout:
        return

    now = datetime.now(timezone.utc)
    timeout_sec = int(sys_cfg.robot_heartbeat_timeout_sec or 120)
    candidates = (
        db.query(Robot)
        .filter(
            Robot.status != RobotStatus.OFFLINE,
            Robot.connection_status != ConnectionStatus.DISCONNECTED,
        )
        .all()
    )
    changed = False
    for robot in candidates:
        seen = _as_utc(robot.last_seen)
        if seen and (now - seen).total_seconds() > timeout_sec:
            robot.status = RobotStatus.OFFLINE
            robot.connection_status = ConnectionStatus.DISCONNECTED
            robot.speed = 0.0 if robot.speed is not None else None
            robot.signal_strength = None
            changed = True
    if changed:
        db.commit()


def get_robots(db: Session, skip: int = 0, limit: int = 100) -> tuple:
    """Return paginated list of robots."""
    _apply_heartbeat_timeouts(db)
    total = db.query(Robot).count()
    robots = db.query(Robot).order_by(Robot.robot_id).offset(skip).limit(limit).all()
    return robots, total


def get_robot_by_id(db: Session, robot_id: UUID) -> Robot:
    """Fetch a single robot by its UUID primary key."""
    _apply_heartbeat_timeouts(db)
    robot = db.query(Robot).filter(Robot.id == robot_id).first()
    if not robot:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Robot {robot_id} not found",
        )
    return robot


def _parse_robot_status(raw_status: str) -> RobotStatus:
    try:
        return RobotStatus(raw_status)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid robot status: {raw_status}",
        )


def _parse_connection_status(raw_conn: str) -> ConnectionStatus:
    try:
        return ConnectionStatus(raw_conn)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid connection status: {raw_conn}",
        )


def create_robot(db: Session, **kwargs) -> Robot:
    """Register a new robot in the system."""
    existing = db.query(Robot).filter(Robot.robot_id == kwargs.get("robot_id")).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Robot with ID '{kwargs.get('robot_id')}' already exists",
        )

    robot_status = _parse_robot_status(kwargs.get("status", "IDLE"))
    conn_status = _parse_connection_status(kwargs.get("connection_status", "DISCONNECTED"))

    if robot_status == RobotStatus.OFFLINE:
        conn_status = ConnectionStatus.DISCONNECTED

    robot = Robot(
        robot_id=kwargs["robot_id"],
        name=kwargs["name"],
        robot_type=kwargs.get("robot_type") or "UGV",
        status=robot_status,
        battery=kwargs.get("battery", 100.0),
        connection_status=conn_status,
        x=kwargs.get("x", 0.0),
        y=kwargs.get("y", 0.0),
        z=kwargs.get("z", 0.0),
        explored_area=kwargs.get("explored_area", 0.0),
        signal_strength=kwargs.get("signal_strength"),
        speed=kwargs.get("speed"),
        temperature=kwargs.get("temperature"),
        current_task=kwargs.get("current_task"),
        mission_id=kwargs.get("mission_id"),
        last_seen=datetime.now(timezone.utc),
    )
    db.add(robot)
    db.commit()
    db.refresh(robot)
    return robot


def update_robot(db: Session, robot_id: UUID, **kwargs) -> Robot:
    """Update robot fields while enforcing status/connection consistency."""
    robot = get_robot_by_id(db, robot_id)

    new_status = _parse_robot_status(kwargs["status"]) if kwargs.get("status") is not None else robot.status
    new_conn = (
        _parse_connection_status(kwargs["connection_status"])
        if kwargs.get("connection_status") is not None
        else robot.connection_status
    )

    if new_status == RobotStatus.OFFLINE:
        if kwargs.get("connection_status") == ConnectionStatus.CONNECTED.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Robot cannot be OFFLINE while connection_status is CONNECTED",
            )
        new_conn = ConnectionStatus.DISCONNECTED
    elif new_conn == ConnectionStatus.DISCONNECTED and new_status in (
        RobotStatus.ACTIVE,
        RobotStatus.RETURNING,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot set disconnected robot to ACTIVE or RETURNING while hardware/simulator is offline",
        )

    for key, value in kwargs.items():
        if key in ("status", "connection_status"):
            continue
        if value is not None and hasattr(robot, key):
            setattr(robot, key, value)

    # Allow explicit clearing of mission_id when passed as None in kwargs
    if "mission_id" in kwargs:
        robot.mission_id = kwargs["mission_id"]

    robot.status = new_status
    robot.connection_status = new_conn
    if new_status == RobotStatus.OFFLINE:
        robot.speed = 0.0 if robot.speed is not None else None
        robot.signal_strength = None
    robot.last_seen = datetime.now(timezone.utc)

    db.commit()
    db.refresh(robot)
    return robot


def ingest_robot_telemetry(db: Session, robot_id: UUID, **kwargs) -> Robot:
    """Ingest live telemetry from simulator or field hardware and enforce system rules."""
    sys_cfg = get_or_create_settings(db)
    if not sys_cfg.telemetry_ingest_enabled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Telemetry ingestion is disabled in Simulation settings.",
        )

    robot = update_robot(db, robot_id, **kwargs)

    # Sync mission explored_area from assigned robots' explored_area sum when enabled
    if sys_cfg.sync_mission_coverage and robot.mission_id is not None and kwargs.get("explored_area") is not None:
        mission = db.query(Mission).filter(Mission.id == robot.mission_id).first()
        if mission:
            total_explored = sum(
                float(r.explored_area or 0.0)
                for r in db.query(Robot).filter(Robot.mission_id == mission.id).all()
            )
            mission.explored_area = max(float(mission.explored_area or 0.0), total_explored)
            db.commit()
            db.refresh(robot)

    # Generate battery threshold alerts if battery falls below configured thresholds
    if robot.battery is not None:
        crit_thresh = float(sys_cfg.battery_critical_threshold)
        warn_thresh = float(sys_cfg.battery_warning_threshold)
        if robot.battery <= crit_thresh or robot.battery <= warn_thresh:
            severity = AlertSeverity.CRITICAL if robot.battery <= crit_thresh else AlertSeverity.MEDIUM
            title = (
                f"Critical Battery on {robot.name}"
                if severity == AlertSeverity.CRITICAL
                else f"Low Battery on {robot.name}"
            )
            existing = (
                db.query(Alert)
                .filter(
                    Alert.robot_id == robot.id,
                    Alert.status == AlertStatus.ACTIVE,
                    Alert.title == title,
                )
                .first()
            )
            if not existing:
                db.add(
                    Alert(
                        mission_id=robot.mission_id,
                        robot_id=robot.id,
                        severity=severity,
                        title=title,
                        message=f"Battery level at {round(robot.battery)}% (threshold: {int(crit_thresh if severity == AlertSeverity.CRITICAL else warn_thresh)}%).",
                        status=AlertStatus.ACTIVE,
                    )
                )
                db.commit()

    return robot


def delete_robot(db: Session, robot_id: UUID) -> None:
    """Remove a robot from the system cleanly."""
    robot = get_robot_by_id(db, robot_id)
    db.query(RobotPoseHistory).filter(RobotPoseHistory.robot_id == robot_id).delete()
    db.query(Detection).filter(Detection.robot_id == robot_id).update({Detection.robot_id: None})
    db.query(Alert).filter(Alert.robot_id == robot_id).update({Alert.robot_id: None})
    db.query(MissionEvent).filter(MissionEvent.robot_id == robot_id).update({MissionEvent.robot_id: None})
    db.delete(robot)
    db.commit()
