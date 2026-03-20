from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlmodel import Session, select

from app.api.deps import get_current_user
from app.db.session import get_session
from app.models.entities import CustomerProfile, User, UserRole
from app.schemas.common import LoginRequest, RegisterRequest, SessionUser
from app.services.auth import create_access_token
from app.services.loyalty import normalize_phone

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=SessionUser)
def register(
    payload: RegisterRequest,
    response: Response,
    session: Session = Depends(get_session),
):
    phone = normalize_phone(payload.phone)
    exists = session.exec(select(User).where(User.phone == phone)).first()
    if exists:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Phone already registered")

    user = User(
        name=payload.name.strip(),
        phone=phone,
        birth_date=payload.birth_date,
        role=UserRole.customer,
    )
    session.add(user)
    session.flush()
    session.add(CustomerProfile(user_id=user.id))
    session.commit()
    session.refresh(user)

    token = create_access_token(user.id, user.role.value)
    response.set_cookie("access_token", token, httponly=True, samesite="lax", secure=False)
    return SessionUser(id=user.id, name=user.name, phone=user.phone, role=user.role.value, location_id=user.location_id)


@router.post("/login", response_model=SessionUser)
def login(
    payload: LoginRequest,
    response: Response,
    session: Session = Depends(get_session),
):
    phone = normalize_phone(payload.phone)
    user = session.exec(select(User).where(User.phone == phone)).first()
    if not user or user.birth_date != payload.birth_date:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    token = create_access_token(user.id, user.role.value)
    response.set_cookie("access_token", token, httponly=True, samesite="lax", secure=False)
    return SessionUser(id=user.id, name=user.name, phone=user.phone, role=user.role.value, location_id=user.location_id)


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("access_token")
    return {"ok": True}


@router.get("/me", response_model=SessionUser)
def me(current_user: User = Depends(get_current_user)):
    return SessionUser(
        id=current_user.id,
        name=current_user.name,
        phone=current_user.phone,
        role=current_user.role.value,
        location_id=current_user.location_id,
    )
