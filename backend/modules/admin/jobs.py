"""
Admin Jobs - Background job status tracking
"""
from fastapi import APIRouter, Depends, HTTPException
from shared.auth_deps import require_admin_bearer

jobs_router = APIRouter(prefix="/api/admin/jobs", tags=["Admin Jobs"])


class JobsService:
    _db = None

    @classmethod
    def set_db(cls, db):
        cls._db = db


@jobs_router.get("/{job_id}/status")
async def get_job_status(job_id: str, _: str = Depends(require_admin_bearer)):
    """Get status of a background job"""
    job = await JobsService._db.job_logs.find_one({"id": job_id}, {"_id": 0})
    if not job:
        # Check if it's a recent job that might be stored differently
        job = await JobsService._db.job_logs.find_one({"job_id": job_id}, {"_id": 0})
    if not job:
        raise HTTPException(404, "Job not found")
    return job
