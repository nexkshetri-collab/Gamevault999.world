"""
Test Configuration
"""
import pytest
import sys
from pathlib import Path

# Add backend to path
backend_path = Path(__file__).parent.parent
sys.path.insert(0, str(backend_path))


@pytest.fixture
def mock_db():
    """Create a mock database"""
    from unittest.mock import MagicMock, AsyncMock
    
    db = MagicMock()
    
    # Default async returns
    db.users.find_one = AsyncMock(return_value=None)
    db.users.insert_one = AsyncMock()
    db.users.update_one = AsyncMock()
    db.wallets.find_one = AsyncMock(return_value=None)
    db.wallets.update_one = AsyncMock()
    db.transactions.insert_one = AsyncMock()
    db.sessions.insert_one = AsyncMock()
    
    return db
