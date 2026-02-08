"""
Unit Tests - Referrals Module
"""
import pytest
from unittest.mock import AsyncMock, MagicMock
from modules.referrals.service import ReferralService, DEFAULT_TIERS


class TestReferralService:
    """Test ReferralService methods"""
    
    def test_default_tiers_exist(self):
        """Test that default tiers are defined"""
        assert len(DEFAULT_TIERS) == 6
        assert DEFAULT_TIERS[0]["name"] == "Starter"
        assert DEFAULT_TIERS[-1]["name"] == "Diamond"
        
        # Verify commission rates increase with tier
        rates = [t["commission_percent"] for t in DEFAULT_TIERS]
        assert rates == sorted(rates)
    
    @pytest.mark.asyncio
    async def test_get_user_stats(self):
        """Test getting user referral stats"""
        mock_cursor = MagicMock()
        mock_cursor.sort = MagicMock(return_value=mock_cursor)
        mock_cursor.to_list = AsyncMock(return_value=DEFAULT_TIERS)
        
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={
            "id": "test-user",
            "referral_code": "ABC123",
            "tier": "starter"
        })
        mock_db.users.count_documents = AsyncMock(return_value=5)
        mock_db.wallets.find_one = AsyncMock(return_value={"locked_commission": 10.00})
        mock_db.referral_tiers.find = MagicMock(return_value=mock_cursor)
        mock_db.transactions.aggregate = MagicMock(return_value=AsyncMock(to_list=AsyncMock(return_value=[])))
        ReferralService._db = mock_db
        
        result = await ReferralService.get_user_stats("test-user")
        
        assert result["referral_code"] == "ABC123"
        assert result["referral_count"] == 5
        assert result["locked_commission"] == 10.00
    
    @pytest.mark.asyncio
    async def test_get_tiers_from_db(self):
        """Test getting tiers from database"""
        custom_tiers = [
            {"name": "Bronze", "min_referrals": 0, "commission_percent": 5}
        ]
        
        mock_cursor = MagicMock()
        mock_cursor.sort = MagicMock(return_value=mock_cursor)
        mock_cursor.to_list = AsyncMock(return_value=custom_tiers)
        
        mock_db = MagicMock()
        mock_db.referral_tiers.find = MagicMock(return_value=mock_cursor)
        ReferralService._db = mock_db
        
        result = await ReferralService.get_tiers()
        
        assert result == custom_tiers
    
    @pytest.mark.asyncio
    async def test_get_tiers_fallback_to_default(self):
        """Test fallback to default tiers when DB is empty"""
        mock_cursor = MagicMock()
        mock_cursor.sort = MagicMock(return_value=mock_cursor)
        mock_cursor.to_list = AsyncMock(return_value=[])
        
        mock_db = MagicMock()
        mock_db.referral_tiers.find = MagicMock(return_value=mock_cursor)
        ReferralService._db = mock_db
        
        result = await ReferralService.get_tiers()
        
        assert result == DEFAULT_TIERS
    
    @pytest.mark.asyncio
    async def test_set_custom_commission(self):
        """Test setting custom commission rate"""
        mock_db = MagicMock()
        mock_db.users.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        ReferralService._db = mock_db
        
        result = await ReferralService.set_custom_commission("test-user", 15.0)
        
        assert result is True
        mock_db.users.update_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_reset_to_tier_default(self):
        """Test resetting user to tier-based commission"""
        mock_db = MagicMock()
        mock_db.users.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        ReferralService._db = mock_db
        
        result = await ReferralService.reset_to_tier_default("test-user")
        
        assert result is True


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
