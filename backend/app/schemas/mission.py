from datetime import datetime
from typing import Optional, List
from uuid import UUID

from pydantic import BaseModel, Field, ConfigDict


# ─── Mission Schemas ──────────────────────────────────────────────────
class MissionCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    description: Optional[str] = None
    target_area: Optional[float] = Field(default=100.0, gt=0)


class MissionUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=255)
    description: Optional[str] = None
    status: Optional[str] = None
    explored_area: Optional[float] = Field(default=None, ge=0)
    target_area: Optional[float] = Field(default=None, gt=0)


class AssignedRobotSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    robot_id: str
    name: str
    status: str
    connection_status: str


class MissionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    description: Optional[str] = None
    status: str
    started_at: Optional[datetime] = None
    last_resumed_at: Optional[datetime] = None
    ended_at: Optional[datetime] = None
    duration: Optional[float] = 0.0
    explored_area: Optional[float] = 0.0
    target_area: Optional[float] = 100.0
    explored_area_percent: float = 0.0
    assigned_robots: List[AssignedRobotSummary] = Field(default_factory=list)
    created_by: Optional[UUID] = None
    created_at: datetime


class MissionListResponse(BaseModel):
    missions: List[MissionResponse]
    total: int
