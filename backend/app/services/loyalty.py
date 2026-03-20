from datetime import datetime
from math import floor
from secrets import token_urlsafe

from sqlmodel import Session, and_, col, func, select

from app.models.entities import (
    Campaign,
    CampaignTicket,
    CoffeeTransaction,
    CouponStatus,
    CustomerProfile,
    OriginType,
    QRCoupon,
    RewardRedemption,
    TransactionType,
    User,
)


def normalize_phone(phone: str) -> str:
    return "".join(ch for ch in phone if ch.isdigit())


def free_coffees_generated(coffees_paid_total: int) -> int:
    return floor(coffees_paid_total / 10)


def points_towards_next_free(coffees_paid_total: int) -> int:
    return coffees_paid_total % 10


def free_coffees_available(coffees_paid_total: int, free_coffees_redeemed_total: int) -> int:
    return max(0, free_coffees_generated(coffees_paid_total) - free_coffees_redeemed_total)


def ensure_customer_profile(session: Session, user_id: int) -> CustomerProfile:
    profile = session.exec(select(CustomerProfile).where(CustomerProfile.user_id == user_id)).first()
    if profile:
        return profile
    profile = CustomerProfile(user_id=user_id)
    session.add(profile)
    session.flush()
    return profile


def compute_customer_summary(session: Session, user: User) -> dict:
    profile = ensure_customer_profile(session, user.id)
    coffees_paid_total = profile.coffees_paid_total
    free_generated = free_coffees_generated(coffees_paid_total)
    free_redeemed = profile.free_coffees_redeemed_total
    free_available = free_coffees_available(coffees_paid_total, free_redeemed)
    points_towards_next = points_towards_next_free(coffees_paid_total)

    active_campaign = session.exec(
        select(Campaign).where(and_(Campaign.is_active == True, Campaign.starts_at <= datetime.utcnow()))  # noqa: E712
    ).first()
    active_tickets = 0
    if active_campaign:
        active_tickets = session.exec(
            select(func.count(col(CampaignTicket.id))).where(
                and_(
                    CampaignTicket.campaign_id == active_campaign.id,
                    CampaignTicket.customer_user_id == user.id,
                )
            )
        ).one()

    return {
        "customer_user_id": user.id,
        "name": user.name,
        "phone": user.phone,
        "coffees_paid_total": coffees_paid_total,
        "points_towards_next": points_towards_next,
        "free_coffees_generated_total": free_generated,
        "free_coffees_redeemed_total": free_redeemed,
        "free_coffees_available": free_available,
        "active_campaign_tickets": active_tickets,
    }


def register_paid_coffee(
    session: Session,
    customer_user: User,
    performed_by_user_id: int | None,
    location_id: int | None,
    origin: OriginType,
    quantity: int = 1,
    qr_coupon_id: int | None = None,
) -> CoffeeTransaction:
    profile = ensure_customer_profile(session, customer_user.id)
    profile.coffees_paid_total += quantity
    profile.updated_at = datetime.utcnow()
    active_campaign = _get_active_campaign(session)

    campaign_id = active_campaign.id if active_campaign else None
    campaign_coffees_before = 0
    if active_campaign:
        campaign_coffees_before = session.exec(
            select(func.coalesce(func.sum(CoffeeTransaction.quantity), 0)).where(
                and_(
                    CoffeeTransaction.customer_user_id == customer_user.id,
                    CoffeeTransaction.campaign_id == active_campaign.id,
                    CoffeeTransaction.transaction_type.in_(
                        [TransactionType.coffee_purchase, TransactionType.coupon_redeem]
                    ),
                )
            )
        ).one()

    tx = CoffeeTransaction(
        customer_user_id=customer_user.id,
        location_id=location_id,
        performed_by_user_id=performed_by_user_id,
        transaction_type=TransactionType.coffee_purchase if qr_coupon_id is None else TransactionType.coupon_redeem,
        origin=origin,
        quantity=quantity,
        qr_coupon_id=qr_coupon_id,
        campaign_id=campaign_id,
    )
    session.add(tx)
    session.flush()
    if active_campaign:
        _generate_campaign_tickets_if_needed(
            session,
            customer_user.id,
            tx.id,
            campaign_coffees_before=campaign_coffees_before,
            new_paid_quantity=quantity,
        )
    return tx


def redeem_free_coffees(
    session: Session,
    customer_user: User,
    quantity: int,
    performed_by_user_id: int | None,
    location_id: int | None,
    origin: OriginType,
) -> RewardRedemption:
    summary = compute_customer_summary(session, customer_user)
    if summary["free_coffees_available"] < quantity:
        raise ValueError("Not enough free coffees")
    profile = ensure_customer_profile(session, customer_user.id)
    profile.free_coffees_redeemed_total += quantity
    profile.updated_at = datetime.utcnow()

    redemption = RewardRedemption(
        customer_user_id=customer_user.id,
        location_id=location_id,
        performed_by_user_id=performed_by_user_id,
        quantity=quantity,
    )
    session.add(redemption)

    tx = CoffeeTransaction(
        customer_user_id=customer_user.id,
        location_id=location_id,
        performed_by_user_id=performed_by_user_id,
        transaction_type=TransactionType.free_redeem,
        origin=origin,
        quantity=quantity,
    )
    session.add(tx)
    session.flush()
    return redemption


def generate_coupon_code() -> str:
    return f"CCP-{token_urlsafe(8).replace('-', '').replace('_', '').upper()[:10]}"


def create_coupon_batch(session: Session, quantity: int, created_by: int | None, source_location_id: int | None) -> list[QRCoupon]:
    coupons = []
    for _ in range(quantity):
        coupons.append(
            QRCoupon(
                public_code=generate_coupon_code(),
                generated_by_user_id=created_by,
                source_location_id=source_location_id,
            )
        )
    session.add_all(coupons)
    session.flush()
    return coupons


def redeem_coupon(session: Session, code: str, customer_user_id: int) -> QRCoupon:
    coupon = session.exec(select(QRCoupon).where(QRCoupon.public_code == code)).first()
    if not coupon:
        raise ValueError("Coupon not found")
    if coupon.status != CouponStatus.available:
        raise ValueError("Coupon already used or canceled")

    coupon.status = CouponStatus.redeemed
    coupon.redeemed_by_user_id = customer_user_id
    coupon.redeemed_at = datetime.utcnow()
    session.flush()
    return coupon


def _generate_campaign_tickets_if_needed(
    session: Session,
    customer_user_id: int,
    source_transaction_id: int,
    campaign_coffees_before: int,
    new_paid_quantity: int,
) -> None:
    if new_paid_quantity <= 0:
        return

    active_campaign = _get_active_campaign(session)
    if not active_campaign:
        return

    tickets_to_generate = floor((campaign_coffees_before + new_paid_quantity) / 10) - floor(campaign_coffees_before / 10)
    if tickets_to_generate <= 0:
        return

    for _ in range(tickets_to_generate):
        session.add(
            CampaignTicket(
                campaign_id=active_campaign.id,
                customer_user_id=customer_user_id,
                source_transaction_id=source_transaction_id,
            )
        )


def _get_active_campaign(session: Session) -> Campaign | None:
    return session.exec(
        select(Campaign).where(and_(Campaign.is_active == True, Campaign.starts_at <= datetime.utcnow()))  # noqa: E712
    ).first()
