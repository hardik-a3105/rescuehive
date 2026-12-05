from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.models.domain import Mission, MissionStatus, MissionEvent, Robot, Detection, Alert


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def compute_mission_duration(mission: Mission, now: Optional[datetime] = None) -> float:
    """Compute consistent elapsed mission duration in seconds."""
    if now is None:
        now = datetime.now(timezone.utc)

    if mission.status == MissionStatus.PLANNED:
        return 0.0

    base_duration = float(mission.duration or 0.0)
    if mission.status != MissionStatus.ACTIVE:
        return max(0.0, base_duration)

    resumed_at = _ensure_utc(mission.last_resumed_at)
    started_at = _ensure_utc(mission.started_at)

    if resumed_at is not None:
        return max(0.0, base_duration + (now - resumed_at).total_seconds())
    if base_duration > 0:
        return base_duration
    if started_at is not None:
        return max(0.0, (now - started_at).total_seconds())
    return 0.0


def compute_explored_area_percent(explored_area: Optional[float], target_area: Optional[float]) -> float:
    """Compute bounded exploration percentage from explored and target area."""
    explored = float(explored_area or 0.0)
    target = float(target_area or 0.0)
    if target <= 0:
        return 0.0
    pct = (explored / target) * 100.0
    return round(min(100.0, max(0.0, pct)), 1)


def serialize_mission(mission: Mission) -> dict:
    """Serialize a Mission ORM object with real computed duration, percentage, and assigned robots."""
    explored = float(mission.explored_area or 0.0)
    target = float(mission.target_area or 100.0)
    assigned = [
        {
            "id": r.id,
            "robot_id": r.robot_id,
            "name": r.name,
            "status": r.status.value,
            "connection_status": r.connection_status.value,
        }
        for r in mission.robots.order_by(Robot.robot_id).all()
    ]
    return {
        "id": mission.id,
        "name": mission.name,
        "description": mission.description,
        "status": mission.status.value,
        "started_at": mission.started_at,
        "last_resumed_at": mission.last_resumed_at,
        "ended_at": mission.ended_at,
        "duration": round(compute_mission_duration(mission), 2),
        "explored_area": explored,
        "target_area": target,
        "explored_area_percent": compute_explored_area_percent(explored, target),
        "assigned_robots": assigned,
        "created_by": mission.created_by,
        "created_at": mission.created_at,
    }


def get_missions(db: Session, skip: int = 0, limit: int = 100) -> tuple:
    """Return paginated list of missions."""
    total = db.query(Mission).count()
    missions = db.query(Mission).order_by(Mission.created_at.desc()).offset(skip).limit(limit).all()
    return [serialize_mission(m) for m in missions], total


def get_mission_by_id(db: Session, mission_id: UUID) -> Mission:
    """Fetch a single mission by its ID."""
    mission = db.query(Mission).filter(Mission.id == mission_id).first()
    if not mission:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Mission {mission_id} not found",
        )
    return mission


def create_mission(
    db: Session,
    name: str,
    description: Optional[str],
    created_by: Optional[UUID],
    target_area: Optional[float] = 100.0,
) -> dict:
    """Create a new mission in PLANNED status."""
    mission = Mission(
        name=name,
        description=description,
        status=MissionStatus.PLANNED,
        duration=0.0,
        explored_area=0.0,
        target_area=target_area or 100.0,
        created_by=created_by,
    )
    db.add(mission)
    db.commit()
    db.refresh(mission)

    # Log creation event
    _log_event(db, mission.id, None, "MISSION_CREATED", f"Mission '{name}' created")
    return serialize_mission(mission)


def update_mission(db: Session, mission_id: UUID, **kwargs) -> dict:
    """Update mission fields."""
    mission = get_mission_by_id(db, mission_id)
    for key, value in kwargs.items():
        if value is not None and hasattr(mission, key):
            if key == "status":
                try:
                    value = MissionStatus(value)
                except ValueError:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Invalid status: {value}",
                    )
            setattr(mission, key, value)
    db.commit()
    db.refresh(mission)
    return serialize_mission(mission)


def delete_mission(db: Session, mission_id: UUID) -> None:
    """Delete a mission and safely clean up / detach related records."""
    mission = get_mission_by_id(db, mission_id)
    db.query(Robot).filter(Robot.mission_id == mission_id).update({Robot.mission_id: None})
    db.query(Detection).filter(Detection.mission_id == mission_id).update({Detection.mission_id: None})
    db.query(Alert).filter(Alert.mission_id == mission_id).update({Alert.mission_id: None})
    db.query(MissionEvent).filter(MissionEvent.mission_id == mission_id).delete()
    db.delete(mission)
    db.commit()


def start_mission(db: Session, mission_id: UUID) -> dict:
    """Transition mission to ACTIVE status."""
    mission = get_mission_by_id(db, mission_id)
    if mission.status not in (MissionStatus.PLANNED, MissionStatus.PAUSED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot start mission in '{mission.status.value}' state",
        )
    now = datetime.now(timezone.utc)
    if mission.status == MissionStatus.PLANNED:
        mission.started_at = now
        mission.duration = 0.0
    mission.last_resumed_at = now
    mission.status = MissionStatus.ACTIVE
    db.commit()
    db.refresh(mission)
    _log_event(db, mission.id, None, "MISSION_STARTED", f"Mission '{mission.name}' started")
    return serialize_mission(mission)


def pause_mission(db: Session, mission_id: UUID) -> dict:
    """Pause an active mission and accumulate active elapsed duration."""
    mission = get_mission_by_id(db, mission_id)
    if mission.status != MissionStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot pause mission in '{mission.status.value}' state",
        )
    now = datetime.now(timezone.utc)
    mission.duration = compute_mission_duration(mission, now=now)
    mission.last_resumed_at = None
    mission.status = MissionStatus.PAUSED
    db.commit()
    db.refresh(mission)
    _log_event(db, mission.id, None, "MISSION_PAUSED", f"Mission '{mission.name}' paused")
    return serialize_mission(mission)


def resume_mission(db: Session, mission_id: UUID) -> dict:
    """Resume a paused mission."""
    mission = get_mission_by_id(db, mission_id)
    if mission.status != MissionStatus.PAUSED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot resume mission in '{mission.status.value}' state",
        )
    mission.last_resumed_at = datetime.now(timezone.utc)
    mission.status = MissionStatus.ACTIVE
    db.commit()
    db.refresh(mission)
    _log_event(db, mission.id, None, "MISSION_RESUMED", f"Mission '{mission.name}' resumed")
    return serialize_mission(mission)


def stop_mission(db: Session, mission_id: UUID) -> dict:
    """Stop / complete a mission and finalize accumulated duration."""
    mission = get_mission_by_id(db, mission_id)
    if mission.status not in (MissionStatus.ACTIVE, MissionStatus.PAUSED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot stop mission in '{mission.status.value}' state",
        )
    now = datetime.now(timezone.utc)
    if mission.status == MissionStatus.ACTIVE:
        mission.duration = compute_mission_duration(mission, now=now)
    mission.last_resumed_at = None
    mission.status = MissionStatus.COMPLETED
    mission.ended_at = now
    db.commit()
    db.refresh(mission)
    _log_event(db, mission.id, None, "MISSION_STOPPED", f"Mission '{mission.name}' completed")
    return serialize_mission(mission)


def _log_event(db: Session, mission_id: UUID, robot_id: Optional[UUID], event_type: str, message: str):
    """Internal helper to log a mission event."""
    event = MissionEvent(
        mission_id=mission_id,
        robot_id=robot_id,
        event_type=event_type,
        message=message,
    )
    db.add(event)
    db.commit()
