"""
Wallet Module - Balance & Transactions
"""
from .router import router
from .service import WalletService
from .atomic_service import AtomicWalletService

def init(db):
    """Initialize wallet module"""
    WalletService.set_db(db)
    AtomicWalletService.set_db(db)
    return router

__all__ = ['router', 'init', 'WalletService', 'AtomicWalletService']
