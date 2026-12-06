import os
import time
from sqlalchemy import text
from sqlalchemy.orm import Session
from fastapi import HTTPException, status

from app.core.config import settings as app_config
from app.models.domain import SystemSettings, User, UserRole, Robot, Mission, RobotStatus, ConnectionStatus
from app.schemas.settings import SystemSettingsUpdate, SystemHealthResponse


COMMANDER_OR_ADMIN_FIELDS = {
    "simulator_sync_enabled",
    "telemetry_ingest_enabled",
    "sync_mission_coverage",
    "robot_heartbeat_timeout_sec",
    "auto_offline_on_timeout",
    "battery_warning_threshold",
    "battery_critical_threshold",
}

ADMIN_ONLY_FIELDS = {
    "simulator_adapter",
    "simulator_bridge_url",
    "simulator_poll_interval_sec",
    "simulator_stale_timeout_sec",
    "ollama_base_url",
    "ollama_vision_model",
    "ai_analysis_timeout_sec",
    "ai_min_confidence",
}


def get_or_create_settings(db: Session) -> SystemSettings:
    """Return singleton SystemSettings row, creating defaults if missing."""
    row = db.query(SystemSettings).filter(SystemSettings.id == 1).first()
    if row is None:
        row = SystemSettings(
            id=1,
            simulator_adapter="REST_BRIDGE",
            simulator_bridge_url=app_config.REMOTE_SIMULATOR_BASE_URL,
            simulator_poll_interval_sec=app_config.REMOTE_SIMULATOR_POLL_INTERVAL_SECONDS,
            simulator_stale_timeout_sec=app_config.REMOTE_SIMULATOR_STALE_SECONDS,
            simulator_sync_enabled=True,
            telemetry_ingest_enabled=True,
            sync_mission_coverage=True,
            robot_heartbeat_timeout_sec=120,
            auto_offline_on_timeout=False,
            battery_warning_threshold=30,
            battery_critical_threshold=15,
            ollama_base_url=app_config.OLLAMA_BASE_URL,
            ollama_vision_model=app_config.OLLAMA_VISION_MODEL,
            ai_analysis_timeout_sec=app_config.AI_ANALYSIS_TIMEOUT_SECONDS,
            ai_min_confidence=0.3,
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def update_system_settings(
    db: Session,
    data: SystemSettingsUpdate,
    current_user: User,
) -> SystemSettings:
    """Validate role permissions and update persisted SystemSettings."""
    updates = data.model_dump(exclude_unset=True)
    if not updates:
        return get_or_create_settings(db)

    user_role = current_user.role

    if user_role == UserRole.FIELD_OPERATOR:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Field Operators cannot modify system, robot, simulation, or AI settings.",
        )

    if any(k in ADMIN_ONLY_FIELDS for k in updates) and user_role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only Administrators can modify AI models or simulator adapter infrastructure settings.",
        )

    row = get_or_create_settings(db)

    next_warning = updates.get("battery_warning_threshold", row.battery_warning_threshold)
    next_critical = updates.get("battery_critical_threshold", row.battery_critical_threshold)
    if next_critical >= next_warning:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Critical battery threshold must be strictly lower than warning battery threshold.",
        )

    for key, value in updates.items():
        if hasattr(row, key):
            setattr(row, key, value)

    db.commit()
    db.refresh(row)
    return row


async def get_system_health(db: Session) -> SystemHealthResponse:
    """Gather real database, filesystem, Ollama, and fleet diagnostics."""
    from app.services.vision_analysis_service import check_ollama_status
    from app.services.simulator_service import runtime_state

    db_status = "healthy"
    db_latency_ms = 0.0
    t0 = time.perf_counter()
    try:
        db.execute(text("SELECT 1"))
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)
    except Exception:
        db_status = "error"
        db_latency_ms = round((time.perf_counter() - t0) * 1000, 2)

    sys_cfg = get_or_create_settings(db)

    upload_dir = os.path.abspath(app_config.UPLOAD_DIR)
    os.makedirs(upload_dir, exist_ok=True)
    upload_writable = os.access(upload_dir, os.W_OK)

    ollama_info = await check_ollama_status(
        base_url=sys_cfg.ollama_base_url,
        model=sys_cfg.ollama_vision_model,
    )

    robot_count = db.query(Robot).count()
    online_robot_count = (
        db.query(Robot)
        .filter(
            Robot.connection_status != ConnectionStatus.DISCONNECTED,
            Robot.status != RobotStatus.OFFLINE,
        )
        .count()
    )
    mission_count = db.query(Mission).count()

    return SystemHealthResponse(
        api_status="ok",
        database_status=db_status,
        database_latency_ms=db_latency_ms,
        upload_dir_writable=upload_writable,
        ollama_available=ollama_info.available,
        ollama_model_ready=ollama_info.model_ready,
        ollama_model=ollama_info.model,
        ollama_base_url=ollama_info.base_url,
        ollama_installed_models=ollama_info.installed_models,
        simulator_adapter=sys_cfg.simulator_adapter,
        simulator_status=runtime_state.status,
        simulator_connected=runtime_state.connected,
        simulator_bridge_url=sys_cfg.simulator_bridge_url,
        telemetry_ingest_enabled=sys_cfg.telemetry_ingest_enabled,
        robot_count=robot_count,
        online_robot_count=online_robot_count,
        mission_count=mission_count,
    )
