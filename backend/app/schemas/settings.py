from datetime import datetime
from typing import Optional, List, Literal
from pydantic import BaseModel, Field, ConfigDict, field_validator


SimulatorAdapterType = Literal["REST_BRIDGE", "ROS2_GAZEBO", "WEBOTS", "DISABLED"]


class SystemSettingsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    simulator_adapter: str
    simulator_bridge_url: str
    simulator_poll_interval_sec: int
    simulator_stale_timeout_sec: int
    simulator_sync_enabled: bool
    telemetry_ingest_enabled: bool
    sync_mission_coverage: bool

    robot_heartbeat_timeout_sec: int
    auto_offline_on_timeout: bool
    battery_warning_threshold: int
    battery_critical_threshold: int

    ollama_base_url: str
    ollama_vision_model: str
    ai_analysis_timeout_sec: int
    ai_min_confidence: float

    updated_at: Optional[datetime] = None


class SystemSettingsUpdate(BaseModel):
    simulator_adapter: Optional[SimulatorAdapterType] = None
    simulator_bridge_url: Optional[str] = Field(None, min_length=5, max_length=500)
    simulator_poll_interval_sec: Optional[int] = Field(None, ge=1, le=60)
    simulator_stale_timeout_sec: Optional[int] = Field(None, ge=5, le=300)
    simulator_sync_enabled: Optional[bool] = None
    telemetry_ingest_enabled: Optional[bool] = None
    sync_mission_coverage: Optional[bool] = None

    robot_heartbeat_timeout_sec: Optional[int] = Field(None, ge=10, le=3600)
    auto_offline_on_timeout: Optional[bool] = None
    battery_warning_threshold: Optional[int] = Field(None, ge=10, le=80)
    battery_critical_threshold: Optional[int] = Field(None, ge=5, le=50)

    ollama_base_url: Optional[str] = Field(None, min_length=7, max_length=500)
    ollama_vision_model: Optional[str] = Field(None, min_length=1, max_length=120)
    ai_analysis_timeout_sec: Optional[int] = Field(None, ge=15, le=300)
    ai_min_confidence: Optional[float] = Field(None, ge=0.0, le=0.95)

    @field_validator("simulator_bridge_url")
    @classmethod
    def validate_bridge_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        cleaned = v.strip()
        if not cleaned.startswith(("http://", "https://", "ws://", "wss://")):
            raise ValueError("Bridge URL must start with http://, https://, ws://, or wss://")
        return cleaned

    @field_validator("ollama_base_url")
    @classmethod
    def validate_ollama_url(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        cleaned = v.strip().rstrip("/")
        if not cleaned.startswith(("http://", "https://")):
            raise ValueError("Ollama URL must start with http:// or https://")
        return cleaned

    @field_validator("ollama_vision_model")
    @classmethod
    def validate_model_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Vision model name cannot be empty")
        return cleaned


class SystemHealthResponse(BaseModel):
    api_status: str
    database_status: str
    database_latency_ms: float
    upload_dir_writable: bool
    ollama_available: bool
    ollama_model_ready: bool
    ollama_model: str
    ollama_base_url: str
    ollama_installed_models: List[str] = Field(default_factory=list)
    simulator_adapter: str
    simulator_status: str = "OFFLINE"
    simulator_connected: bool = False
    simulator_bridge_url: str = ""
    telemetry_ingest_enabled: bool
    robot_count: int
    online_robot_count: int
    mission_count: int
