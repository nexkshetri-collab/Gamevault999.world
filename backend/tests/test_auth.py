"""
Unit Tests - Auth Module
"""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from modules.auth.service import AuthService


class TestAuthService:
    """Test AuthService methods"""
    
    def test_hash_password(self):
        """Test password hashing"""
        password = "TestPass123!"
        hashed = AuthService.hash_password(password)
        assert hashed != password
        assert len(hashed) > 50  # bcrypt hash is long
    
    def test_verify_password_correct(self):
        """Test password verification with correct password"""
        password = "TestPass123!"
        hashed = AuthService.hash_password(password)
        assert AuthService.verify_password(password, hashed) is True
    
    def test_verify_password_incorrect(self):
        """Test password verification with wrong password"""
        password = "TestPass123!"
        hashed = AuthService.hash_password(password)
        assert AuthService.verify_password("WrongPass", hashed) is False
    
    def test_generate_referral_code(self):
        """Test referral code generation"""
        code1 = AuthService.generate_referral_code()
        code2 = AuthService.generate_referral_code()
        
        assert len(code1) == 8
        assert len(code2) == 8
        assert code1 != code2  # Should be unique
        assert code1.isalnum()
    
    @pytest.mark.asyncio
    async def test_login_user_not_found(self):
        """Test login with non-existent user"""
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value=None)
        AuthService._db = mock_db
        
        user, session_id, error = await AuthService.login("nonexistent", "password")
        
        assert user is None
        assert session_id is None
        assert error == "Invalid credentials"
    
    @pytest.mark.asyncio
    async def test_login_disabled_user(self):
        """Test login with disabled user"""
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={
            "id": "test-id",
            "username": "testuser",
            "disabled": True,
            "password_hash": AuthService.hash_password("Test123!")
        })
        AuthService._db = mock_db
        
        user, session_id, error = await AuthService.login("testuser", "Test123!")
        
        assert user is None
        assert error == "Account disabled"
    
    @pytest.mark.asyncio
    async def test_login_wrong_password(self):
        """Test login with wrong password"""
        mock_db = MagicMock()
        mock_db.users.find_one = AsyncMock(return_value={
            "id": "test-id",
            "username": "testuser",
            "disabled": False,
            "password_hash": AuthService.hash_password("CorrectPass!")
        })
        AuthService._db = mock_db
        
        user, session_id, error = await AuthService.login("testuser", "WrongPass!")
        
        assert user is None
        assert error == "Invalid credentials"


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
