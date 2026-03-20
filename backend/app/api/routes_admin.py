import csv
import io
import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlmodel import Session, and_, col, func, select

from app.api.deps import require_roles
from app.db.session import get_session
from app.models.entities import (
    AuditLog,
    Campaign,
    CampaignTicket,
    CoffeeTransaction,
    CouponStatus,
    CustomerProfile,
    Location,
    OriginType,
    QRCoupon,
    TransactionType,
    User,
    UserRole,
)
from app.schemas.common import CampaignCreateRequest, CouponBatchCreateRequest, ManualAdjustmentRequest
from app.services.loyalty import create_coupon_batch, register_paid_coffee

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/dashboard")
def dashboard(
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    customers = session.exec(select(func.count(col(User.id))).where(User.role == UserRole.customer)).one()
    coffees_paid = session.exec(
        select(func.coalesce(func.sum(CoffeeTransaction.quantity), 0)).where(
            CoffeeTransaction.transaction_type.in_([TransactionType.coffee_purchase, TransactionType.coupon_redeem])
        )
    ).one()
    free_redeems = session.exec(
        select(func.coalesce(func.sum(CoffeeTransaction.quantity), 0)).where(
            CoffeeTransaction.transaction_type == TransactionType.free_redeem
        )
    ).one()
    coupons_total = session.exec(select(func.count(col(QRCoupon.id)))).one()
    coupons_used = session.exec(select(func.count(col(QRCoupon.id))).where(QRCoupon.status == CouponStatus.redeemed)).one()
    active_campaign = session.exec(select(Campaign).where(Campaign.is_active == True)).first()  # noqa: E712
    return {
        "customers_total": customers,
        "coffees_paid_total": coffees_paid,
        "free_redeems_total": free_redeems,
        "coupons_total": coupons_total,
        "coupons_used_total": coupons_used,
        "active_campaign": active_campaign,
    }


@router.post("/campaigns")
def create_campaign(
    payload: CampaignCreateRequest,
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    campaign = Campaign(
        name=payload.name,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        created_by_user_id=current_user.id,
        is_active=False,
    )
    session.add(campaign)
    session.flush()
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="create_campaign",
            entity_type="campaign",
            entity_id=campaign.id,
            payload_json=json.dumps(payload.model_dump(mode="json")),
        )
    )
    session.commit()
    return campaign


@router.post("/campaigns/{campaign_id}/activate")
def activate_campaign(
    campaign_id: int,
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    campaigns = session.exec(select(Campaign)).all()
    target = next((c for c in campaigns if c.id == campaign_id), None)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    for c in campaigns:
        c.is_active = c.id == campaign_id
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="activate_campaign",
            entity_type="campaign",
            entity_id=campaign_id,
        )
    )
    session.commit()
    return {"ok": True}


@router.post("/campaigns/{campaign_id}/deactivate")
def deactivate_campaign(
    campaign_id: int,
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    campaign = session.exec(select(Campaign).where(Campaign.id == campaign_id)).first()
    if not campaign:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Campaign not found")
    campaign.is_active = False
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="deactivate_campaign",
            entity_type="campaign",
            entity_id=campaign_id,
        )
    )
    session.commit()
    return {"ok": True}


@router.post("/coupons/batch")
def create_coupon_lot(
    payload: CouponBatchCreateRequest,
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    if payload.quantity not in (100, 500, 1000):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quantity must be 100, 500, or 1000")
    coupons = create_coupon_batch(
        session=session,
        quantity=payload.quantity,
        created_by=current_user.id,
        source_location_id=payload.source_location_id,
    )
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="create_coupon_batch",
            entity_type="qrcoupon",
            payload_json=json.dumps({"quantity": payload.quantity, "source_location_id": payload.source_location_id}),
        )
    )
    session.commit()
    return {"count": len(coupons), "coupons": coupons}


