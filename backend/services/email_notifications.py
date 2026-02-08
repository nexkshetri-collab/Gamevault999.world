"""
Email Notification Service - A25 Assembly
Sends transactional emails for deposit/withdrawal approvals

Phase 10: Supports multiple providers (Resend, SendGrid) with real/mock switching
"""
import os
import asyncio
import logging
from typing import Optional
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

# Provider configuration
EMAIL_PROVIDER = os.environ.get("EMAIL_PROVIDER", "sendgrid").lower()  # "sendgrid" or "resend"
RESEND_API_KEY = os.environ.get("RESEND_API_KEY")
SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "noreply@example.com")
PLATFORM_NAME = os.environ.get("PLATFORM_NAME", "Neon Hub")

# Request timeout
EMAIL_TIMEOUT = 30  # seconds

# Initialize providers
_sendgrid_client = None
_resend_client = None

if SENDGRID_API_KEY:
    try:
        from sendgrid import SendGridAPIClient
        from sendgrid.helpers.mail import Mail, Email, To, Content
        _sendgrid_client = SendGridAPIClient(SENDGRID_API_KEY)
        logger.info("SendGrid email service initialized")
    except ImportError:
        logger.warning("SendGrid library not installed")
    except Exception as e:
        logger.warning(f"SendGrid initialization failed: {e}")

if RESEND_API_KEY:
    try:
        import resend
        resend.api_key = RESEND_API_KEY
        _resend_client = resend
        logger.info("Resend email service initialized")
    except ImportError:
        logger.warning("Resend library not installed")
    except Exception as e:
        logger.warning(f"Resend initialization failed: {e}")


def is_email_configured() -> bool:
    """Check if email is configured with any provider"""
    return bool(SENDGRID_API_KEY or RESEND_API_KEY)


def get_email_integration_status() -> dict:
    """Get comprehensive email integration status for Phase 10"""
    return {
        "configured": is_email_configured(),
        "provider": EMAIL_PROVIDER if is_email_configured() else None,
        "sendgrid_configured": bool(SENDGRID_API_KEY),
        "resend_configured": bool(RESEND_API_KEY),
        "sender_email": SENDER_EMAIL,
        "mock_mode": not is_email_configured(),
        "timeout_seconds": EMAIL_TIMEOUT
    }


async def send_email_sendgrid(to_email: str, subject: str, html_content: str) -> Optional[dict]:
    """Send email using SendGrid API"""
    if not _sendgrid_client:
        return None
    
    try:
        from sendgrid.helpers.mail import Mail
        
        message = Mail(
            from_email=SENDER_EMAIL,
            to_emails=to_email,
            subject=subject,
            html_content=html_content
        )
        
        # Run sync SDK in thread to keep FastAPI non-blocking
        response = await asyncio.to_thread(_sendgrid_client.send, message)
        
        if response.status_code in (200, 201, 202):
            # SendGrid returns message ID in headers
            message_id = response.headers.get("X-Message-Id", "unknown")
            logger.info(f"SendGrid email sent to {to_email}: {message_id}")
            return {
                "success": True,
                "provider": "sendgrid",
                "message_id": message_id,
                "status_code": response.status_code
            }
        else:
            logger.error(f"SendGrid error: {response.status_code} - {response.body}")
            return {
                "success": False,
                "provider": "sendgrid",
                "error": f"Status {response.status_code}",
                "status_code": response.status_code
            }
    except Exception as e:
        logger.error(f"SendGrid send failed: {str(e)}")
        return {
            "success": False,
            "provider": "sendgrid",
            "error": str(e)
        }


async def send_email_resend(to_email: str, subject: str, html_content: str) -> Optional[dict]:
    """Send email using Resend API"""
    if not _resend_client:
        return None
    
    params = {
        "from": SENDER_EMAIL,
        "to": [to_email],
        "subject": subject,
        "html": html_content
    }
    
    try:
        email = await asyncio.to_thread(_resend_client.Emails.send, params)
        email_id = email.get("id") if isinstance(email, dict) else str(email)
        logger.info(f"Resend email sent to {to_email}: {email_id}")
        return {
            "success": True,
            "provider": "resend",
            "message_id": email_id
        }
    except Exception as e:
        logger.error(f"Resend send failed: {str(e)}")
        return {
            "success": False,
            "provider": "resend",
            "error": str(e)
        }


