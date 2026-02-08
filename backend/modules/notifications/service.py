"""
Notification Service
"""
import uuid
from datetime import datetime, timezone
from typing import List


class NotificationService:
    _db = None
    
    @classmethod
    def set_db(cls, db):
        cls._db = db
    
    @classmethod
    async def get_notifications(cls, user_id: str, unread_only: bool = False, limit: int = 50) -> List[dict]:
        """Get user notifications"""
        query = {"user_id": user_id}
        if unread_only:
            query["read"] = False
        
        notifications = await cls._db.notifications.find(
            query, {"_id": 0}
        ).sort("created_at", -1).limit(limit).to_list(limit)
        
        return notifications
    
    @classmethod
    async def get_unread_count(cls, user_id: str) -> int:
        """Get unread notification count"""
        return await cls._db.notifications.count_documents({"user_id": user_id, "read": False})
    
    @classmethod
    async def mark_read(cls, user_id: str, notification_id: str) -> bool:
        """Mark notification as read"""
        result = await cls._db.notifications.update_one(
            {"id": notification_id, "user_id": user_id},
            {"$set": {"read": True}}
        )
        return result.matched_count > 0
    
    @classmethod
    async def mark_all_read(cls, user_id: str) -> int:
        """Mark all notifications as read"""
        result = await cls._db.notifications.update_many(
            {"user_id": user_id, "read": False},
            {"$set": {"read": True}}
        )
        return result.modified_count
    
    @classmethod
    async def create_notification(cls, user_id: str, title: str, message: str, 
                                   notification_type: str = "info") -> dict:
        """Create a notification"""
        notification = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "type": notification_type,
            "title": title,
            "message": message,
            "read": False,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await cls._db.notifications.insert_one(notification)
        notification.pop("_id", None)
        return notification
    
    @classmethod
    async def delete_notification(cls, user_id: str, notification_id: str) -> bool:
        """Delete a notification"""
        result = await cls._db.notifications.delete_one(
            {"id": notification_id, "user_id": user_id}
        )
        return result.deleted_count > 0
