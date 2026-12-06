from datetime import datetime
from typing import Optional, List
from uuid import UUID

from pydantic import BaseModel, Field, ConfigDict


# ─── Robot Schemas ────────────────────────────────────────────────────
class RobotCreate(BaseModel):
    robot_id: str = Field(..., min_length=1, max_length=50)
    name: str = Field(..., min_length=2, max_length=255)
    robot_type: Optional[str] = Field(default="UGV", max_length=50)
    status: str = Field(default="IDLE")
    battery: Optional[float] = Field(default=100.0, ge=0.0, le=100.0)
    connection_status: str = Field(default="DISCONNECTED")
    x: Optional[float] = 0.0
    y: Optional[float] = 0.0
    z: Optional[float] = 0.0
    explored_area: Optional[float] = Field(default=0.0, ge=0.0)
    signal_strength: Optional[float] = None
    speed: Optional[float] = Field(default=None, ge=0.0)
    temperature: Optional[float] = None
    current_task: Optional[str] = None
    mission_id: Optional[UUID] = None


class RobotUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=255)
    robot_type: Optional[str] = Field(None, max_length=50)
    status: Optional[str] = None
    battery: Optional[float] = Field(None, ge=0.0, le=100.0)
    connection_status: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None
    z: Optional[float] = None
    yaw: Optional[float] = None
    front_obstacle_m: Optional[float] = Field(None, ge=0.0)
    sim_state: Optional[str] = None
    frames_processed: Optional[int] = Field(None, ge=0)
    explored_area: Optional[float] = Field(None, ge=0.0)
    signal_strength: Optional[float] = None
    speed: Optional[float] = Field(None, ge=0.0)
    temperature: Optional[float] = None
    current_task: Optional[str] = None
    mission_id: Optional[UUID] = None


class RobotTelemetryUpdate(BaseModel):
    status: Optional[str] = None
    battery: Optional[float] = Field(None, ge=0.0, le=100.0)
    connection_status: Optional[str] = None
    x: Optional[float] = None
    y: Optional[float] = None
    z: Optional[float] = None
    yaw: Optional[float] = None
    front_obstacle_m: Optional[float] = Field(None, ge=0.0)
    sim_state: Optional[str] = None
    frames_processed: Optional[int] = Field(None, ge=0)
    explored_area: Optional[float] = Field(None, ge=0.0)
    signal_strength: Optional[float] = None
    speed: Optional[float] = Field(None, ge=0.0)
    temperature: Optional[float] = None
    current_task: Optional[str] = None


class RobotResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    robot_id: str
    name: str
    robot_type: Optional[str] = "UGV"
    status: str
    battery: Optional[float] = None
    connection_status: str
    x: Optional[float] = None
    y: Optional[float] = None
    z: Optional[float] = None
    yaw: Optional[float] = None
    front_obstacle_m: Optional[float] = None
    sim_state: Optional[str] = None
    frames_processed: Optional[int] = None
    explored_area: Optional[float] = 0.0
    signal_strength: Optional[float] = None
    speed: Optional[float] = None
    temperature: Optional[float] = None
    current_task: Optional[str] = None
    last_seen: Optional[datetime] = None
    mission_id: Optional[UUID] = None


class RobotListResponse(BaseModel):
    robots: List[RobotResponse]
    total: int
