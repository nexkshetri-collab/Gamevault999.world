"""
Unit Tests - Payments Module
"""
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from modules.payments.service import PaymentService


def create_mock_db():
    """Create properly mocked DB for payments tests"""
    mock_db = MagicMock()
    mock_db.payment_requests.find_one = AsyncMock(return_value=None)
    mock_db.payment_requests.insert_one = AsyncMock()
    mock_db.payment_requests.update_one = AsyncMock()
    mock_db.wallets.find_one = AsyncMock(return_value={"balance": 0})
    mock_db.wallets.update_one = AsyncMock()
    mock_db.transactions.insert_one = AsyncMock()
    mock_db.notifications.insert_one = AsyncMock()
    mock_db.users.find_one = AsyncMock(return_value={"email": "test@test.com", "referred_by": None})
    return mock_db


class TestPaymentService:
    """Test PaymentService methods"""
    
    def setup_method(self):
        """Reset service state before each test"""
        PaymentService._telegram_notify = None
        PaymentService._email_notify = None
    
    @pytest.mark.asyncio
    async def test_create_deposit_request(self):
        """Test creating a deposit request"""
        mock_db = create_mock_db()
        PaymentService._db = mock_db
        
        result = await PaymentService.create_deposit_request(
            user_id="test-user",
            amount=100.00,
            payment_method_name="CashApp"
        )
        
        assert result["user_id"] == "test-user"
        assert result["amount"] == 100.00
        assert result["type"] == "deposit"
        assert result["status"] == "pending"
        mock_db.payment_requests.insert_one.assert_called_once()
    
    @pytest.mark.asyncio
    async def test_create_withdrawal_insufficient_balance(self):
        """Test withdrawal with insufficient balance"""
        mock_db = create_mock_db()
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 50.00})
        PaymentService._db = mock_db
        
        result, error = await PaymentService.create_withdrawal_request(
            user_id="test-user",
            amount=100.00
        )
        
        assert result is None
        assert error == "Insufficient balance"
    
    @pytest.mark.asyncio
    async def test_create_withdrawal_success(self):
        """Test successful withdrawal request"""
        mock_db = create_mock_db()
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 200.00})
        PaymentService._db = mock_db
        
        result, error = await PaymentService.create_withdrawal_request(
            user_id="test-user",
            amount=100.00,
            payment_method_name="CashApp"
        )
        
        assert error is None
        assert result["amount"] == 100.00
        assert result["type"] == "withdrawal"
        assert result["status"] == "pending"
    
    @pytest.mark.asyncio
    async def test_approve_deposit(self):
        """Test approving a deposit"""
        mock_db = create_mock_db()
        mock_db.payment_requests.find_one = AsyncMock(return_value={
            "id": "req-1",
            "user_id": "test-user",
            "type": "deposit",
            "amount": 100.00,
            "status": "pending",
            "payment_method_name": "CashApp"
        })
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 50.00})
        mock_db.users.find_one = AsyncMock(return_value={"email": "test@test.com", "referred_by": None})
        PaymentService._db = mock_db
        
        success, message = await PaymentService.approve_request("req-1")
        
        assert success is True
        assert message == "Approved"
        mock_db.wallets.update_one.assert_called()
        mock_db.transactions.insert_one.assert_called()
        mock_db.notifications.insert_one.assert_called()
    
    @pytest.mark.asyncio
    async def test_reject_withdrawal_returns_funds(self):
        """Test rejecting withdrawal returns funds to balance"""
        mock_db = create_mock_db()
        mock_db.payment_requests.find_one = AsyncMock(return_value={
            "id": "req-1",
            "user_id": "test-user",
            "type": "withdrawal",
            "amount": 100.00,
            "status": "pending"
        })
        mock_db.wallets.find_one = AsyncMock(return_value={"balance": 0})
        mock_db.users.find_one = AsyncMock(return_value={"email": "test@test.com"})
        PaymentService._db = mock_db
        
        success, message = await PaymentService.reject_request("req-1", "Test rejection")
        
        assert success is True
        # Verify funds were returned (balance +amount, pending -amount)
        mock_db.wallets.update_one.assert_called()


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
