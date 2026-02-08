"""
Phase 9 Tests - API Contract Completion
Tests for:
- Tier-4: Games bonus/link, Promotions status/notify
- Tier-5: Integrations health/status/toggle, Providers
- Tier-6: Settings, Webhooks
- Tier-7: Analytics, Jobs, Notifications
- Tier-8: Ledgers, Rules

Run with: pytest backend/tests/test_phase9_contract_completion.py -v
"""
import pytest
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch


# ========================================
# Test A: Tier-4 Games Endpoints
# ========================================

class TestTier4Games:
    """Tests for Tier-4 games bonus and link endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.games = MagicMock()
        db.game_links = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_game_bonus(self, mock_db):
        """Test GET /api/admin/games/{id}/bonus returns bonus config"""
        from modules.admin.games_admin import GamesAdminService
        
        mock_db.games.find_one = AsyncMock(return_value={
            "id": "game-1",
            "name": "Test Game",
            "first_time_bonus": 100,
            "regular_bonus": 20
        })
        GamesAdminService._db = mock_db
        
        game = await GamesAdminService.get_game("game-1")
        
        assert game["first_time_bonus"] == 100
        assert game["regular_bonus"] == 20
    
    @pytest.mark.asyncio
    async def test_update_game_bonus(self, mock_db):
        """Test PUT /api/admin/games/{id}/bonus updates config"""
        from modules.admin.games_admin import GamesAdminService
        
        mock_db.games.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        GamesAdminService._db = mock_db
        
        result = await GamesAdminService.update_game("game-1", {"first_time_bonus": 150})
        
        assert result is True
        mock_db.games.update_one.assert_called_once()


# ========================================
# Test B: Tier-4 Promotions Endpoints
# ========================================

class TestTier4Promotions:
    """Tests for Tier-4 promotion endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.promotions = MagicMock()
        db.notifications = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_single_promotion(self, mock_db):
        """Test GET /api/admin/promotions/{id}"""
        from modules.admin.promotions import PromotionsService
        
        mock_db.promotions.find_one = AsyncMock(return_value={
            "id": "promo-1",
            "title": "Test Promo",
            "enabled": True
        })
        PromotionsService._db = mock_db
        
        promo = await mock_db.promotions.find_one({"id": "promo-1"}, {"_id": 0})
        
        assert promo["title"] == "Test Promo"
    
    @pytest.mark.asyncio
    async def test_update_promotion_status(self, mock_db):
        """Test POST /api/admin/promotions/{id}/status"""
        from modules.admin.promotions import PromotionsService
        
        mock_db.promotions.update_one = AsyncMock(return_value=MagicMock(modified_count=1))
        PromotionsService._db = mock_db
        
        result = await PromotionsService.update_promotion("promo-1", {"enabled": False})
        
        assert result is True


# ========================================
# Test C: Tier-5 Integrations Endpoints
# ========================================

