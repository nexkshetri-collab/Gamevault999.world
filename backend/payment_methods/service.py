"""A19 - Payment Methods Service (Delta-Only)"""
from datetime import datetime, timezone
from typing import Optional
from motor.motor_asyncio import AsyncIOMotorDatabase

from .models import (
    PaymentMethodCreate,
    PaymentMethodUpdate,
    PaymentMethodResponse,
    PaymentMethodClientResponse,
    BonusOrFee,
    generate_id,
    get_bonus_fee_description,
)


class PaymentMethodService:
    """Service layer for payment methods CRUD operations"""
    
    def __init__(self, db: AsyncIOMotorDatabase):
        self.db = db
        self.collection = db.payment_methods
    
    async def create(self, data: PaymentMethodCreate, admin_id: str) -> PaymentMethodResponse:
        """Create new payment method"""
        now = datetime.now(timezone.utc)
        
        doc = {
            "id": generate_id(),
            "flow": data.flow,
            "method": data.method,
            "title": data.title,
            "method_details": data.method_details,
            "note": data.note,
            "bonus_or_fee": data.bonus_or_fee.model_dump(),
            "is_enabled": data.is_enabled,
            "qr_image_url": None,
            "created_at": now.isoformat(),
            "updated_at": now.isoformat(),
            "created_by": admin_id,
        }
        
        await self.collection.insert_one(doc)
        
        # Log audit (TODO: integrate with audit_logs if exists)
        await self._log_audit("payment_method.create", admin_id, doc["id"], {"created": doc})
        
        return self._to_response(doc)
    
    async def update(self, payment_id: str, data: PaymentMethodUpdate, admin_id: str) -> Optional[PaymentMethodResponse]:
        """Update payment method"""
        existing = await self.collection.find_one({"id": payment_id}, {"_id": 0})
        if not existing:
            return None
        
        update_data = data.model_dump(exclude_unset=True)
        if "bonus_or_fee" in update_data and update_data["bonus_or_fee"]:
            update_data["bonus_or_fee"] = update_data["bonus_or_fee"]
        
        update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
        
        await self.collection.update_one(
            {"id": payment_id},
            {"$set": update_data}
        )
        
        # Log audit
        await self._log_audit("payment_method.update", admin_id, payment_id, {"before": existing, "after": update_data})
        
        updated = await self.collection.find_one({"id": payment_id}, {"_id": 0})
        return self._to_response(updated)
    
    async def toggle_enable(self, payment_id: str, is_enabled: bool, admin_id: str) -> Optional[dict]:
        """Toggle payment method enable/disable status"""
        existing = await self.collection.find_one({"id": payment_id}, {"_id": 0})
        if not existing:
            return None
        
        now = datetime.now(timezone.utc).isoformat()
        
        await self.collection.update_one(
            {"id": payment_id},
            {"$set": {"is_enabled": is_enabled, "updated_at": now}}
        )
        
        # Log audit
        await self._log_audit("payment_method.enable", admin_id, payment_id, {"is_enabled": is_enabled})
        
        return {"id": payment_id, "is_enabled": is_enabled, "updated_at": now}
    
    async def update_qr_image(self, payment_id: str, qr_url: str, admin_id: str) -> Optional[dict]:
        """Update QR image URL for payment method"""
        existing = await self.collection.find_one({"id": payment_id}, {"_id": 0})
        if not existing:
            return None
        
        now = datetime.now(timezone.utc).isoformat()
        
        await self.collection.update_one(
            {"id": payment_id},
            {"$set": {"qr_image_url": qr_url, "updated_at": now}}
        )
        
        # Log audit
        await self._log_audit("payment_method.qr_upload", admin_id, payment_id, {"qr_image_url": qr_url})
        
        return {"id": payment_id, "qr_image_url": qr_url, "updated_at": now}
    
    async def get_by_id(self, payment_id: str) -> Optional[PaymentMethodResponse]:
        """Get payment method by ID"""
        doc = await self.collection.find_one({"id": payment_id}, {"_id": 0})
        if not doc:
            return None
        return self._to_response(doc)
    
    async def list_admin(self, flow: Optional[str] = None) -> list[PaymentMethodResponse]:
        """List all payment methods (admin view - includes disabled)"""
        query = {}
        if flow:
            query["flow"] = flow
        
        cursor = self.collection.find(query, {"_id": 0})
        docs = await cursor.to_list(1000)
        
        return [self._to_response(doc) for doc in docs]
    
    async def list_client(self, flow: str) -> list[PaymentMethodClientResponse]:
        """List enabled payment methods (client view)"""
        query = {"flow": flow, "is_enabled": True}
        
        cursor = self.collection.find(query, {"_id": 0})
        docs = await cursor.to_list(1000)
        
        return [self._to_client_response(doc) for doc in docs]
    
    async def delete(self, payment_id: str, admin_id: str) -> bool:
        """Delete payment method"""
        existing = await self.collection.find_one({"id": payment_id}, {"_id": 0})
        if not existing:
            return False
        
        await self.collection.delete_one({"id": payment_id})
        
        # Log audit
        await self._log_audit("payment_method.delete", admin_id, payment_id, {"deleted": existing})
        
        return True
    
    async def _log_audit(self, action: str, admin_id: str, target_id: str, changes: dict):
        """Log admin action to audit_logs (TODO: verify collection exists)"""
        try:
            audit_doc = {
                "action": action,
                "admin_id": admin_id,
                "target_id": target_id,
                "changes": changes,
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "module": "A19_payment_methods"
            }
            await self.db.audit_logs.insert_one(audit_doc)
        except Exception:
            # TODO: Audit logging failed - safe fallback, continue operation
            pass
    
    def _to_response(self, doc: dict) -> PaymentMethodResponse:
        """Convert DB document to response model"""
        bonus_or_fee = BonusOrFee(**doc.get("bonus_or_fee", {}))
        
        return PaymentMethodResponse(
            id=doc["id"],
            flow=doc["flow"],
            method=doc["method"],
            title=doc["title"],
            method_details=doc["method_details"],
            note=doc.get("note"),
            bonus_or_fee=bonus_or_fee,
            bonus_fee_description=get_bonus_fee_description(bonus_or_fee),
            is_enabled=doc["is_enabled"],
            qr_image_url=doc.get("qr_image_url"),
            created_at=datetime.fromisoformat(doc["created_at"]) if isinstance(doc["created_at"], str) else doc["created_at"],
            updated_at=datetime.fromisoformat(doc["updated_at"]) if isinstance(doc["updated_at"], str) else doc["updated_at"],
        )
    
    def _to_client_response(self, doc: dict) -> PaymentMethodClientResponse:
        """Convert DB document to client response model"""
        bonus_or_fee = BonusOrFee(**doc.get("bonus_or_fee", {}))
        
        return PaymentMethodClientResponse(
            method=doc["method"],
            title=doc["title"],
            method_details=doc["method_details"],
            note=doc.get("note"),
            bonus_fee_description=get_bonus_fee_description(bonus_or_fee),
            qr_image_url=doc.get("qr_image_url"),
        )
