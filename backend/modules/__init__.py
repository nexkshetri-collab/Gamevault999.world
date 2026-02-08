"""
A25 Platform Modules
All feature modules - clean modular architecture
"""
from . import auth
from . import wallet
from . import payments
from . import games
from . import referrals
from . import notifications
from . import admin

__all__ = [
    'auth',
    'wallet', 
    'payments',
    'games',
    'referrals',
    'notifications',
    'admin',
]
