from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel


class RegisterRequest(BaseModel):
    name: str
    phone: str
    birth_date: date


class LoginRequest(BaseModel):
    phone: str
    birth_date: date


class SessionUser(BaseModel):
    id: int
    name: str
    phone: str
    role: str
    location_id: Optional[int]


class CustomerSummary(BaseModel):
    customer_user_id: int
    name: str
    phone: str
    coffees_paid_total: int
    points_towards_next: int
    free_coffees_generated_total: int
    free_coffees_redeemed_total: int
    free_coffees_available: int
    active_campaign_tickets: int


class RegisterCoffeeRequest(BaseModel):
    customer_user_id: Optional[int] = None
    customer_qr: Optional[str] = None
    phone: Optional[str] = None
    location_id: Optional[int] = None


class RedeemFreeCoffeeRequest(BaseModel):
    customer_user_id: Optional[int] = None
    customer_qr: Optional[str] = None
    phone: Optional[str] = None
    birth_date: Optional[date] = None
    quantity: int = 1
    location_id: Optional[int] = None


class CouponRedeemRequest(BaseModel):
    code: str


class CouponBatchCreateRequest(BaseModel):
    quantity: int
    source_location_id: Optional[int] = None


class CampaignCreateRequest(BaseModel):
    name: str
    starts_at: datetime
    ends_at: Optional[datetime] = None


class ManualAdjustmentRequest(BaseModel):
    customer_user_id: int
    quantity: int
    notes: Optional[str] = None
    location_id: Optional[int] = None
