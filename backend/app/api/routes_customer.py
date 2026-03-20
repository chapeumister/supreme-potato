from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.api.deps import get_current_user, require_roles
from app.db.session import get_session
from app.models.entities import CoffeeTransaction, OriginType, QRCoupon, User, UserRole
from app.schemas.common import CouponRedeemRequest, CustomerSummary
from app.services.auth import build_customer_qr_payload
from app.services.loyalty import compute_customer_summary, redeem_coupon, register_paid_coffee

router = APIRouter(prefix="/customer", tags=["customer"])


@router.get("/summary", response_model=CustomerSummary)
def summary(
    current_user: User = Depends(require_roles(UserRole.customer)),
    session: Session = Depends(get_session),
):
    return CustomerSummary(**compute_customer_summary(session, current_user))


@router.get("/my-qr")
def my_qr(current_user: User = Depends(require_roles(UserRole.customer))):
    return {"payload": build_customer_qr_payload(current_user.id)}


@router.post("/redeem-coupon")
def redeem_customer_coupon(
    payload: CouponRedeemRequest,
    current_user: User = Depends(require_roles(UserRole.customer)),
    session: Session = Depends(get_session),
):
    coupon = redeem_coupon(session, payload.code.strip().upper(), current_user.id)
    register_paid_coffee(
        session=session,
        customer_user=current_user,
        performed_by_user_id=None,
        location_id=coupon.source_location_id,
        origin=OriginType.customer_coupon_scan,
        quantity=1,
        qr_coupon_id=coupon.id,
    )
    session.commit()
    return {"ok": True, "message": "+1 cafe registrado"}


@router.get("/history")
def history(
    current_user: User = Depends(require_roles(UserRole.customer)),
    session: Session = Depends(get_session),
):
    transactions = session.exec(
        select(CoffeeTransaction)
        .where(CoffeeTransaction.customer_user_id == current_user.id)
        .order_by(CoffeeTransaction.created_at.desc())
        .limit(100)
    ).all()
    coupons = session.exec(
        select(QRCoupon)
        .where(QRCoupon.redeemed_by_user_id == current_user.id)
        .order_by(QRCoupon.redeemed_at.desc())
        .limit(100)
    ).all()
    return {
        "transactions": transactions,
        "coupons": coupons,
    }
