from datetime import datetime, timedelta, timezone

from jose import JWTError, jwt

from app.core.config import settings

ALGORITHM = "HS256"


def create_access_token(user_id: int, role: str) -> str:
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=settings.token_expire_minutes)
    payload = {"sub": str(user_id), "role": role, "exp": expires_at}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


def decode_access_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.secret_key, algorithms=[ALGORITHM])
    except JWTError as exc:
        raise ValueError("Invalid token") from exc


def build_customer_qr_payload(user_id: int) -> str:
    return f"cc:user:{user_id}"


def parse_customer_qr_payload(payload: str) -> int | None:
    if not payload.startswith("cc:user:"):
        return None
    maybe_id = payload.split(":", 2)[2]
    return int(maybe_id) if maybe_id.isdigit() else None
