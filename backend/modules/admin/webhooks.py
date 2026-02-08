"""
Admin Webhook Management Endpoints

Provides admin functionality for:
- Managing webhook clients (register, enable/disable, list)
- Viewing and managing webhook orders
- Linking orders to users
- Approving/executing walletless orders
- Viewing external identities
"""
import uuid
import secrets
import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, HTTPException, Depends, Query, Body
from pydantic import BaseModel

from database import get_db
from shared.auth_deps import require_admin_bearer
from modules.webhooks.service import WebhookService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/admin/webhooks", tags=["Admin Webhooks"])


# ========================================
# REQUEST/RESPONSE MODELS
# ========================================

class WebhookClientCreate(BaseModel):
    name: str
    source: str
    description: Optional[str] = None


class WebhookClientUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    enabled: Optional[bool] = None


# ========================================
# WEBHOOK CLIENT MANAGEMENT
# ========================================

@router.post("/clients")
async def register_webhook_client(
    data: WebhookClientCreate,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Register a new webhook client.
    Returns the generated token (only shown once!).
    """
    db = get_db()
    
    # Check for existing client with same source
    existing = await db.webhook_clients.find_one({"source": data.source.lower()})
    if existing:
        raise HTTPException(status_code=400, detail=f"Client with source '{data.source}' already exists")
    
    # Generate secure token
    token = secrets.token_urlsafe(32)
    client_id = str(uuid.uuid4())
    
    client = {
        "id": client_id,
        "name": data.name,
        "source": data.source.lower(),
        "description": data.description,
        "token": token,
        "enabled": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "created_by": admin_id
    }
    
    await db.webhook_clients.insert_one(client)
    
    logger.info(f"Admin {admin_id} registered webhook client: {data.name} ({data.source})")
    
    return {
        "id": client_id,
        "name": data.name,
        "source": data.source.lower(),
        "token": token,
        "message": "IMPORTANT: Save this token securely. It cannot be retrieved again."
    }


@router.get("/clients")
async def list_webhook_clients(
    admin_id: str = Depends(require_admin_bearer)
):
    """List all registered webhook clients (tokens hidden)"""
    db = get_db()
    
    clients = await db.webhook_clients.find({}, {"_id": 0, "token": 0}).to_list(50)
    
    # Add stats for each client
    for client in clients:
        source = client["source"]
        client["order_count"] = await db.webhook_orders.count_documents({"source": source})
        client["identity_count"] = await db.external_identities.count_documents({"source": source})
    
    return {"clients": clients}


@router.patch("/clients/{client_id}")
async def update_webhook_client(
    client_id: str,
    data: WebhookClientUpdate,
    admin_id: str = Depends(require_admin_bearer)
):
    """Update webhook client settings"""
    db = get_db()
    
    update_data = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if data.name is not None:
        update_data["name"] = data.name
    if data.description is not None:
        update_data["description"] = data.description
    if data.enabled is not None:
        update_data["enabled"] = data.enabled
    
    result = await db.webhook_clients.update_one(
        {"id": client_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Webhook client not found")
    
    return {"success": True, "message": "Client updated"}


@router.post("/clients/{client_id}/rotate-token")
async def rotate_client_token(
    client_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Rotate webhook client token (invalidates old token)"""
    db = get_db()
    
    # Generate new token
    new_token = secrets.token_urlsafe(32)
    
    result = await db.webhook_clients.update_one(
        {"id": client_id},
        {"$set": {
            "token": new_token,
            "token_rotated_at": datetime.now(timezone.utc).isoformat(),
            "token_rotated_by": admin_id
        }}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Webhook client not found")
    
    logger.info(f"Admin {admin_id} rotated token for webhook client {client_id}")
    
    return {
        "success": True,
        "new_token": new_token,
        "message": "Token rotated. Save the new token securely."
    }


# ========================================
# WEBHOOK ORDER MANAGEMENT
# ========================================

@router.get("/orders")
async def list_webhook_orders(
    status: Optional[str] = Query(None),
    source: Optional[str] = Query(None),
    limit: int = Query(50, le=200),
    admin_id: str = Depends(require_admin_bearer)
):
    """List webhook orders with optional filters"""
    db = get_db()
    
    query = {}
    if status:
        query["status"] = status
    if source:
        query["source"] = source.lower()
    
    orders = await db.webhook_orders.find(
        query, {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    
    # Enrich with user info
    for order in orders:
        if order.get("user_id"):
            user = await db.users.find_one(
                {"id": order["user_id"]},
                {"_id": 0, "id": 1, "username": 1, "email": 1}
            )
            order["user"] = user
    
    return {
        "orders": orders,
        "count": len(orders)
    }


@router.get("/orders/pending")
async def list_pending_orders(
    limit: int = Query(50, le=200),
    admin_id: str = Depends(require_admin_bearer)
):
    """List orders pending user link"""
    db = get_db()
    WebhookService.set_db(db)
    
    orders = await WebhookService.get_pending_orders(limit)
    
    return {
        "orders": orders,
        "count": len(orders)
    }


@router.post("/orders/{order_id}/link")
async def link_order_to_user(
    order_id: str,
    user_id: str = Body(..., embed=True),
    admin_id: str = Depends(require_admin_bearer)
):
    """Link a pending webhook order to a user"""
    db = get_db()
    WebhookService.set_db(db)
    
    result, error = await WebhookService.link_order_to_user(order_id, user_id, admin_id)
    
    if error:
        raise HTTPException(status_code=400, detail=error)
    
    logger.info(f"Admin {admin_id} linked webhook order {order_id} to user {user_id}")
    
    return result


@router.post("/orders/{order_id}/execute")
async def execute_walletless_order(
    order_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """
    Execute an approved walletless order.
    
    This applies game rules (bonuses, fees, multipliers) and processes
    referral commissions, but does NOT affect wallet balance.
    """
    db = get_db()
    WebhookService.set_db(db)
    
    result, error = await WebhookService.execute_walletless_order(order_id, admin_id)
    
    if error:
        raise HTTPException(status_code=400, detail=error)
    
    logger.info(f"Admin {admin_id} executed walletless order {order_id}")
    
    return result


@router.get("/orders/{order_id}")
async def get_webhook_order(
    order_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get detailed webhook order info"""
    db = get_db()
    
    order = await db.webhook_orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    
    # Enrich with related data
    if order.get("user_id"):
        order["user"] = await db.users.find_one(
            {"id": order["user_id"]},
            {"_id": 0, "password_hash": 0}
        )
    
    if order.get("payment_request_id"):
        order["payment_request"] = await db.payment_requests.find_one(
            {"id": order["payment_request_id"]},
            {"_id": 0}
        )
    
    return order


# ========================================
# EXTERNAL IDENTITY MANAGEMENT
# ========================================

@router.get("/identities")
async def list_external_identities(
    source: Optional[str] = Query(None),
    limit: int = Query(50, le=200),
    admin_id: str = Depends(require_admin_bearer)
):
    """List external identity links"""
    db = get_db()
    
    query = {}
    if source:
        query["source"] = source.lower()
    
    identities = await db.external_identities.find(
        query, {"_id": 0}
    ).sort("linked_at", -1).limit(limit).to_list(limit)
    
    # Enrich with user info
    for identity in identities:
        if identity.get("user_id"):
            user = await db.users.find_one(
                {"id": identity["user_id"]},
                {"_id": 0, "id": 1, "username": 1, "email": 1}
            )
            identity["user"] = user
    
    return {
        "identities": identities,
        "count": len(identities)
    }


@router.delete("/identities/{identity_id}")
async def unlink_external_identity(
    identity_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Unlink an external identity from a user account"""
    db = get_db()
    
    # Find and delete
    identity = await db.external_identities.find_one({"external_id": identity_id})
    if not identity:
        raise HTTPException(status_code=404, detail="Identity not found")
    
    await db.external_identities.delete_one({"external_id": identity_id})
    
    logger.info(f"Admin {admin_id} unlinked external identity {identity_id}")
    
    return {"success": True, "message": "External identity unlinked"}


@router.get("/identities/user/{user_id}")
async def get_user_identities(
    user_id: str,
    admin_id: str = Depends(require_admin_bearer)
):
    """Get all external identities linked to a user"""
    db = get_db()
    
    identities = await db.external_identities.find(
        {"user_id": user_id},
        {"_id": 0}
    ).to_list(20)
    
    return {
        "user_id": user_id,
        "identities": identities,
        "count": len(identities)
    }


# ========================================
# STATISTICS
# ========================================

@router.get("/stats")
async def get_webhook_stats(
    admin_id: str = Depends(require_admin_bearer)
):
    """Get webhook integration statistics"""
    db = get_db()
    
    # Client counts
    client_count = await db.webhook_clients.count_documents({})
    enabled_clients = await db.webhook_clients.count_documents({"enabled": True})
    
    # Order counts by status
    pending_link = await db.webhook_orders.count_documents({"status": "pending_link"})
    pending_approval = await db.webhook_orders.count_documents({"status": "pending_approval"})
    executed = await db.webhook_orders.count_documents({"status": "completed"})
    
    # Identity counts
    total_identities = await db.external_identities.count_documents({})
    
    # Orders by source
    pipeline = [
        {"$group": {"_id": "$source", "count": {"$sum": 1}}}
    ]
    orders_by_source = await db.webhook_orders.aggregate(pipeline).to_list(20)
    
    return {
        "clients": {
            "total": client_count,
            "enabled": enabled_clients
        },
        "orders": {
            "pending_link": pending_link,
            "pending_approval": pending_approval,
            "executed": executed,
            "total": pending_link + pending_approval + executed
        },
        "identities": {
            "total": total_identities
        },
        "orders_by_source": {item["_id"]: item["count"] for item in orders_by_source}
    }
