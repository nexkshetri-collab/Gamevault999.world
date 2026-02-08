"""A19 - Payment Methods Utils (Delta-Only)"""
import os
import uuid
from pathlib import Path
from fastapi import UploadFile, HTTPException

# QR Upload Configuration
UPLOAD_DIR = Path(__file__).parent.parent / "uploads" / "qr"
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_MIME_TYPES = {"image/png", "image/jpeg", "image/webp"}
MAX_FILE_SIZE = 2 * 1024 * 1024  # 2MB


async def save_qr_image(file: UploadFile) -> str:
    """
    Save uploaded QR image and return the URL path.
    
    Args:
        file: Uploaded file from multipart form
        
    Returns:
        URL path to saved image (e.g., "/uploads/qr/uuid.png")
        
    Raises:
        HTTPException: If file validation fails
    """
    # Validate file extension
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided")
    
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400, 
            detail=f"Invalid file type. Allowed: {', '.join(ALLOWED_EXTENSIONS)}"
        )
    
    # Validate MIME type
    if file.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid content type. Allowed: {', '.join(ALLOWED_MIME_TYPES)}"
        )
    
    # Read and validate file size
    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Maximum size: {MAX_FILE_SIZE // (1024*1024)}MB"
        )
    
    # Generate unique filename
    unique_filename = f"{uuid.uuid4()}{ext}"
    file_path = UPLOAD_DIR / unique_filename
    
    # Ensure upload directory exists
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    
    # Save file
    with open(file_path, "wb") as f:
        f.write(content)
    
    # Return URL path (relative to static mount)
    return f"/uploads/qr/{unique_filename}"


def delete_qr_image(qr_url: str) -> bool:
    """
    Delete QR image file if it exists.
    
    Args:
        qr_url: URL path to QR image
        
    Returns:
        True if deleted, False if not found
    """
    if not qr_url:
        return False
    
    # Extract filename from URL
    filename = qr_url.split("/")[-1]
    file_path = UPLOAD_DIR / filename
    
    if file_path.exists():
        os.remove(file_path)
        return True
    
    return False
