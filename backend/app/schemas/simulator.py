from datetime import datetime
from typing import Optional, List
from uuid import UUID

from pydantic import BaseModel, Field, ConfigDict


class RemoteDetectionItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    confidence: float = Field(..., ge=0.0, le=1.0)
    class_name: str = Field(..., alias="class")


class RemoteRobotPose(BaseModel):
    x: float
    y: float
    yaw: Optional[float] = 0.0


class RemoteSimulatorPayload(BaseModel):
    state: str = "UNKNOWN"
    people_detected: int = Field(0, ge=0)
    detections: List[RemoteDetectionItem] = Field(default_factory=list)
    frames_processed: int = Field(0, ge=0)
    robot: RemoteRobotPose
    front_obstacle_m: Optional[float] = Field(None, ge=0.0)
    updated: Optional[str] = None


class TrailPoint(BaseModel):
    x: float
    y: float
    yaw: Optional[float] = None
    front_obstacle_m: Optional[float] = None
    obstacle_x: Optional[float] = None
    obstacle_y: Optional[float] = None
    recorded_at: datetime


class ObstaclePoint(BaseModel):
    x: float
    y: float
    distance_m: float
    recorded_at: datetime


class SimulatorStatusResponse(BaseModel):
    status: str  # CONNECTED | STALE | RECONNECTING | OFFLINE | DISABLED
    connected: bool
    is_stale: bool
    stale_seconds: Optional[float] = None
    adapter: str
    base_url: str
    poll_interval_sec: int
    stale_timeout_sec: int
    sync_enabled: bool
    consecutive_failures: int
    backoff_seconds: int
    last_fetch_at: Optional[datetime] = None
    last_remote_updated: Optional[datetime] = None
    last_error: Optional[str] = None
    robot_uuid: Optional[UUID] = None
    robot_id: str
    robot_name: str
    telemetry: Optional[RemoteSimulatorPayload] = None
    image_available: bool = False
    image_hash: Optional[str] = None
    image_updated_at: Optional[datetime] = None
    trail: List[TrailPoint] = Field(default_factory=list)
    obstacles: List[ObstaclePoint] = Field(default_factory=list)
