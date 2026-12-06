from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.security import get_current_user
from app.models.domain import User
from app.schemas.simulator import SimulatorStatusResponse
from app.services.simulator_service import (
    build_simulator_status_response,
    sync_remote_simulator_once,
    get_latest_simulator_image_path,
)

router = APIRouter(prefix="/simulator", tags=["Simulator"])


@router.get(
    "/status",
    response_model=SimulatorStatusResponse,
    summary="Get remote simulator telemetry and connection status",
)
def api_get_simulator_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return latest validated simulator state, pose trail, obstacles, and connection health."""
    return build_simulator_status_response(db)


@router.post(
    "/sync",
    response_model=SimulatorStatusResponse,
    summary="Force immediate sync with remote simulator",
)
async def api_sync_simulator(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Fetch remote /status.json and /latest_detection.jpg immediately and update PostgreSQL."""
    return await sync_remote_simulator_once(db)


@router.get(
    "/latest-image",
    summary="Get latest annotated YOLO detection image from simulator",
)
def api_get_simulator_latest_image(
    current_user: User = Depends(get_current_user),
):
    """Serve the latest validated JPEG frame captured from the remote simulator."""
    img_path = get_latest_simulator_image_path()
    if not img_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No simulator detection image available yet.",
        )
    return FileResponse(
        img_path,
        media_type="image/jpeg",
        headers={"Cache-Control": "no-store, max-age=0"},
    )
