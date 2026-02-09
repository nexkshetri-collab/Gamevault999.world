"""
Uploads Router - File upload handling
Extracted from server.py as part of refactoring
"""
import uuid
import imghdr
import logging
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Form
from shared.auth_deps import get_current_user as get_user_from_auth

logger = logging.getLogger(__name__)

# Router
uploads_router = APIRouter(prefix="/api/uploads", tags=["Uploads"])

# Configuration
ALLOWED_IMAGE_TYPES = {"png", "jpg", "jpeg", "gif", "webp"}
MAX_FILE_SIZE = 5 * 1024 * 1024  # 5MB

# Root directory - set during init
_root_dir = None


def init_uploads_router(root_dir: Path):
    """Initialize router with root directory"""
    global _root_dir
    _root_dir = root_dir


def _normalize_upload_type(upload_type: str) -> str:
    v = (upload_type or "").strip().lower()
    if v in {"qr", "qrcode", "qr_code"}:
        return "qr"
    return "proof"


async def _save_image(file: UploadFile, upload_type: str, user_id: str):
    if _root_dir is None:
        raise HTTPException(500, "Uploads router not initialized")

    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            400,
            f"Invalid file type: {file.content_type}. Only images allowed (PNG, JPG, GIF, WEBP)"
        )

    content = await file.read()

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            400,
            f"File too large: {len(content) / 1024 / 1024:.1f}MB. Maximum: 5MB"
        )

    detected_type = imghdr.what(None, h=content)
    if not detected_type:
        raise HTTPException(400, "Invalid image content")

    if detected_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            400,
            f"Unsupported image type: {detected_type}"
        )

    ext = file.filename.split(".")[-1].lower() if file.filename else detected_type
    if ext not in ALLOWED_IMAGE_TYPES:
        ext = detected_type

    upload_type = _normalize_upload_type(upload_type)
    folder = "qr" if upload_type == "qr" else "proofs"

    filename = f"{upload_type}_{uuid.uuid4().hex[:12]}.{ext}"
    filepath = _root_dir / "uploads" / folder / filename
    filepath.parent.mkdir(parents=True, exist_ok=True)

    with open(filepath, "wb") as f:
        f.write(content)

    url = f"/api/uploads/{folder}/{filename}"

    logger.info(
        f"Uploaded {filename} by user {user_id} → {folder}"
    )

    return {
        "url": url,
        "filename": filename,
        "size": len(content),
        "type": detected_type,
    }


@uploads_router.post("")
async def upload_file(
    file: UploadFile = File(...),
    upload_type: str = Form("proof"),
    user_id: str = Depends(get_user_from_auth),
):
    return await _save_image(file, upload_type, user_id)


@uploads_router.post("/qr")
async def upload_qr_file(
    file: UploadFile = File(...),
    user_id: str = Depends(get_user_from_auth),
):
    return await _save_image(file, "qr", user_id)


@uploads_router.post("/proof")
async def upload_proof_file(
    file: UploadFile = File(...),
    user_id: str = Depends(get_user_from_auth),
):
    return await _save_image(file, "proof", user_id)
