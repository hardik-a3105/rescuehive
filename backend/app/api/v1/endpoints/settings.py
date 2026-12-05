from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.security import get_current_user
from app.models.domain import User
from app.schemas.settings import (
    SystemSettingsResponse,
    SystemSettingsUpdate,
    SystemHealthResponse,
)
from app.services.settings_service import (
    get_or_create_settings,
    update_system_settings,
    get_system_health,
)

router = APIRouter(prefix="/settings", tags=["Settings"])


@router.get("", response_model=SystemSettingsResponse, summary="Get system settings")
def api_get_settings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Retrieve persisted simulation, robot, and AI configuration."""
    return get_or_create_settings(db)


@router.patch("", response_model=SystemSettingsResponse, summary="Update system settings")
def api_update_settings(
    data: SystemSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update system settings with role-based permissions."""
    return update_system_settings(db, data, current_user)


@router.get("/health", response_model=SystemHealthResponse, summary="Get live system health diagnostics")
async def api_get_system_health(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return real-time API, database, filesystem, and AI service diagnostics."""
    return await get_system_health(db)
