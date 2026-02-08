"""A19 - Payment Methods Models (Delta-Only)"""
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, Literal
from datetime import datetime, timezone
import uuid


# Enums as Literals
FlowType = Literal["deposit", "withdraw"]
MethodType = Literal["cashapp", "chime", "paypal", "visa_mastercard", "crypto", "others", "zelle", "venmo", "bitcoin", "bank_transfer"]
BonusFeeMode = Literal["percent", "flat"]
BonusFeeDirection = Literal["bonus", "fee", "none"]


class BonusOrFee(BaseModel):
    """Bonus/Fee configuration"""
    mode: BonusFeeMode = "percent"
    value: float = Field(default=0, ge=0)
    direction: BonusFeeDirection = "none"


class PaymentMethodCreate(BaseModel):
    """Request model for creating payment method"""
    flow: FlowType
    method: MethodType
    title: str = Field(..., max_length=100)
    method_details: str = Field(..., max_length=500)
    note: Optional[str] = Field(default=None, max_length=200)
    bonus_or_fee: BonusOrFee = Field(default_factory=BonusOrFee)
    is_enabled: bool = True


class PaymentMethodUpdate(BaseModel):
    """Request model for updating payment method"""
    flow: Optional[FlowType] = None
    method: Optional[MethodType] = None
    title: Optional[str] = Field(default=None, max_length=100)
    method_details: Optional[str] = Field(default=None, max_length=500)
    note: Optional[str] = Field(default=None, max_length=200)
    bonus_or_fee: Optional[BonusOrFee] = None
    is_enabled: Optional[bool] = None
    qr_image_url: Optional[str] = Field(default=None, max_length=500)


class PaymentMethodEnableToggle(BaseModel):
    """Request model for enable/disable toggle"""
    is_enabled: bool


class PaymentMethodResponse(BaseModel):
    """Response model for payment method (admin view)"""
    model_config = ConfigDict(extra="ignore")
    
    id: str
    flow: FlowType
    method: MethodType
    title: str
    method_details: str
    note: Optional[str] = None
    bonus_or_fee: BonusOrFee
    bonus_fee_description: Optional[str] = None
    is_enabled: bool
    qr_image_url: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class PaymentMethodClientResponse(BaseModel):
    """Response model for client/portal view (limited fields)"""
    model_config = ConfigDict(extra="ignore")
    
    method: MethodType
    title: str
    method_details: str
    note: Optional[str] = None
    bonus_fee_description: Optional[str] = None
    qr_image_url: Optional[str] = None


class PaymentMethodListResponse(BaseModel):
    """Response model for listing payment methods"""
    payment_methods: list[PaymentMethodResponse]


class PaymentMethodClientListResponse(BaseModel):
    """Response model for client listing"""
    payment_methods: list[PaymentMethodClientResponse]


class QRUploadResponse(BaseModel):
    """Response model for QR upload"""
    id: str
    qr_image_url: str
    updated_at: datetime


def generate_id() -> str:
    """Generate unique ID for payment method"""
    return str(uuid.uuid4())


def get_bonus_fee_description(bonus_or_fee: BonusOrFee) -> Optional[str]:
    """Generate human-readable bonus/fee description"""
    if bonus_or_fee.direction == "none" or bonus_or_fee.value == 0:
        return None
    
    value = bonus_or_fee.value
    direction = bonus_or_fee.direction
    
    if bonus_or_fee.mode == "percent":
        return f"{value}% {direction}"
    else:
        return f"${value:.2f} {direction}"