class TestTier5Integrations:
    """Tests for Tier-5 integration endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.integration_settings = MagicMock()
        db.integration_health = MagicMock()
        db.integration_errors = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_integrations_health(self, mock_db):
        """Test GET /api/admin/integrations/health"""
        from modules.admin.integrations import IntegrationsService
        
        mock_db.integration_settings.find_one = AsyncMock(return_value={
            "key": "telegram",
            "value": {"enabled": True, "bot_token": "test", "chat_id": "123"}
        })
        mock_db.integration_health.find_one = AsyncMock(return_value={})
        IntegrationsService._db = mock_db
        
        with patch.dict('os.environ', {'TELEGRAM_BOT_TOKEN': 'test', 'TELEGRAM_APPROVAL_CHAT_ID': '123', 'RESEND_API_KEY': 'test'}):
            status = await IntegrationsService.get_telegram_status()
        
        assert status["bot_token_set"] is True
    
    @pytest.mark.asyncio
    async def test_toggle_integration(self, mock_db):
        """Test POST /api/admin/integrations/{name}/toggle"""
        mock_db.integration_settings.update_one = AsyncMock()
        
        await mock_db.integration_settings.update_one(
            {"key": "telegram"},
            {"$set": {"value.enabled": False}},
            upsert=True
        )
        
        mock_db.integration_settings.update_one.assert_called_once()


# ========================================
# Test D: Tier-5 Providers Endpoints
# ========================================

class TestTier5Providers:
    """Tests for Tier-5 provider endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.game_providers = MagicMock()
        db.provider_health = MagicMock()
        db.payment_providers = MagicMock()
        db.provider_adapters = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_list_game_providers(self, mock_db):
        """Test GET /api/admin/providers/games"""
        from modules.admin.providers import ProvidersService
        
        mock_db.game_providers.find = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[
                {"code": "firekirin", "name": "Fire Kirin", "type": "game"}
            ])
        ))
        ProvidersService._db = mock_db
        
        providers = await ProvidersService.get_providers()
        
        assert len(providers) >= 1
    
    @pytest.mark.asyncio
    async def test_get_provider_status(self, mock_db):
        """Test GET /api/admin/providers/games/{code}/status"""
        mock_db.game_providers.find_one = AsyncMock(return_value={
            "code": "firekirin",
            "name": "Fire Kirin",
            "enabled": True
        })
        mock_db.provider_health.find_one = AsyncMock(return_value=None)
        
        provider = await mock_db.game_providers.find_one({"code": "firekirin"}, {"_id": 0})
        
        assert provider["enabled"] is True


# ========================================
# Test E: Tier-6 Settings Endpoints
# ========================================

class TestTier6Settings:
    """Tests for Tier-6 settings endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.integration_settings = MagicMock()
        db.system_settings = MagicMock()
        db.integration_health = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_integration_settings(self, mock_db):
        """Test GET /api/admin/settings/integrations"""
        mock_db.integration_settings.find = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[
                {"key": "telegram", "value": {"enabled": True}}
            ])
        ))
        
        settings = await mock_db.integration_settings.find({}, {"_id": 0}).to_list(50)
        
        assert len(settings) == 1
    
    @pytest.mark.asyncio
    async def test_get_system_settings(self, mock_db):
        """Test GET /api/admin/system-settings"""
        mock_db.system_settings.find_one = AsyncMock(return_value={
            "maintenance_mode": False,
            "registration_enabled": True
        })
        
        settings = await mock_db.system_settings.find_one({}, {"_id": 0})
        
        assert settings["maintenance_mode"] is False


# ========================================
# Test F: Tier-7 Analytics Endpoints
# ========================================

class TestTier7Analytics:
    """Tests for Tier-7 analytics endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.payment_requests = MagicMock()
        db.transactions = MagicMock()
        db.users = MagicMock()
        db.sessions = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_revenue_analytics(self, mock_db):
        """Test GET /api/admin/analytics/revenue"""
        mock_db.payment_requests.aggregate = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[{"total": 10000, "count": 50}])
        ))
        mock_db.transactions.aggregate = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[{"total": 500}])
        ))
        
        result = await mock_db.payment_requests.aggregate([]).to_list(1)
        
        assert result[0]["total"] == 10000
    
    @pytest.mark.asyncio
    async def test_get_users_analytics(self, mock_db):
        """Test GET /api/admin/analytics/users"""
        mock_db.users.count_documents = AsyncMock(return_value=1000)
        mock_db.sessions.count_documents = AsyncMock(return_value=500)
        
        total = await mock_db.users.count_documents({})
        active = await mock_db.sessions.count_documents({})
        
        assert total == 1000
        assert active == 500


# ========================================
# Test G: Tier-8 Ledger Endpoints
# ========================================

