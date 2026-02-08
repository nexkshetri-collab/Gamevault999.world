"""
Unit Tests - Admin Module
"""
import pytest
from unittest.mock import AsyncMock, MagicMock
from modules.admin.users import AdminUsersService
from modules.admin.analytics import AnalyticsService
from modules.admin.security import SecurityService


class TestAdminUsersService:
    """Test AdminUsersService methods"""
    
    def test_hash_password(self):
        """Test password hashing"""
        hashed = AdminUsersService.hash_password("TestPass123!")
        assert hashed != "TestPass123!"
        assert len(hashed) > 50
    
    @pytest.mark.asyncio
    async def test_get_users(self):
        """Test getting users list"""
        mock_cursor = MagicMock()
        mock_cursor.limit = MagicMock(return_value=mock_cursor)
        mock_cursor.to_list = AsyncMock(return_value=[
            {"id": "1", "username": "user1"},
            {"id": "2", "username": "user2"}
        ])
        
        mock_db = MagicMock()
        mock_db.users.find = MagicMock(return_value=mock_cursor)
        AdminUsersService._db = mock_db
        
        result = await AdminUsersService.get_users()
        
        assert len(result) == 2
    
    @pytest.mark.asyncio
    async def test_adjust_wallet(self):
        """Test wallet adjustment"""
        mock_db = MagicMock()
        mock_db.wallets.update_one = AsyncMock()
        mock_db.transactions.insert_one = AsyncMock()
        AdminUsersService._db = mock_db
        
        result = await AdminUsersService.adjust_wallet(
            "test-user", 50.00, "cash", "Test adjustment"
        )
        
        assert result["amount"] == 50.00
        assert result["type"] == "admin_adjustment"


class TestAnalyticsService:
    """Test AnalyticsService methods"""
    
    @pytest.mark.asyncio
    async def test_get_dashboard_stats(self):
        """Test getting dashboard statistics"""
        mock_db = MagicMock()
        mock_db.users.count_documents = AsyncMock(return_value=100)
        mock_db.payment_requests.count_documents = AsyncMock(return_value=50)
        mock_db.payment_requests.aggregate = MagicMock(return_value=AsyncMock(
            to_list=AsyncMock(return_value=[{"total": 5000}])
        ))
        AnalyticsService._db = mock_db
        
        result = await AnalyticsService.get_dashboard_stats()
        
        assert result["total_users"] == 100
    
    @pytest.mark.asyncio
    async def test_get_wallets_summary(self):
        """Test getting wallets summary"""
        mock_db = MagicMock()
        mock_db.wallets.aggregate = MagicMock(return_value=AsyncMock(
            to_list=AsyncMock(return_value=[{
                "total_cash": 10000,
                "total_play_credits": 500,
                "total_pending": 200,
                "total_locked": 100
            }])
        ))
        AnalyticsService._db = mock_db
        
        result = await AnalyticsService.get_wallets_summary()
        
        assert result["total_cash"] == 10000
        assert result["combined_total"] == 10500


class TestSecurityService:
    """Test SecurityService methods"""
    
    @pytest.mark.asyncio
    async def test_get_status(self):
        """Test getting security status"""
        mock_db = MagicMock()
        mock_db.blocked_ips.count_documents = AsyncMock(return_value=5)
        mock_db.rate_limit_logs.count_documents = AsyncMock(return_value=100)
        SecurityService._db = mock_db
        
        result = await SecurityService.get_status()
        
        assert result["blocked_ips"] == 5
        assert result["status"] == "active"
    
    @pytest.mark.asyncio
    async def test_block_ip(self):
        """Test blocking an IP"""
        mock_db = MagicMock()
        mock_db.blocked_ips.insert_one = AsyncMock()
        SecurityService._db = mock_db
        
        result = await SecurityService.block_ip("192.168.1.1", "Suspicious activity")
        
        assert result["ip"] == "192.168.1.1"
        assert result["reason"] == "Suspicious activity"
    
    @pytest.mark.asyncio
    async def test_unblock_ip(self):
        """Test unblocking an IP"""
        mock_db = MagicMock()
        mock_db.blocked_ips.delete_one = AsyncMock(return_value=MagicMock(deleted_count=1))
        SecurityService._db = mock_db
        
        result = await SecurityService.unblock_ip("192.168.1.1")
        
        assert result is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