async def send_email(to_email: str, subject: str, html_content: str) -> dict:
    """
    Send email using configured provider.
    
    Phase 10: Returns structured response indicating real vs mock mode.
    Returns:
        {
            "success": bool,
            "configured": bool,
            "mock": bool,
            "provider": str,
            "message_id": str (if successful),
            "error": str (if failed)
        }
    """
    # Check if configured
    if not is_email_configured():
        logger.info("Email mock mode: not configured")
        return {
            "success": True,
            "configured": False,
            "mock": True,
            "message": f"Email simulated to {to_email} (email not configured)"
        }
    
    # Try primary provider based on configuration
    result = None
    
    if EMAIL_PROVIDER == "sendgrid" and SENDGRID_API_KEY:
        result = await send_email_sendgrid(to_email, subject, html_content)
    elif EMAIL_PROVIDER == "resend" and RESEND_API_KEY:
        result = await send_email_resend(to_email, subject, html_content)
    
    # Fallback to any available provider
    if result is None:
        if SENDGRID_API_KEY:
            result = await send_email_sendgrid(to_email, subject, html_content)
        elif RESEND_API_KEY:
            result = await send_email_resend(to_email, subject, html_content)
    
    if result:
        result["configured"] = True
        result["mock"] = False
        return result
    
    # Should not reach here if configured
    return {
        "success": False,
        "configured": True,
        "mock": False,
        "error": "No email provider available"
    }


