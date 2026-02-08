# System3 (Neon Hub) - Payment Management Platform

## Original Problem Statement
Full-stack payment management application with:
1. **Atomic Wallet Service** - Idempotent wallet operations (credits, debits, holds)
2. **Payment Lifecycle** - Deposit approvals, withdrawal completion logic
3. **Reviewer Dispatch** - Automatic routing to Telegram/Webhook reviewers
4. **Walletless Webhook Orders** - External orders without wallet impact
5. **Game Provider Persistence** - Store sync status from third-party APIs

## Architecture

### Backend (FastAPI)
- **Location**: `/app/backend/`
- **Entry**: `server.py` -> `main.py`
- **Port**: 8001 (via supervisor)
- **Database**: MongoDB (localhost:27017, DB: mvp_db)

### Frontend (React + Craco)
- **Location**: `/app/frontend/`
- **Port**: 3000 (via supervisor)
- **Framework**: React with Tailwind CSS, Shadcn/UI components

### Key Modules
- `modules/auth/` - Authentication (JWT-based)
- `modules/wallet/` - Wallet & AtomicWalletService
- `modules/payments/` - Deposit/Withdrawal management
- `modules/admin/` - Admin operations
- `modules/games/` - Game provider integration
- `modules/webhooks/` - External webhook orders
- `services/reviewer_dispatcher.py` - Telegram/Webhook notifications

## What's Been Implemented

### Session - Dec 2025 (Latest)
- [x] Fixed Game Automation API integration
  - Token sent as query parameter (not body/header)
  - Accepts HTTP 201 as success
  - Uses `game_id` enum values and `username_hint`
- [x] Removed all hardcoded/mock game providers
- [x] Game accounts now created via real provider API
- [x] Tested with `https://automation.joycegames.vip` API
- [x] All 3 test games created and linked to Fire Kirin provider

### Previous Session
- [x] AtomicWalletService for idempotent operations
- [x] Payment lifecycle refactor
- [x] ReviewerDispatcher integration
- [x] Telegram proof image handling
- [x] Test user creation (admin, testuser)

## Game Automation API Configuration
```
AUTOMATION_BASE_URL=https://automation.joycegames.vip
AUTOMATION_TOKEN=<YOUR_AUTOMATION_TOKEN>
AUTOMATION_CREATE_ENDPOINT=/api/game/create-account/
AUTOMATION_LOAD_ENDPOINT=/api/game/recharge/
AUTOMATION_REDEEM_ENDPOINT=/api/game/redeem/
AUTOMATION_GET_USER_BALANCE_ENDPOINT=/api/game/get-balance/{game_id}/{user_id}/
```

### Valid Game IDs (from API)
`juwa`, `gamer_room`, `lasvegassweeps`, `game_vault`, `orionstars`, `cash_machine`, `yolo`, `juwa2`, `vegas_roll`, `milkyway`, `firekirin`

## Test Credentials
- **Admin**: username: `admin`, password: `Admin@123456`
- **User**: username: `testuser`, password: `Test@123456`

## API Endpoints
- `GET /api/health` - Health check
- `POST /api/auth/login` - Login (username/password)
- `POST /api/auth/signup` - Register new user
- `GET /api/auth/me` - Get current user
- `POST /api/payments/deposit` - Create deposit request
- `POST /api/payments/withdraw` - Create withdrawal request
- `GET /api/admin/requests` - List pending requests (admin)
- `POST /api/admin/requests/{id}/approve` - Approve request
- `POST /api/admin/requests/{id}/set-paid` - Complete withdrawal
- `GET /api/games` - List available games
- `POST /api/games/create-account` - Create game account (calls provider API)
- `GET /api/games/accounts` - List user's game accounts

## Known Issues
- Telegram API shows 409 conflicts (bot token may be used elsewhere) - LOW priority

## Backlog
- None - all requested features implemented and tested

## Preview URL
https://<YOUR_AUTOMATION_TOKEN>.preview.emergentagent.com
