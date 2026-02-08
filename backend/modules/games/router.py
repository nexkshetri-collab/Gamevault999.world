"""
Games Router - /api/games/* endpoints
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Header
from pydantic import BaseModel
from typing import Optional
from .service import GameService, AVAILABLE_GAMES
from shared.auth_deps import get_current_user
from shared.idempotency import check_idempotency, save_idempotency

router = APIRouter(prefix="/api/games", tags=["Games"])


class LoadCreditsRequest(BaseModel):
    game_id: str
    amount: float


class RedeemCreditsRequest(BaseModel):
    game_id: str
    # Note: amount is NOT accepted - full balance is redeemed automatically


class CreateAccountRequest(BaseModel):
    game_id: str


@router.get("/list")
async def get_games_list(user_id: str = Depends(get_current_user)):
    """Get list of available games"""
    games = await GameService.get_games_list(user_id)
    return {"games": games}


@router.get("")
async def get_games(user_id: str = Depends(get_current_user)):
    """Get list of available games (alias for /list)"""
    games = await GameService.get_games_list(user_id)
    return games  # Return as array for backwards compatibility


@router.get("/accounts")
async def get_my_game_accounts(user_id: str = Depends(get_current_user)):
    """Get my game accounts"""
    accounts = await GameService.get_user_game_accounts(user_id)
    return {"accounts": accounts}


@router.post("/create-account")
async def create_game_account(
    game_id: Optional[str] = Query(None),
    request: Optional[CreateAccountRequest] = None,
    user_id: str = Depends(get_current_user)
):
    """Create game account - accepts query param or JSON body"""
    gid = game_id or (request.game_id if request else None)
    if not gid:
        raise HTTPException(400, "game_id is required")
    account, error = await GameService.create_game_account(user_id, gid)
    if error:
        raise HTTPException(400, error)
    return account


@router.post("/load")
async def load_credits(
    request: LoadCreditsRequest,
    user_id: str = Depends(get_current_user),
    x_idempotency_key: str = Header(..., alias="X-Idempotency-Key")
):
    """Load credits to game"""
    # PATCH15: Idempotency check (required for game mutations)
    cached = await check_idempotency(
        idempotency_key=x_idempotency_key,
        admin_id="",
        endpoint="/api/games/load",
        user_id=user_id
    )
    if cached:
        return cached

    result, error = await GameService.load_credits(user_id, request.game_id, request.amount)
    if error:
        raise HTTPException(400, error)
    # PATCH15: Cache successful response for idempotent replay
    _resp = result
    await save_idempotency(
        idempotency_key=x_idempotency_key,
        admin_id="",
        endpoint="/api/games/load",
        response=_resp,
        status_code=200,
        user_id=user_id
    )
    return _resp


@router.post("/redeem")
async def redeem_credits(
    request: RedeemCreditsRequest,
    user_id: str = Depends(get_current_user),
    x_idempotency_key: str = Header(..., alias="X-Idempotency-Key")
):
    """
    Redeem credits from game to wallet.
    
    ⚠️ FULL REDEMPTION ONLY - No partial amounts allowed.
    The entire game balance is redeemed when >= 3x of last load.
    Balance exceeding 10x of last load is VOIDED.
    """
    # PATCH15: Idempotency check (required for game mutations)
    cached = await check_idempotency(
        idempotency_key=x_idempotency_key,
        admin_id="",
        endpoint="/api/games/redeem",
        user_id=user_id
    )
    if cached:
        return cached

    result, error = await GameService.redeem_credits(user_id, request.game_id)
    if error:
        raise HTTPException(400, error)
    # PATCH15: Cache successful response for idempotent replay
    _resp = result
    await save_idempotency(
        idempotency_key=x_idempotency_key,
        admin_id="",
        endpoint="/api/games/redeem",
        response=_resp,
        status_code=200,
        user_id=user_id
    )
    return _resp


@router.get("/balance/{game_id}")
async def get_game_balance(
    game_id: str,
    user_id: str = Depends(get_current_user)
):
    """Get game balance"""
    balance = await GameService.get_game_balance(user_id, game_id)
    if balance is None:
        raise HTTPException(404, "Game account not found")
    return {"balance": balance}


@router.get("/available")
async def get_available_games():
    """Get list of available games (public)"""
    return {"games": AVAILABLE_GAMES}


@router.get("/balance")
async def get_game_balances(
    game_id: Optional[str] = Query(None),
    user_id: str = Depends(get_current_user)
):
    """Get game balance(s) - single game or all if game_id omitted"""
    if game_id:
        balance = await GameService.get_game_balance(user_id, game_id)
        return {"game_id": game_id, "balance": balance or 0}
    
    # Return all game account balances
    accounts = await GameService.get_user_game_accounts(user_id)
    balances = {}
    for acc in accounts:
        gid = acc.get("game_id") or acc.get("provider")
        balances[gid] = acc.get("balance", 0)
    return {"balances": balances, "accounts": accounts}


@router.get("/history")
async def get_game_history(
    game_id: Optional[str] = Query(None),
    limit: int = Query(50, le=100),
    user_id: str = Depends(get_current_user)
):
    """Get game transaction history"""
    query = {
        "user_id": user_id,
        "type": {"$in": ["game_load", "game_redeem", "load", "redeem"]}
    }
    if game_id:
        query["game_id"] = game_id
    
    transactions = await GameService._db.transactions.find(
        query, {"_id": 0}
    ).sort("created_at", -1).limit(limit).to_list(limit)
    
    return {"history": transactions, "transactions": transactions}


@router.get("/rules/{game_id}")
async def get_game_rules(
    game_id: str,
    user_id: str = Depends(get_current_user)
):
    """Get rules for a specific game"""
    # Check if game exists
    game = await GameService._db.games.find_one({"id": game_id}, {"_id": 0})
    
    # Get general game rules
    rules = await GameService._db.settings.find_one({"type": "game_rules"}, {"_id": 0})
    if not rules:
        rules = {
            "min_load": 10,
            "max_load": 1000,
            "min_multiplier": 1,
            "max_multiplier": 10
        }
    
    # Get game-specific rules if any
    game_rules = {}
    if game:
        game_rules = game.get("rules", {})
    
    return {
        "game_id": game_id,
        "game": game,
        "rules": {**rules, **game_rules}
    }


@router.get("/rules")
async def get_public_game_rules():
    """Public game rules endpoint"""
    if GameService._db is not None:
        rules = await GameService._db.settings.find_one({"type": "game_rules"}, {"_id": 0})
    else:
        rules = None
    if not rules:
        rules = {
            "min_load": 10,
            "max_load": 1000,
            "min_multiplier": 1,
            "max_multiplier": 10
        }
    return rules
