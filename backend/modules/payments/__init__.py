"""
Payments Module - Deposits & Withdrawals
"""
from .router import router
from .admin_router import admin_router
from .service import PaymentService

async def _send_email_notification(notification_type: str, user_email: str, amount: float, 
                                    payment_method_or_reason: str = None, new_balance: float = 0):
    """Email notification handler"""
    try:
        from services.email_notifications import (
            send_deposit_approved_email, send_deposit_rejected_email,
            send_withdrawal_approved_email, send_withdrawal_rejected_email
        )
        
        if notification_type == "deposit_approved":
            await send_deposit_approved_email(user_email, amount, 0, payment_method_or_reason or "N/A", new_balance)
        elif notification_type == "deposit_rejected":
            await send_deposit_rejected_email(user_email, amount, payment_method_or_reason or "Not specified")
        elif notification_type == "withdrawal_approved":
            await send_withdrawal_approved_email(user_email, amount, 0, payment_method_or_reason or "N/A", new_balance)
        elif notification_type == "withdrawal_rejected":
            await send_withdrawal_rejected_email(user_email, amount, payment_method_or_reason or "Not specified", new_balance)
    except Exception as e:
        import logging
        logging.getLogger(__name__).warning(f"Email notification failed: {e}")


async def _send_telegram_notification(request: dict, request_type: str):
    """Telegram notification handler for payment requests"""
    import logging
    logger = logging.getLogger(__name__)
    
    try:
        from services.telegram import send_approval_notification, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
        
        # Check if Telegram is configured
        if not TELEGRAM_BOT_TOKEN or not TELEGRAM_CHAT_ID:
            logger.debug("Telegram not configured, skipping notification")
            return
        
        # Get user info
        user_id = request.get("user_id", "Unknown")
        username = "Unknown"
        
        # Send notification
        from database import get_database
        db = get_database()
        
        await send_approval_notification(
            request_doc=request,
            request_type=request_type,
            db=db,
            username=username
        )
        
        logger.info(f"Telegram notification sent for {request_type} request {request.get('id', '')[:8]}")
        
    except Exception as e:
        logger.warning(f"Telegram notification failed: {e}")


def init(db):
    """Initialize payments module"""
    PaymentService.set_db(db)
    PaymentService.set_email_notify(_send_email_notification)
    PaymentService.set_telegram_notify(_send_telegram_notification)
    # Return list of routers
    return [router, admin_router]

__all__ = ['router', 'admin_router', 'init', 'PaymentService']
