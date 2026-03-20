from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select

from app.api.deps import require_roles
from app.db.session import get_session
from app.models.entities import OriginType, User, UserRole
from app.schemas.common import CustomerSummary, RedeemFreeCoffeeRequest, RegisterCoffeeRequest
from app.services.auth import parse_customer_qr_payload
from app.services.loyalty import (
    compute_customer_summary,
    normalize_phone,
    redeem_free_coffees,
    register_paid_coffee,
)

router = APIRouter(prefix="/attendant", tags=["attendant"])


def _resolve_customer(session: Session, payload: RegisterCoffeeRequest | RedeemFreeCoffeeRequest) -> User:
    user_id = payload.customer_user_id
    if not user_id and payload.customer_qr:
        user_id = parse_customer_qr_payload(payload.customer_qr.strip())
    if not user_id and payload.phone:
        phone = normalize_phone(payload.phone)
        maybe = session.exec(select(User).where(User.phone == phone)).first()
        user_id = maybe.id if maybe else None
    if not user_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Customer not found")
    user = session.exec(select(User).where(User.id == user_id, User.role == UserRole.customer)).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")

    if isinstance(payload, RedeemFreeCoffeeRequest) and payload.birth_date and user.birth_date != payload.birth_date:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Birth date mismatch")
    return user


@router.get("/customer/{phone}", response_model=CustomerSummary)
def get_customer_by_phone(
    phone: str,
    current_user: User = Depends(require_roles(UserRole.attendant, UserRole.admin)),
    session: Session = Depends(get_session),
):
    clean = normalize_phone(phone)
    customer = session.exec(select(User).where(User.phone == clean, User.role == UserRole.customer)).first()
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer not found")
    return CustomerSummary(**compute_customer_summary(session, customer))


@router.post("/register-coffee", response_model=CustomerSummary)
def register_coffee(
    payload: RegisterCoffeeRequest,
    current_user: User = Depends(require_roles(UserRole.attendant, UserRole.admin)),
    session: Session = Depends(get_session),
):
    customer = _resolve_customer(session, payload)
    register_paid_coffee(
        session=session,
        customer_user=customer,
        performed_by_user_id=current_user.id,
        location_id=payload.location_id or current_user.location_id,
        origin=OriginType.attendant_scan_qr if payload.customer_qr else OriginType.attendant_phone_lookup,
    )
    session.commit()
    return CustomerSummary(**compute_customer_summary(session, customer))


@router.post("/redeem-free", response_model=CustomerSummary)
def redeem_free(
    payload: RedeemFreeCoffeeRequest,
    current_user: User = Depends(require_roles(UserRole.attendant, UserRole.admin)),
    session: Session = Depends(get_session),
):
    customer = _resolve_customer(session, payload)
    redeem_free_coffees(
        session=session,
        customer_user=customer,
        quantity=max(payload.quantity, 1),
        performed_by_user_id=current_user.id,
        location_id=payload.location_id or current_user.location_id,
        origin=OriginType.attendant_phone_lookup if payload.phone else OriginType.attendant_scan_qr,
    )
    session.commit()
    return CustomerSummary(**compute_customer_summary(session, customer))
