from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Optional


@asynccontextmanager
async def mongo_transaction(db: Any) -> AsyncIterator[Optional[Any]]:
    """Best-effort MongoDB transaction.

    - If Mongo transactions are supported (replica set / sharded cluster + proper config),
      this yields an active session within a transaction.
    - Otherwise, yields None (caller should execute ops without a session).

    This keeps code safe in local dev (standalone mongod) while enabling true atomicity
    in production deployments that support transactions.
    """
    session = None
    try:
        client = getattr(db, "client", None) or getattr(db, "_client", None)
        if client is None or not hasattr(client, "start_session"):
            yield None
            return

        session = await client.start_session()
        # Motor sessions support start_transaction() as a context manager.
        try:
            async with session.start_transaction():
                yield session
        finally:
            try:
                await session.end_session()
            except Exception:
                # best-effort cleanup
                pass
    except Exception:
        # Transactions not supported / misconfigured
        try:
            if session is not None:
                await session.end_session()
        except Exception:
            pass
        yield None
