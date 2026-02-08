from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, Iterable, Optional, Set, Tuple

@dataclass(frozen=True)
class Machine:
    name: str
    allowed: Dict[str, Set[str]]  # from_state -> set(to_states)
    terminal: Set[str]

    def can(self, from_state: str, to_state: str) -> bool:
        if from_state in self.allowed and to_state in self.allowed[from_state]:
            return True
        return False

PAYMENT_REQUEST_MACHINE = Machine(
    name="payment_request.status",
    allowed={
        "pending": {"approved", "rejected"},
        "approved": {"completed"},
        # Note: completed/rejected are terminal
    },
    terminal={"completed", "rejected"},
)

WEBHOOK_ORDER_MACHINE = Machine(
    name="webhook_order.status",
    allowed={
        "pending_link": {"pending", "pending_approval"},
        "pending": {"pending_approval"},
        "pending_approval": {"approved", "rejected", "expired"},
        "approved": {"completed"},
        # completed/rejected/expired are terminal
    },
    terminal={"completed", "rejected", "expired"},
)

USER_STATUS_MACHINE = Machine(
    name="user.status",
    allowed={
        "active": {"suspended"},
        "suspended": {"active"},
    },
    terminal=set(),
)

def ensure_transition(machine: Machine, from_state: str, to_state: str) -> None:
    if from_state == to_state:
        return
    if not machine.can(from_state, to_state):
        raise ValueError(
            f"Illegal transition for {machine.name}: {from_state} -> {to_state}"
        )

def allowed_next(machine: Machine, from_state: str) -> Set[str]:
    return set(machine.allowed.get(from_state, set()))
