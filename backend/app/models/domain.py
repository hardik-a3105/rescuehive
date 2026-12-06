import enum
import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Column, String, Text, Float, Integer, DateTime, Enum, ForeignKey, Boolean
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship

from app.db.base import Base


# ─── Enums ───────────────────────────────────────────────────────────
class UserRole(str, enum.Enum):
    FIELD_OPERATOR = "FIELD_OPERATOR"
    INCIDENT_COMMANDER = "INCIDENT_COMMANDER"
    ADMIN = "ADMIN"


class MissionStatus(str, enum.Enum):
    PLANNED = "PLANNED"
    ACTIVE = "ACTIVE"
    PAUSED = "PAUSED"
    COMPLETED = "COMPLETED"
    ABORTED = "ABORTED"


class RobotStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    IDLE = "IDLE"
    RETURNING = "RETURNING"
    OFFLINE = "OFFLINE"
    ERROR = "ERROR"


class ConnectionStatus(str, enum.Enum):
    CONNECTED = "CONNECTED"
    DISCONNECTED = "DISCONNECTED"
    WEAK = "WEAK"


class DetectionType(str, enum.Enum):
    PERSON = "PERSON"
    FIRE = "FIRE"
    GAS_CYLINDER = "GAS_CYLINDER"
    HELMET = "HELMET"
    DEBRIS = "DEBRIS"
    EMERGENCY_EXIT = "EMERGENCY_EXIT"
    BACKPACK = "BACKPACK"


class DetectionStatus(str, enum.Enum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    DISMISSED = "DISMISSED"


class AlertSeverity(str, enum.Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class AlertStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    RESOLVED = "RESOLVED"


# ─── Utility ─────────────────────────────────────────────────────────
def _utcnow():
    return datetime.now(timezone.utc)


def _new_uuid():
    return uuid.uuid4()


# ─── User Model ──────────────────────────────────────────────────────
class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), nullable=False, default=UserRole.FIELD_OPERATOR)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    # Relationships
    created_missions = relationship("Mission", back_populates="creator", lazy="dynamic")

    def __repr__(self):
        return f"<User {self.email} ({self.role.value})>"


# ─── Mission Model ───────────────────────────────────────────────────
class Mission(Base):
    __tablename__ = "missions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    status = Column(Enum(MissionStatus), nullable=False, default=MissionStatus.PLANNED)
    started_at = Column(DateTime(timezone=True), nullable=True)
    last_resumed_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    duration = Column(Float, nullable=True, default=0.0, doc="Accumulated duration in seconds")
    explored_area = Column(Float, nullable=True, default=0.0, doc="Explored area in sq meters")
    target_area = Column(Float, nullable=True, default=100.0, doc="Target exploration area in sq meters")
    created_by = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    # Relationships
    creator = relationship("User", back_populates="created_missions")
    robots = relationship("Robot", back_populates="mission", lazy="dynamic")
    detections = relationship("Detection", back_populates="mission", lazy="dynamic")
    alerts = relationship("Alert", back_populates="mission", lazy="dynamic")
    events = relationship("MissionEvent", back_populates="mission", lazy="dynamic")

    def __repr__(self):
        return f"<Mission {self.name} ({self.status.value})>"


# ─── Robot Model ─────────────────────────────────────────────────────
class Robot(Base):
    __tablename__ = "robots"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    robot_id = Column(String(50), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)
    robot_type = Column(String(50), nullable=True, default="UGV")
    status = Column(Enum(RobotStatus), nullable=False, default=RobotStatus.IDLE)
    battery = Column(Float, nullable=True, default=100.0)
    connection_status = Column(
        Enum(ConnectionStatus), nullable=False, default=ConnectionStatus.DISCONNECTED
    )
    x = Column(Float, nullable=True, default=0.0)
    y = Column(Float, nullable=True, default=0.0)
    z = Column(Float, nullable=True, default=0.0)
    yaw = Column(Float, nullable=True)
    front_obstacle_m = Column(Float, nullable=True)
    sim_state = Column(String(100), nullable=True)
    frames_processed = Column(Integer, nullable=True)
    explored_area = Column(Float, nullable=True, default=0.0)
    signal_strength = Column(Float, nullable=True)
    speed = Column(Float, nullable=True)
    temperature = Column(Float, nullable=True)
    current_task = Column(String(500), nullable=True)
    last_seen = Column(DateTime(timezone=True), nullable=True)
    mission_id = Column(UUID(as_uuid=True), ForeignKey("missions.id"), nullable=True)

    # Relationships
    mission = relationship("Mission", back_populates="robots")
    detections = relationship("Detection", back_populates="robot", lazy="dynamic")
    alerts = relationship("Alert", back_populates="robot", lazy="dynamic")
    events = relationship("MissionEvent", back_populates="robot", lazy="dynamic")

    def __repr__(self):
        return f"<Robot {self.robot_id} ({self.status.value})>"


