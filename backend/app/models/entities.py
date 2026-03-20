from datetime import date, datetime
from enum import Enum
from typing import Optional

from sqlmodel import Field, SQLModel


class UserRole(str, Enum):
    customer = "customer"
    attendant = "attendant"
    admin = "admin"


class CouponStatus(str, Enum):
    available = "available"
    redeemed = "redeemed"
    canceled = "canceled"


class TransactionType(str, Enum):
    coffee_purchase = "coffee_purchase"
    coupon_redeem = "coupon_redeem"
    free_redeem = "free_redeem"
    admin_adjustment = "admin_adjustment"


class OriginType(str, Enum):
    attendant_scan_qr = "attendant_scan_qr"
    attendant_phone_lookup = "attendant_phone_lookup"
    customer_coupon_scan = "customer_coupon_scan"
    admin_manual = "admin_manual"


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(index=True)
    phone: str = Field(index=True, unique=True)
    birth_date: date
    role: UserRole = Field(default=UserRole.customer, index=True)
    location_id: Optional[int] = Field(default=None, foreign_key="location.id")
    is_active: bool = Field(default=True)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class CustomerProfile(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", unique=True, index=True)
    coffees_paid_total: int = Field(default=0)
    free_coffees_redeemed_total: int = Field(default=0)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)
    updated_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class Location(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str = Field(unique=True, index=True)
    code: str = Field(unique=True, index=True)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class CoffeeTransaction(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    customer_user_id: int = Field(foreign_key="user.id", index=True)
    location_id: Optional[int] = Field(default=None, foreign_key="location.id", index=True)
    performed_by_user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)
    transaction_type: TransactionType = Field(index=True)
    origin: OriginType = Field(index=True)
    quantity: int = Field(default=1)
    qr_coupon_id: Optional[int] = Field(default=None, foreign_key="qrcoupon.id", index=True)
    campaign_id: Optional[int] = Field(default=None, foreign_key="campaign.id", index=True)
    notes: Optional[str] = Field(default=None)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False, index=True)


class RewardRedemption(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    customer_user_id: int = Field(foreign_key="user.id", index=True)
    location_id: Optional[int] = Field(default=None, foreign_key="location.id", index=True)
    performed_by_user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)
    quantity: int = Field(default=1)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class QRCoupon(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    public_code: str = Field(unique=True, index=True)
    coupon_type: str = Field(default="coffee_point")
    status: CouponStatus = Field(default=CouponStatus.available, index=True)
    generated_by_user_id: Optional[int] = Field(default=None, foreign_key="user.id")
    source_location_id: Optional[int] = Field(default=None, foreign_key="location.id")
    redeemed_by_user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)
    redeemed_at: Optional[datetime] = Field(default=None)
    canceled_by_user_id: Optional[int] = Field(default=None, foreign_key="user.id")
    canceled_at: Optional[datetime] = Field(default=None)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class Campaign(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    name: str
    is_active: bool = Field(default=False, index=True)
    starts_at: datetime
    ends_at: Optional[datetime] = None
    created_by_user_id: Optional[int] = Field(default=None, foreign_key="user.id")
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class CampaignTicket(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    campaign_id: int = Field(foreign_key="campaign.id", index=True)
    customer_user_id: int = Field(foreign_key="user.id", index=True)
    source_transaction_id: int = Field(foreign_key="coffeetransaction.id", index=True)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False)


class AuditLog(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    actor_user_id: Optional[int] = Field(default=None, foreign_key="user.id", index=True)
    action: str = Field(index=True)
    entity_type: str = Field(index=True)
    entity_id: Optional[int] = Field(default=None, index=True)
    location_id: Optional[int] = Field(default=None, foreign_key="location.id", index=True)
    payload_json: Optional[str] = Field(default=None)
    created_at: datetime = Field(default_factory=datetime.utcnow, nullable=False, index=True)
