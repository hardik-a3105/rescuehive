from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.domain import (
    Mission, MissionStatus,
    Robot, RobotStatus, ConnectionStatus,
    Detection, DetectionType, DetectionStatus,
    Alert, AlertStatus,
)
from app.schemas.dashboard import DashboardSummary
from app.services.mission_service import compute_mission_duration, compute_explored_area_percent


def get_dashboard_summary(db: Session, mission_id: Optional[UUID] = None) -> DashboardSummary:
    """
    Aggregate mission intelligence data for the command center dashboard.
    """
    # Active or requested mission
    target_mission = None
    if mission_id is not None:
        target_mission = db.query(Mission).filter(Mission.id == mission_id).first()
    if target_mission is None:
        target_mission = (
            db.query(Mission)
            .filter(Mission.status == MissionStatus.ACTIVE)
            .order_by(Mission.created_at.desc())
            .first()
        )
    if target_mission is None:
        target_mission = (
            db.query(Mission)
            .filter(Mission.status == MissionStatus.PAUSED)
            .order_by(Mission.created_at.desc())
            .first()
        )

    # Robot counts: consistent between connection_status and operational status
    total_robots = db.query(Robot).count()
    online_robots = (
        db.query(Robot)
        .filter(
            Robot.connection_status != ConnectionStatus.DISCONNECTED,
            Robot.status != RobotStatus.OFFLINE,
        )
        .count()
    )
    active_robots = (
        db.query(Robot)
        .filter(
            Robot.connection_status != ConnectionStatus.DISCONNECTED,
            Robot.status == RobotStatus.ACTIVE,
        )
        .count()
    )
    offline_robots = max(0, total_robots - online_robots)

    # Detection counts
    total_detections = db.query(Detection).count()
    pending_detections = db.query(Detection).filter(Detection.status == DetectionStatus.PENDING).count()

    # Victim count (PERSON type, CONFIRMED or PENDING)
    victim_count = (
        db.query(Detection)
        .filter(
            Detection.detection_type == DetectionType.PERSON,
            Detection.status.in_([DetectionStatus.CONFIRMED, DetectionStatus.PENDING]),
        )
        .count()
    )

    # Hazard count (FIRE, GAS_CYLINDER, DEBRIS — CONFIRMED or PENDING)
    hazard_types = [DetectionType.FIRE, DetectionType.GAS_CYLINDER, DetectionType.DEBRIS]
    hazard_count = (
        db.query(Detection)
        .filter(
            Detection.detection_type.in_(hazard_types),
            Detection.status.in_([DetectionStatus.CONFIRMED, DetectionStatus.PENDING]),
        )
        .count()
    )

    # Active alerts
    active_alerts = db.query(Alert).filter(Alert.status == AlertStatus.ACTIVE).count()

    # Total missions
    total_missions = db.query(Mission).count()

    # Explored area, target area & duration from selected/active mission
    explored_area = 0.0
    target_area = 0.0
    explored_area_percent = 0.0
    mission_duration = None
    active_mission_name = None
    active_mission_id = None
    active_mission_status = None
    assigned_robots_count = 0

    if target_mission:
        active_mission_name = target_mission.name
        active_mission_id = str(target_mission.id)
        active_mission_status = target_mission.status.value
        explored_area = float(target_mission.explored_area or 0.0)
        target_area = float(target_mission.target_area or 100.0)
        explored_area_percent = compute_explored_area_percent(explored_area, target_area)
        mission_duration = round(compute_mission_duration(target_mission), 2)
        assigned_robots_count = target_mission.robots.count()

    return DashboardSummary(
        active_mission=active_mission_name,
        active_mission_id=active_mission_id,
        active_mission_status=active_mission_status,
        active_robots=active_robots,
        online_robots=online_robots,
        offline_robots=offline_robots,
        total_robots=total_robots,
        explored_area=explored_area,
        target_area=target_area,
        explored_area_percent=explored_area_percent,
        victim_count=victim_count,
        hazard_count=hazard_count,
        active_alerts=active_alerts,
        mission_duration=mission_duration,
        total_detections=total_detections,
        pending_detections=pending_detections,
        total_missions=total_missions,
        assigned_robots_count=assigned_robots_count,
    )
