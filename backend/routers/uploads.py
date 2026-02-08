"""
Uploads Router - File upload handling
Extracted from server.py as part of refactoring
"""
import uuid
import imghdr
import logging
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, HTTPException, Depends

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


@uploads_router.post("")
async def upload_file(
    file: UploadFile = File(...),
    upload_type: str = "proof",
    user_id: str = Depends(get_user_from_auth)
):
    """Upload proof image or other file with validation"""
    if _root_dir is None:
        raise HTTPException(500, "Uploads router not initialized")
    
    # Check content-type header
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(400, f"Invalid file type: {file.content_type}. Only images allowed (PNG, JPG, GIF, WEBP)")
    
    # Read file content
    content = await file.read()
    
    # Check file size
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(400, f"File too large: {len(content) / 1024 / 1024:.1f}MB. Maximum: 5MB")
    
    # Validate actual image content (not just extension)
    detected_type = imghdr.what(None, h=content)
    if not detected_type:
        raise HTTPException(400, "Invalid image content. File does not appear to be a valid image.")
    
    if detected_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(400, f"Unsupported image type: {detected_type}. Allowed: PNG, JPG, GIF, WEBP")
    
    # Check extension matches content
    ext = file.filename.split(".")[-1].lower() if "." in file.filename else ""
    if ext not in ALLOWED_IMAGE_TYPES:
        ext = detected_type  # Use detected type instead
    
    # Generate filename
    filename = f"{upload_type}_{uuid.uuid4().hex[:12]}.{ext}"
    
    # Determine folder
    folder = "proofs" if upload_type == "proof" else "qr"
    filepath = _root_dir / "uploads" / folder / filename
    
    # Ensure directory exists
    filepath.parent.mkdir(parents=True, exist_ok=True)
    
    # Save file
    with open(filepath, "wb") as f:
        f.write(content)
    
    # Return URL with /api prefix for proper routing through ingress
    url = f"/api/uploads/{folder}/{filename}"
    logger.info(f"File uploaded: {filename} by user {user_id}, type: {detected_type}, size: {len(content)}")
    
    return {"url": url, "filename": filename, "size": len(content), "type": detected_type}