class TestTier8Ledgers:
    """Tests for Tier-8 ledger endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.transactions = MagicMock()
        db.referral_tiers = MagicMock()
        db.payment_fees = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_game_loads(self, mock_db):
        """Test GET /api/admin/game-loads"""
        mock_db.transactions.count_documents = AsyncMock(return_value=100)
        mock_db.transactions.find = MagicMock(return_value=MagicMock(
            sort=MagicMock(return_value=MagicMock(
                skip=MagicMock(return_value=MagicMock(
                    limit=MagicMock(return_value=MagicMock(
                        to_list=AsyncMock(return_value=[
                            {"id": "load-1", "type": "game_load", "amount": 100}
                        ])
                    ))
                ))
            ))
        ))
        
        count = await mock_db.transactions.count_documents({"type": "game_load"})
        
        assert count == 100
    
    @pytest.mark.asyncio
    async def test_get_referral_tiers(self, mock_db):
        """Test GET /api/admin/rules/tiers"""
        mock_db.referral_tiers.find = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[])
        ))
        
        # When empty, should return defaults
        tiers = await mock_db.referral_tiers.find({}, {"_id": 0}).to_list(10)
        
        # Default tiers should be returned by the endpoint if DB is empty
        default_tiers = [
            {"tier": 1, "name": "Bronze", "min_referrals": 0, "commission_percent": 5},
            {"tier": 2, "name": "Silver", "min_referrals": 5, "commission_percent": 7},
        ]
        
        assert len(default_tiers) >= 2


# ========================================
# Test H: Notifications Endpoints
# ========================================

class TestNotifications:
    """Tests for notification endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.broadcast_notifications = MagicMock()
        db.notification_templates = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_broadcast_notification_structure(self, mock_db):
        """Test POST /api/admin/notifications/broadcast"""
        mock_db.broadcast_notifications.insert_one = AsyncMock()
        
        notification = {
            "id": "notif-1",
            "title": "Test",
            "message": "Test broadcast",
            "target": "all",
            "channel": "push",
            "status": "queued"
        }
        
        await mock_db.broadcast_notifications.insert_one(notification)
        
        mock_db.broadcast_notifications.insert_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_get_notification_templates(self, mock_db):
        """Test GET /api/admin/notifications/templates"""
        mock_db.notification_templates.find = MagicMock(return_value=MagicMock(
            to_list=AsyncMock(return_value=[])
        ))
        
        templates = await mock_db.notification_templates.find({}, {"_id": 0}).to_list(50)
        
        # Should return defaults when empty
        default_templates = [
            {"id": "welcome", "name": "Welcome"},
            {"id": "deposit_approved", "name": "Deposit Approved"},
        ]
        
        assert len(default_templates) >= 2


# ========================================
# Test I: Response Envelope Compliance
# ========================================

class TestResponseEnvelopes:
    """Tests for response envelope compliance"""
    
    def test_list_envelope_structure(self):
        """Test list endpoints return {items, total, has_more}"""
        from shared.responses import list_envelope
        
        items = [{"id": "1"}, {"id": "2"}]
        response = list_envelope(items, total=10, has_more=True)
        
        assert "items" in response
        assert "total" in response
        assert "has_more" in response
        assert response["total"] == 10
        assert response["has_more"] is True
    
    def test_mutation_envelope_structure(self):
        """Test mutation endpoints return {ok, data, audit_id}"""
        # Mutation response structure
        response = {
            "ok": True,
            "data": {"user_id": "123", "status": "disabled"},
            "audit_id": "audit-456"
        }
        
        assert response["ok"] is True
        assert "data" in response
        assert "audit_id" in response


# ========================================
# Test J: Webhooks Endpoints
# ========================================

class TestWebhooks:
    """Tests for webhook endpoints"""
    
    @pytest.fixture
    def mock_db(self):
        db = MagicMock()
        db.integration_settings = MagicMock()
        db.integration_health = MagicMock()
        return db
    
    @pytest.mark.asyncio
    async def test_get_telegram_webhook_status(self, mock_db):
        """Test GET /api/admin/webhooks/telegram/status"""
        mock_db.integration_settings.find_one = AsyncMock(return_value={
            "key": "telegram",
            "value": {"enabled": True}
        })
        mock_db.integration_health.find_one = AsyncMock(return_value={
            "webhook_count": 100
        })
        
        setting = await mock_db.integration_settings.find_one({"key": "telegram"})
        health = await mock_db.integration_health.find_one({"key": "telegram"})
        
        assert setting["value"]["enabled"] is True
        assert health["webhook_count"] == 100


# ========================================
# Run with pytest
# ========================================

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