@router.get("/coupons/export")
def export_coupons_csv(
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    coupons = session.exec(select(QRCoupon).order_by(QRCoupon.created_at.desc())).all()
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["public_code", "status", "created_at", "source_location_id"])
    for c in coupons:
        writer.writerow([c.public_code, c.status.value, c.created_at.isoformat(), c.source_location_id or ""])
    return Response(content=buffer.getvalue(), media_type="text/csv")


@router.post("/coupons/{coupon_id}/cancel")
def cancel_coupon(
    coupon_id: int,
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    coupon = session.exec(select(QRCoupon).where(QRCoupon.id == coupon_id)).first()
    if not coupon:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found")
    if coupon.status != CouponStatus.available:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Coupon cannot be canceled")
    coupon.status = CouponStatus.canceled
    coupon.canceled_by_user_id = current_user.id
    coupon.canceled_at = datetime.utcnow()
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="cancel_coupon",
            entity_type="qrcoupon",
            entity_id=coupon.id,
        )
    )
    session.commit()
    return {"ok": True}


@router.post("/adjustments")
def create_manual_adjustment(
    payload: ManualAdjustmentRequest,
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    customer = session.exec(select(User).where(and_(User.id == payload.customer_user_id, User.role == UserRole.customer))).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
    if payload.quantity <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Quantity must be positive")

    register_paid_coffee(
        session=session,
        customer_user=customer,
        performed_by_user_id=current_user.id,
        location_id=payload.location_id,
        origin=OriginType.admin_manual,
        quantity=payload.quantity,
    )
    session.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="manual_adjustment",
            entity_type="customer_profile",
            entity_id=customer.id,
            location_id=payload.location_id,
            payload_json=json.dumps(payload.model_dump(mode="json")),
        )
    )
    session.commit()
    return {"ok": True}


@router.get("/reports/by-location")
def report_by_location(
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    locations = session.exec(select(Location)).all()
    rows = []
    for location in locations:
        coffees = session.exec(
            select(func.coalesce(func.sum(CoffeeTransaction.quantity), 0)).where(
                and_(
                    CoffeeTransaction.location_id == location.id,
                    CoffeeTransaction.transaction_type.in_([TransactionType.coffee_purchase, TransactionType.coupon_redeem]),
                )
            )
        ).one()
        redeems = session.exec(
            select(func.coalesce(func.sum(CoffeeTransaction.quantity), 0)).where(
                and_(
                    CoffeeTransaction.location_id == location.id,
                    CoffeeTransaction.transaction_type == TransactionType.free_redeem,
                )
            )
        ).one()
        rows.append(
            {
                "location_id": location.id,
                "location_name": location.name,
                "coffees_paid_total": coffees,
                "free_redeems_total": redeems,
            }
        )
    return rows


@router.get("/reports/campaigns")
def report_campaigns(
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    campaigns = session.exec(select(Campaign)).all()
    rows = []
    for campaign in campaigns:
        tickets = session.exec(
            select(func.count(col(CampaignTicket.id))).where(CampaignTicket.campaign_id == campaign.id)
        ).one()
        rows.append(
            {
                "campaign_id": campaign.id,
                "name": campaign.name,
                "is_active": campaign.is_active,
                "tickets_total": tickets,
            }
        )
    return rows


@router.get("/customers")
def list_customers(
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    customers = session.exec(select(User).where(User.role == UserRole.customer).order_by(User.created_at.desc())).all()
    profiles = session.exec(select(CustomerProfile)).all()
    profile_map = {p.user_id: p for p in profiles}
    return [
        {
            "id": c.id,
            "name": c.name,
            "phone": c.phone,
            "coffees_paid_total": profile_map.get(c.id).coffees_paid_total if profile_map.get(c.id) else 0,
            "created_at": c.created_at,
        }
        for c in customers
    ]


@router.get("/audit")
def list_audit(
    current_user: User = Depends(require_roles(UserRole.admin)),
    session: Session = Depends(get_session),
):
    return session.exec(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(200)).all()
