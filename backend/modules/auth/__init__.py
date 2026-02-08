"""
Auth Module - Authentication & Sessions
"""
from .router import router
from .service import AuthService

def init(db):
    """Initialize auth module"""
    AuthService.set_db(db)
    return router

__all__ = ['router', 'init', 'AuthService']
