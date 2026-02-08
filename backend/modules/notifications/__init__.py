"""
Notifications Module - User Notifications & Inbox
"""
from .router import router, admin_notifications_router
from .service import NotificationService

def init(db):
    """Initialize notifications module"""
    NotificationService.set_db(db)
    return [router, admin_notifications_router]

__all__ = ['router', 'admin_notifications_router', 'init', 'NotificationService']