# ─── Detection Model ─────────────────────────────────────────────────
class Detection(Base):
    __tablename__ = "detections"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    mission_id = Column(UUID(as_uuid=True), ForeignKey("missions.id"), nullable=True)
    robot_id = Column(UUID(as_uuid=True), ForeignKey("robots.id"), nullable=True)
    detection_type = Column(Enum(DetectionType), nullable=False)
    confidence = Column(Float, nullable=False, default=0.0)
    x = Column(Float, nullable=True)
    y = Column(Float, nullable=True)
    z = Column(Float, nullable=True)
    image_path = Column(String(500), nullable=True)
    status = Column(Enum(DetectionStatus), nullable=False, default=DetectionStatus.PENDING)
    timestamp = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    # Phase 4A: Vision LLM Analysis Metadata
    description = Column(Text, nullable=True)
    evidence = Column(Text, nullable=True)
    location_description = Column(String(255), nullable=True)
    analysis_source = Column(String(100), nullable=True, default="ROBOT_TELEMETRY")
    model_name = Column(String(100), nullable=True)
    review_priority = Column(String(50), nullable=True)
    source_timestamp = Column(DateTime(timezone=True), nullable=True)
    source_frame = Column(Integer, nullable=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=True)

    # Relationships
    mission = relationship("Mission", back_populates="detections")
    robot = relationship("Robot", back_populates="detections")
    user = relationship("User")

    def __repr__(self):
        return f"<Detection {self.detection_type.value} confidence={self.confidence}>"


# ─── Alert Model ──────────────────────────────────────────────────────
class Alert(Base):
    __tablename__ = "alerts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    mission_id = Column(UUID(as_uuid=True), ForeignKey("missions.id"), nullable=True)
    robot_id = Column(UUID(as_uuid=True), ForeignKey("robots.id"), nullable=True)
    severity = Column(Enum(AlertSeverity), nullable=False, default=AlertSeverity.LOW)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=True)
    status = Column(Enum(AlertStatus), nullable=False, default=AlertStatus.ACTIVE)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    # Relationships
    mission = relationship("Mission", back_populates="alerts")
    robot = relationship("Robot", back_populates="alerts")

    def __repr__(self):
        return f"<Alert {self.severity.value}: {self.title}>"


# ─── Mission Event Model ─────────────────────────────────────────────
class MissionEvent(Base):
    __tablename__ = "mission_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    mission_id = Column(UUID(as_uuid=True), ForeignKey("missions.id"), nullable=False)
    robot_id = Column(UUID(as_uuid=True), ForeignKey("robots.id"), nullable=True)
    event_type = Column(String(100), nullable=False)
    message = Column(Text, nullable=True)
    timestamp = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    # Relationships
    mission = relationship("Mission", back_populates="events")
    robot = relationship("Robot", back_populates="events")

    def __repr__(self):
        return f"<MissionEvent {self.event_type} at {self.timestamp}>"


# ─── System Settings Model ────────────────────────────────────────────
class SystemSettings(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, default=1)

    # Simulation (Simulator-agnostic adapter boundary)
    simulator_adapter = Column(String(50), nullable=False, default="REST_BRIDGE")
    simulator_bridge_url = Column(String(500), nullable=False, default="http://localhost:9000")
    simulator_poll_interval_sec = Column(Integer, nullable=False, default=3)
    simulator_stale_timeout_sec = Column(Integer, nullable=False, default=15)
    simulator_sync_enabled = Column(Boolean, nullable=False, default=True)
    telemetry_ingest_enabled = Column(Boolean, nullable=False, default=True)
    sync_mission_coverage = Column(Boolean, nullable=False, default=True)

    # Robot Configuration
    robot_heartbeat_timeout_sec = Column(Integer, nullable=False, default=120)
    auto_offline_on_timeout = Column(Boolean, nullable=False, default=False)
    battery_warning_threshold = Column(Integer, nullable=False, default=30)
    battery_critical_threshold = Column(Integer, nullable=False, default=15)

    # AI Models (Ollama Vision)
    ollama_base_url = Column(String(500), nullable=False, default="http://localhost:11434")
    ollama_vision_model = Column(String(120), nullable=False, default="gemma3:4b")
    ai_analysis_timeout_sec = Column(Integer, nullable=False, default=120)
    ai_min_confidence = Column(Float, nullable=False, default=0.3)

    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)


# ─── Robot Pose & Sensed Obstacle History ─────────────────────────────
class RobotPoseHistory(Base):
    __tablename__ = "robot_pose_history"

    id = Column(UUID(as_uuid=True), primary_key=True, default=_new_uuid)
    robot_id = Column(UUID(as_uuid=True), ForeignKey("robots.id"), nullable=False, index=True)
    mission_id = Column(UUID(as_uuid=True), ForeignKey("missions.id"), nullable=True)
    x = Column(Float, nullable=False)
    y = Column(Float, nullable=False)
    yaw = Column(Float, nullable=True)
    front_obstacle_m = Column(Float, nullable=True)
    obstacle_x = Column(Float, nullable=True)
    obstacle_y = Column(Float, nullable=True)
    recorded_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False, index=True)
