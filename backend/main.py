"""
A25 Platform - Main Entry Point
Clean modular architecture - NO legacy routers
Admin API Contract v1.0 Compliant
"""
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pathlib import Path

from config import settings
from database import get_db, close_db
from shared.exceptions import register_exception_handlers
from shared.idempotency import IdempotencyService
from dotenv import load_dotenv
load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).parent


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown"""
    logger.info("A25 Platform starting...")
    db = get_db()
    
    # Initialize idempotency service
    IdempotencyService.set_db(db)
    logger.info("✓ idempotency service initialized")
    
    # ========================================
    # CLIENT MODULES
    # ========================================
    from modules import auth, wallet, payments, games, referrals, notifications
    
    app.include_router(auth.init(db))
    app.include_router(wallet.init(db))
    for r in payments.init(db):
        app.include_router(r)
    app.include_router(games.init(db))
    for r in referrals.init(db):
        app.include_router(r)
    # notifications.init returns a list now
    notif_routers = notifications.init(db)
    if isinstance(notif_routers, list):
        for r in notif_routers:
            app.include_router(r)
    else:
        app.include_router(notif_routers)
    
    logger.info("✓ client modules loaded")
    
    # ========================================
    # NEW CLIENT MODULES (Phase 12+)
    # ========================================
    from modules import promo, rules
    
    for r in promo.init(db):
        app.include_router(r)
    for r in rules.init(db):
        app.include_router(r)
    
    logger.info("✓ promo/rules modules loaded")
    
    # ========================================
    # ADMIN MODULES
    # ========================================
    from modules import admin
    for r in admin.init(db):
        app.include_router(r)
    
    logger.info("✓ admin modules loaded")
    
    # ========================================
    # WEBHOOK MODULE (External Client Integration)
    # ========================================
    from modules import webhooks
    for r in webhooks.init(db):
        app.include_router(r)
    
    logger.info("✓ webhook module loaded")
    
    # ========================================
    # UTILITY ROUTES
    # ========================================
    try:
        # Payment Methods (A19)
        from payment_methods.router import admin_router as pm_admin, portal_router as pm_portal, set_db as pm_set_db
        pm_set_db(db)
        app.include_router(pm_admin)
        app.include_router(pm_portal)
        
        # Uploads
        from routers.uploads import uploads_router, init_uploads_router
        init_uploads_router(ROOT_DIR)  # Initialize with root directory
        app.include_router(uploads_router)
        
        # Telegram webhook
        from routers.telegram import telegram_router
        app.include_router(telegram_router)
        
        logger.info("✓ utility routes loaded")
    except Exception as e:
        logger.warning(f"Utility routes error: {e}")
    
    # ========================================
    # BACKGROUND TASKS
    # ========================================
    (ROOT_DIR / "uploads" / "proofs").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "uploads" / "qr").mkdir(parents=True, exist_ok=True)
    
    try:
        import asyncio
        from services.telegram_handler import init_telegram_handler, telegram_polling_loop
        init_telegram_handler(db)
        asyncio.create_task(telegram_polling_loop())
        logger.info("✓ telegram polling started")
    except Exception as e:
        logger.warning(f"Telegram error: {e}")
    
    # Session cleanup task (runs every hour)
    async def session_cleanup_task():
        while True:
            await asyncio.sleep(3600)  # 1 hour
            try:
                from modules.auth.service import AuthService
                AuthService.set_db(db)
                deleted = await AuthService.cleanup_expired_sessions()
                if deleted > 0:
                    logger.info(f"Cleaned up {deleted} expired sessions")
            except Exception as e:
                logger.warning(f"Session cleanup error: {e}")
    
    asyncio.create_task(session_cleanup_task())
    logger.info("✓ session cleanup task started")
    
    route_count = len([r for r in app.routes if hasattr(r, 'path')])
    logger.info(f"A25 Platform ready - {route_count} routes")
    
    yield
    
    await close_db()
    logger.info("A25 Platform shutdown")


app = FastAPI(title="A25 Platform", version="2.0.0", lifespan=lifespan)

# Register global exception handlers for contract-compliant error responses
register_exception_handlers(app)

# CORS configuration - use specific origins in production
# Set CORS_ORIGINS env var to comma-separated list of allowed origins
cors_origins = settings.CORS_ORIGINS.split(",") if settings.CORS_ORIGINS != "*" else ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(ROOT_DIR / "uploads")), name="uploads")
# Also mount at /api/uploads for consistency with upload router URLs
app.mount("/api/uploads", StaticFiles(directory=str(ROOT_DIR / "uploads")), name="api_uploads")


@app.get("/api/health")
async def health():
    return {"status": "healthy", "version": "2.0.0", "architecture": "modular"}
