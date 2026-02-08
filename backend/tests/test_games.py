"""
Unit Tests - Games Module
"""
import pytest
from unittest.mock import AsyncMock, MagicMock
from modules.games.service import GameService, AVAILABLE_GAMES, DEFAULT_GAMES


def create_mock_db():
    """Create a properly mocked DB for games tests"""
    mock_db = MagicMock()
    mock_db.game_accounts.find_one = AsyncMock(return_value=None)
    
    # Mock the games collection for _get_available_games
    mock_games_cursor = MagicMock()
    mock_games_cursor.to_list = AsyncMock(return_value=[])  # Returns empty, falls back to DEFAULT_GAMES
    mock_db.games.find = MagicMock(return_value=mock_games_cursor)
    
    return mock_db


class TestGameService:
    """Test GameService methods"""
    
    def setup_method(self):
        """Reset cache before each test"""
        GameService._games_cache = None
        GameService._cache_time = None
    
    def test_available_games_exist(self):
        """Test that available games are defined"""
        assert len(AVAILABLE_GAMES) > 0
        assert all("id" in g for g in AVAILABLE_GAMES)
        assert all("name" in g for g in AVAILABLE_GAMES)
    
    @pytest.mark.asyncio
    async def test_get_games_list(self):
        """Test getting games list with user accounts"""
        mock_db = create_mock_db()
        GameService._db = mock_db
        
        result = await GameService.get_games_list("test-user")
        
        assert len(result) == len(DEFAULT_GAMES)
        assert all(g["has_account"] is False for g in result)
    
    @pytest.mark.asyncio
    async def test_create_game_account_already_exists(self):
        """Test creating account that already exists"""
        mock_db = create_mock_db()
        mock_db.game_accounts.find_one = AsyncMock(return_value={"id": "existing"})
        GameService._db = mock_db
        
        result, error = await GameService.create_game_account("test-user", "fire_kirin")
        
        assert result is None
        assert error == "Account already exists for this game"
    
    @pytest.mark.asyncio
    async def test_create_game_account_invalid_game(self):
        """Test creating account for invalid game"""
        mock_db = create_mock_db()
        mock_db.game_accounts.find_one = AsyncMock(return_value=None)
        GameService._db = mock_db
        
        result, error = await GameService.create_game_account("test-user", "invalid_game")
        
        assert result is None
        assert error == "Game not found"
    
    @pytest.mark.asyncio
    async def test_load_credits_insufficient_balance(self):
        """Test loading credits with insufficient wallet balance"""
        mock_db = create_mock_db()
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 5.00})
        GameService._db = mock_db
        
        result, error = await GameService.load_credits("test-user", "fire_kirin", 100.00)
        
        assert result is None
        assert error == "Insufficient balance"
    
    @pytest.mark.asyncio
    async def test_load_credits_first_time_bonus(self):
        """Test first-time load bonus"""
        mock_db = create_mock_db()
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 200.00})
        mock_db.game_accounts.find_one = AsyncMock(return_value={
            "user_id": "test-user",
            "game_id": "fire_kirin",
            "first_load_used": False,
            "balance": 0
        })
        mock_db.wallets.update_one = AsyncMock()
        mock_db.game_accounts.update_one = AsyncMock()
        mock_db.transactions.insert_one = AsyncMock()
        GameService._db = mock_db
        
        result, error = await GameService.load_credits("test-user", "fire_kirin", 100.00)
        
        assert error is None
        assert result["is_first_load"] is True
        assert result["bonus"] == 100.00  # 100% first time bonus
        assert result["amount_loaded"] == 200.00  # 100 + 100 bonus
    
    @pytest.mark.asyncio
    async def test_redeem_credits_insufficient_game_balance(self):
        """Test redeeming with insufficient game balance"""
        mock_db = create_mock_db()
        mock_db.game_accounts.find_one = AsyncMock(return_value={"balance": 50.00})
        GameService._db = mock_db
        
        result, error = await GameService.redeem_credits("test-user", "fire_kirin", 100.00)
        
        assert result is None
        assert error == "Insufficient game balance"
    
    @pytest.mark.asyncio
    async def test_redeem_credits_with_fee(self):
        """Test redeeming credits applies 5% fee"""
        mock_db = create_mock_db()
        mock_db.game_accounts.find_one = AsyncMock(return_value={"balance": 200.00})
        mock_db.game_accounts.update_one = AsyncMock()
        mock_db.wallets.update_one = AsyncMock()
        mock_db.transactions.insert_one = AsyncMock()
        GameService._db = mock_db
        
        result, error = await GameService.redeem_credits("test-user", "fire_kirin", 100.00)
        
        assert error is None
        assert result["amount_redeemed"] == 100.00
        assert result["fee"] == 5.00  # 5% fee
        assert result["wallet_credited"] == 95.00


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
