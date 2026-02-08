"""
A25 Platform - Configuration
All environment variables and settings in one place
"""
import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    # Database
    MONGO_URL: str = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    DB_NAME: str = os.environ.get("DB_NAME", "mvp_db")
    
    # CORS
    CORS_ORIGINS: str = os.environ.get("CORS_ORIGINS", "*")
    
    # App
    APP_BASE_URL: str = os.environ.get("APP_BASE_URL", "http://localhost:3000")
    PLATFORM_NAME: str = os.environ.get("PLATFORM_NAME", "Neon Hub")
    
    # Telegram
    TELEGRAM_BOT_TOKEN: str = os.environ.get("TELEGRAM_BOT_TOKEN", "")
    TELEGRAM_APPROVAL_CHAT_ID: str = os.environ.get("TELEGRAM_APPROVAL_CHAT_ID", "")
    
    # Game Automation
    AUTOMATION_BASE_URL: str = os.environ.get("AUTOMATION_BASE_URL", "")
    AUTOMATION_TOKEN: str = os.environ.get("AUTOMATION_TOKEN", "")
    AUTOMATION_TIMEOUT_MS: int = int(os.environ.get("AUTOMATION_TIMEOUT_MS", "100000"))
    AUTOMATION_CREATE_ENDPOINT: str = os.environ.get("AUTOMATION_CREATE_ENDPOINT", "/api/game/create-account/")
    AUTOMATION_LOAD_ENDPOINT: str = os.environ.get("AUTOMATION_LOAD_ENDPOINT", "/api/game/recharge/")
    AUTOMATION_REDEEM_ENDPOINT: str = os.environ.get("AUTOMATION_REDEEM_ENDPOINT", "/api/game/redeem/")
    
    # Email (Resend)
    RESEND_API_KEY: str = os.environ.get("RESEND_API_KEY", "")
    SENDER_EMAIL: str = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
    
    # Chatwoot
    CHATWOOT_API_BASE: str = os.environ.get("CHATWOOT_API_BASE", "")
    CHATWOOT_API_TOKEN: str = os.environ.get("CHATWOOT_API_TOKEN", "")
    CHATWOOT_ACCOUNT_ID: str = os.environ.get("CHATWOOT_ACCOUNT_ID", "")


settings = Settings()
