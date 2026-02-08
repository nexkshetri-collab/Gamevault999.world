"""
Games Module - Game Accounts, Load, Redeem
"""
from .router import router
from .service import GameService

def init(db, get_rules_fn=None):
    """Initialize games module"""
    GameService.set_db(db)
    if get_rules_fn:
        GameService.set_rules_fn(get_rules_fn)
    return router

__all__ = ['router', 'init', 'GameService']
