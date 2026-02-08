"""
Unit Tests - Wallet Module
"""
import pytest
from unittest.mock import AsyncMock, MagicMock
from modules.wallet.service import WalletService


class TestWalletService:
    """Test WalletService methods"""
    
    @pytest.mark.asyncio
    async def test_get_balance_existing_wallet(self):
        """Test getting balance for existing wallet"""
        mock_db = MagicMock()
        mock_db.wallets.find_one = AsyncMock(return_value={
            "user_id": "test-user",
            "balance": 100.50,
            "play_credits": 25.00,
            "pending": 10.00,
            "locked_commission": 5.00
        })
        WalletService._db = mock_db
        
        result = await WalletService.get_balance("test-user")
        
        assert result["balance"] == 100.50
        assert result["play_credits"] == 25.00
        assert result["pending"] == 10.00
        assert result["locked_commission"] == 5.00
        assert result["total"] == 125.50  # balance + play_credits
    
    @pytest.mark.asyncio
    async def test_get_balance_new_wallet(self):
        """Test getting balance creates new wallet if not exists"""
        mock_db = MagicMock()
        mock_db.wallets.find_one = AsyncMock(return_value=None)
        mock_db.wallets.insert_one = AsyncMock()
        WalletService._db = mock_db
        
        result = await WalletService.get_balance("new-user")
        
        assert result["balance"] == 0
        assert result["play_credits"] == 0
        mock_db.wallets.insert_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_get_transactions(self):
        """Test getting transaction history"""
        mock_cursor = MagicMock()
        mock_cursor.sort = MagicMock(return_value=mock_cursor)
        mock_cursor.limit = MagicMock(return_value=mock_cursor)
        mock_cursor.to_list = AsyncMock(return_value=[
            {"id": "txn1", "type": "deposit", "amount": 100},
            {"id": "txn2", "type": "withdrawal", "amount": -50}
        ])
        
        mock_db = MagicMock()
        mock_db.transactions.find = MagicMock(return_value=mock_cursor)
        WalletService._db = mock_db
        
        result = await WalletService.get_transactions("test-user", limit=50)
        
        assert len(result) == 2
        assert result[0]["type"] == "deposit"
    
    @pytest.mark.asyncio
    async def test_deduct_balance_sufficient(self):
        """Test deducting balance when sufficient funds"""
        mock_db = MagicMock()
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 100.00})
        mock_db.wallets.update_one = AsyncMock()
        WalletService._db = mock_db
        
        result = await WalletService.deduct_balance("test-user", 50.00)
        
        assert result is True
        mock_db.wallets.update_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_deduct_balance_insufficient(self):
        """Test deducting balance when insufficient funds"""
        mock_db = MagicMock()
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 25.00})
        WalletService._db = mock_db
        
        result = await WalletService.deduct_balance("test-user", 50.00)
        
        assert result is False


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