def get_email_template(template_type: str, data: dict) -> tuple[str, str]:
    """Generate email subject and HTML content based on template type"""
    
    # Common styles
    styles = """
        <style>
            body { font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px; }
            .container { max-width: 600px; margin: 0 auto; background-color: #1a1a2e; border-radius: 12px; padding: 30px; }
            .header { text-align: center; margin-bottom: 30px; }
            .logo { font-size: 28px; font-weight: bold; color: #00d4ff; }
            .status-badge { display: inline-block; padding: 8px 20px; border-radius: 20px; font-weight: bold; font-size: 14px; }
            .approved { background-color: #10b981; color: white; }
            .rejected { background-color: #ef4444; color: white; }
            .amount { font-size: 36px; font-weight: bold; color: #00d4ff; margin: 20px 0; }
            .details { background-color: #16213e; border-radius: 8px; padding: 20px; margin: 20px 0; }
            .detail-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid #2a2a4a; }
            .detail-label { color: #888; }
            .detail-value { color: #fff; font-weight: 500; }
            .footer { text-align: center; margin-top: 30px; color: #666; font-size: 12px; }
            .button { display: inline-block; background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white; padding: 12px 30px; border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 20px; }
        </style>
    """
    
    if template_type == "deposit_approved":
        subject = f"✅ Deposit Approved - ${data['amount']:.2f} Added to Your Account"
        bonus_text = f"<tr><td style='color: #888; padding: 10px 0;'>Bonus</td><td style='color: #10b981; font-weight: 500; text-align: right;'>+${data.get('bonus_amount', 0):.2f}</td></tr>" if data.get('bonus_amount', 0) > 0 else ""
        
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>{styles}</head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="logo">💰 {PLATFORM_NAME}</div>
                </div>
                
                <div style="text-align: center;">
                    <span class="status-badge approved">✅ APPROVED</span>
                    <div class="amount">${data['amount']:.2f}</div>
                    <p style="color: #888;">has been added to your wallet</p>
                </div>
                
                <div class="details">
                    <table width="100%" style="border-collapse: collapse;">
                        <tr><td style="color: #888; padding: 10px 0;">Transaction Type</td><td style="color: #fff; font-weight: 500; text-align: right;">Deposit</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Amount</td><td style="color: #fff; font-weight: 500; text-align: right;">${data['amount']:.2f}</td></tr>
                        {bonus_text}
                        <tr><td style="color: #888; padding: 10px 0;">Payment Method</td><td style="color: #fff; font-weight: 500; text-align: right;">{data.get('payment_method', 'N/A')}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">New Balance</td><td style="color: #00d4ff; font-weight: bold; text-align: right;">${data.get('new_balance', 0):.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Date</td><td style="color: #fff; font-weight: 500; text-align: right;">{data.get('date', datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC'))}</td></tr>
                    </table>
                </div>
                
                <div style="text-align: center;">
                    <p style="color: #888;">Your funds are ready to use!</p>
                </div>
                
                <div class="footer">
                    <p>This is an automated notification from {PLATFORM_NAME}</p>
                    <p>If you did not make this transaction, please contact support immediately.</p>
                </div>
            </div>
        </body>
        </html>
        """
        return subject, html
    
    elif template_type == "deposit_rejected":
        subject = f"❌ Deposit Request Rejected - ${data['amount']:.2f}"
        
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>{styles}</head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="logo">💰 {PLATFORM_NAME}</div>
                </div>
                
                <div style="text-align: center;">
                    <span class="status-badge rejected">❌ REJECTED</span>
                    <div class="amount" style="color: #ef4444;">${data['amount']:.2f}</div>
                    <p style="color: #888;">deposit request was not approved</p>
                </div>
                
                <div class="details">
                    <table width="100%" style="border-collapse: collapse;">
                        <tr><td style="color: #888; padding: 10px 0;">Transaction Type</td><td style="color: #fff; font-weight: 500; text-align: right;">Deposit</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Amount</td><td style="color: #fff; font-weight: 500; text-align: right;">${data['amount']:.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Reason</td><td style="color: #ef4444; font-weight: 500; text-align: right;">{data.get('reason', 'Not specified')}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Date</td><td style="color: #fff; font-weight: 500; text-align: right;">{data.get('date', datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC'))}</td></tr>
                    </table>
                </div>
                
                <div style="text-align: center;">
                    <p style="color: #888;">If you believe this was a mistake, please contact support.</p>
                </div>
                
                <div class="footer">
                    <p>This is an automated notification from {PLATFORM_NAME}</p>
                </div>
            </div>
        </body>
        </html>
        """
        return subject, html
    
    elif template_type == "withdrawal_approved":
        subject = f"✅ Withdrawal Approved - ${data['amount']:.2f} Processing"
        fee_text = f"<tr><td style='color: #888; padding: 10px 0;'>Fee</td><td style='color: #ef4444; font-weight: 500; text-align: right;'>-${data.get('fee_amount', 0):.2f}</td></tr>" if data.get('fee_amount', 0) > 0 else ""
        
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>{styles}</head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="logo">💸 {PLATFORM_NAME}</div>
                </div>
                
                <div style="text-align: center;">
                    <span class="status-badge approved">✅ APPROVED</span>
                    <div class="amount">${data['amount']:.2f}</div>
                    <p style="color: #888;">withdrawal is being processed</p>
                </div>
                
                <div class="details">
                    <table width="100%" style="border-collapse: collapse;">
                        <tr><td style="color: #888; padding: 10px 0;">Transaction Type</td><td style="color: #fff; font-weight: 500; text-align: right;">Withdrawal</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Amount</td><td style="color: #fff; font-weight: 500; text-align: right;">${data['amount']:.2f}</td></tr>
                        {fee_text}
                        <tr><td style="color: #888; padding: 10px 0;">Net Amount</td><td style="color: #10b981; font-weight: bold; text-align: right;">${data.get('net_amount', data['amount']):.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Payout To</td><td style="color: #fff; font-weight: 500; text-align: right;">{data.get('payout_to', 'N/A')}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">New Balance</td><td style="color: #00d4ff; font-weight: bold; text-align: right;">${data.get('new_balance', 0):.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Date</td><td style="color: #fff; font-weight: 500; text-align: right;">{data.get('date', datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC'))}</td></tr>
                    </table>
                </div>
                
                <div style="text-align: center;">
                    <p style="color: #888;">Funds will arrive within 1-24 hours depending on your payment method.</p>
                </div>
                
                <div class="footer">
                    <p>This is an automated notification from {PLATFORM_NAME}</p>
                    <p>If you did not request this withdrawal, please contact support immediately.</p>
                </div>
            </div>
        </body>
        </html>
        """
        return subject, html
    
    elif template_type == "withdrawal_rejected":
        subject = f"❌ Withdrawal Rejected - ${data['amount']:.2f} Refunded"
        
        html = f"""
        <!DOCTYPE html>
        <html>
        <head>{styles}</head>
        <body>
            <div class="container">
                <div class="header">
                    <div class="logo">💸 {PLATFORM_NAME}</div>
                </div>
                
                <div style="text-align: center;">
                    <span class="status-badge rejected">❌ REJECTED</span>
                    <div class="amount" style="color: #ef4444;">${data['amount']:.2f}</div>
                    <p style="color: #888;">withdrawal request was not approved</p>
                </div>
                
                <div class="details">
                    <table width="100%" style="border-collapse: collapse;">
                        <tr><td style="color: #888; padding: 10px 0;">Transaction Type</td><td style="color: #fff; font-weight: 500; text-align: right;">Withdrawal</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Amount</td><td style="color: #fff; font-weight: 500; text-align: right;">${data['amount']:.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Reason</td><td style="color: #ef4444; font-weight: 500; text-align: right;">{data.get('reason', 'Not specified')}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Refunded To Balance</td><td style="color: #10b981; font-weight: bold; text-align: right;">${data['amount']:.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">New Balance</td><td style="color: #00d4ff; font-weight: bold; text-align: right;">${data.get('new_balance', 0):.2f}</td></tr>
                        <tr><td style="color: #888; padding: 10px 0;">Date</td><td style="color: #fff; font-weight: 500; text-align: right;">{data.get('date', datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC'))}</td></tr>
                    </table>
                </div>
                
                <div style="text-align: center;">
                    <p style="color: #10b981;">💰 Your funds have been returned to your wallet balance.</p>
                    <p style="color: #888;">If you believe this was a mistake, please contact support.</p>
                </div>
                
                <div class="footer">
                    <p>This is an automated notification from {PLATFORM_NAME}</p>
                </div>
            </div>
        </body>
        </html>
        """
        return subject, html
    
    else:
        return "Notification", f"<p>{data}</p>"


async def send_deposit_approved_email(user_email: str, amount: float, bonus_amount: float = 0, 
                                       payment_method: str = "N/A", new_balance: float = 0) -> Optional[str]:
    """Send deposit approved notification email"""
    subject, html = get_email_template("deposit_approved", {
        "amount": amount,
        "bonus_amount": bonus_amount,
        "payment_method": payment_method,
        "new_balance": new_balance,
        "date": datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC')
    })
    return await send_email(user_email, subject, html)


async def send_deposit_rejected_email(user_email: str, amount: float, reason: str = "Not specified") -> Optional[str]:
    """Send deposit rejected notification email"""
    subject, html = get_email_template("deposit_rejected", {
        "amount": amount,
        "reason": reason,
        "date": datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC')
    })
    return await send_email(user_email, subject, html)


async def send_withdrawal_approved_email(user_email: str, amount: float, fee_amount: float = 0,
                                          payout_to: str = "N/A", new_balance: float = 0) -> Optional[str]:
    """Send withdrawal approved notification email"""
    subject, html = get_email_template("withdrawal_approved", {
        "amount": amount,
        "fee_amount": fee_amount,
        "net_amount": amount - fee_amount,
        "payout_to": payout_to,
        "new_balance": new_balance,
        "date": datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC')
    })
    return await send_email(user_email, subject, html)


async def send_withdrawal_rejected_email(user_email: str, amount: float, reason: str = "Not specified",
                                          new_balance: float = 0) -> Optional[str]:
    """Send withdrawal rejected notification email"""
    subject, html = get_email_template("withdrawal_rejected", {
        "amount": amount,
        "reason": reason,
        "new_balance": new_balance,
        "date": datetime.now(timezone.utc).strftime('%b %d, %Y %H:%M UTC')
    })
    return await send_email(user_email, subject, html)
