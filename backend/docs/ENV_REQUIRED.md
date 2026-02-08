# Environment Variables Required for MVP

## Backend (.env in /app/backend/)

### Core Database
```bash
MONGO_URL=mongodb://localhost:27017
DB_NAME=mvp_db
```

### CORS & URLs
```bash
CORS_ORIGINS=*
APP_BASE_URL=https://your-domain.com
```

### Telegram Approval System (A20)
```bash
TELEGRAM_BOT_TOKEN=your-bot-token-from-botfather
TELEGRAM_APPROVAL_CHAT_ID=-1234567890
```
Get bot token from [@BotFather](https://t.me/BotFather).
Get chat ID by adding bot to group and using `getUpdates` API.

### Game Provider Automation (A16)
```bash
AUTOMATION_BASE_URL=https://provider-api.example.com
AUTOMATION_TOKEN=your-api-token
AUTOMATION_TIMEOUT_MS=30000

# Optional custom endpoints
AUTOMATION_CREATE_ENDPOINT=https://provider-api.example.com/create
AUTOMATION_LOAD_ENDPOINT=https://provider-api.example.com/load
AUTOMATION_REDEEM_ENDPOINT=https://provider-api.example.com/redeem
AUTOMATION_BALANCE_ENDPOINT=https://provider-api.example.com/balance
```

## Frontend (.env in /app/frontend/)

```bash
REACT_APP_BACKEND_URL=https://your-domain.com
WDS_SOCKET_PORT=443
```

## Telegram Bot Setup

1. Create bot via @BotFather: `/newbot`
2. Get token from BotFather
3. Create a group chat, add the bot
4. Make the bot admin
5. Get group chat ID via:
   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/getUpdates"
   ```
6. Set webhook:
   ```bash
   curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://your-domain.com/api/telegram/webhook"
   ```

## Quick Start Commands

```bash
# Start backend
cd /app/backend && uvicorn server:app --host 0.0.0.0 --port 8001 --reload

# Start frontend
cd /app/frontend && yarn start

# Or use supervisor
sudo supervisorctl restart backend frontend
```
