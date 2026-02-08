# Final Smoke Tests - MVP A25

## Prerequisites
- Backend running on port 8001
- Frontend running on port 3000
- MongoDB running

## Test Results: ✅ PASSED

### 1. Auth Flow ✅
```bash
# Signup
curl -X POST http://localhost:8001/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","password":"test123456","email":"test@example.com"}'
# Expected: session_id + user object with referral_code

# Login
curl -X POST http://localhost:8001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","password":"test123456"}'
# Expected: session_id + user object
```

### 2. Wallet Balance ✅
```bash
curl http://localhost:8001/api/wallet/balance \
  -H "Authorization: Bearer <session_id>"
# Expected: { balance, pending, available }
```

### 3. Payment Methods ✅
```bash
# Admin create method
curl -X POST http://localhost:8001/api/v1/admin/payment-methods \
  -H "Content-Type: application/json" \
  -H "X-Admin-ID: admin" \
  -d '{"flow":"deposit","method":"cashapp","title":"CashApp","method_details":"$cashtag","note":"Send here","bonus_or_fee":{"type":"none","value":0},"is_enabled":true}'

# Client get methods
curl http://localhost:8001/api/v1/portal/payment-methods?flow=deposit \
  -H "Authorization: Bearer <session_id>"
# Expected: { payment_methods: [...] }
```

### 4. Deposit Request → Approval ✅
```bash
# Create deposit
curl -X POST http://localhost:8001/api/requests/deposit \
  -H "Authorization: Bearer <session_id>" \
  -H "Content-Type: application/json" \
  -d '{"payment_method_id":"<pm_id>","amount":50.0}'
# Expected: request_id, status: pending

# Admin approve
curl -X POST http://localhost:8001/api/admin/requests/<request_id>/approve
# Expected: success: true, status: approved

# Verify balance increased
curl http://localhost:8001/api/wallet/balance -H "Authorization: Bearer <session_id>"
```

### 5. Withdrawal Request → Approval ✅
```bash
# Create withdrawal
curl -X POST http://localhost:8001/api/requests/withdraw \
  -H "Authorization: Bearer <session_id>" \
  -H "Content-Type: application/json" \
  -d '{"payment_method_id":"<pm_id>","amount":15.0,"payout_details":{"cashtag":"$myuser"}}'
# Expected: request_id, status: pending, balance.pending increased

# Admin approve
curl -X POST http://localhost:8001/api/admin/requests/<request_id>/approve
# Expected: balance decreased by amount
```

### 6. Games Flow ✅
```bash
# Create account
curl -X POST http://localhost:8001/api/games/create-account \
  -H "Authorization: Bearer <session_id>" \
  -H "Content-Type: application/json" -d '{}'
# Expected: account_id

# Load credits
curl -X POST http://localhost:8001/api/games/load \
  -H "Authorization: Bearer <session_id>" \
  -H "Content-Type: application/json" -d '{"amount":20}'
# Expected: wallet_balance decreased, game_balance increased

# Check balance
curl http://localhost:8001/api/games/balance -H "Authorization: Bearer <session_id>"
# Expected: balance, has_account, account_id

# Redeem
curl -X POST http://localhost:8001/api/games/redeem \
  -H "Authorization: Bearer <session_id>" \
  -H "Content-Type: application/json" -d '{"amount":10}'
# Expected: wallet_balance increased, game_balance decreased
```

### 7. Referral Stats ✅
```bash
curl http://localhost:8001/api/referrals/stats -H "Authorization: Bearer <session_id>"
# Expected: referral_code, total_referrals, current_tier, tier_info

curl http://localhost:8001/api/referrals/tiers
# Expected: Array of tiers with min_referrals, benefits, unlocks_2layer
```

### 8. Admin Dashboard ✅
```bash
curl http://localhost:8001/api/admin/dashboard
# Expected: total_users, pending_requests, deposit_volume, withdrawal_volume

curl http://localhost:8001/api/admin/requests/pending
# Expected: Array of pending requests with user info
```

### 9. Frontend E2E ✅
- Login page: `/auth/login` - Enter username/password → redirects to home
- Home page: Shows balance, tier, quick actions, promo code input
- Bottom nav: Home, Wallet, Games, Referrals, Profile

## Known Limitations (MVP Scope)

| Feature | Status | Note |
|---------|--------|------|
| Telegram notifications | ⚠️ Needs config | Set TELEGRAM_BOT_TOKEN and TELEGRAM_APPROVAL_CHAT_ID |
| Provider automation | ⚠️ Needs config | Set AUTOMATION_* env vars |
| Promo code redeem | ✅ Placeholder | Returns "coming soon" message |
| File uploads | ✅ Working | Proofs/QR stored in /uploads |
| Admin RBAC | 🔜 Future | Currently uses X-Admin-ID header |

## API Endpoints Summary

| Module | Prefix | Status |
|--------|--------|--------|
| Auth | `/api/auth` | ✅ Working |
| Wallet | `/api/wallet` | ✅ Working |
| Games | `/api/games` | ✅ Working |
| Payment Methods | `/api/v1/admin/payment-methods`, `/api/v1/portal/payment-methods` | ✅ Working |
| Payment Requests | `/api/requests`, `/api/admin/requests` | ✅ Working |
| Telegram | `/api/telegram` | ✅ Ready (needs config) |
| Referrals | `/api/referrals` | ✅ Working |
| Admin Dashboard | `/api/admin/dashboard` | ✅ Working |
