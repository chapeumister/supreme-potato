from datetime import date, datetime, timedelta

from sqlmodel import Session, select

from app.db.session import create_db_and_tables, engine
from app.models.entities import Campaign, CustomerProfile, Location, OriginType, User, UserRole
from app.services.loyalty import register_paid_coffee


def run_seed():
    create_db_and_tables()
    with Session(engine) as session:
        locations = [
            ("Cantina URI Centro", "URI-CENTRO"),
            ("Cantina URI Campus", "URI-CAMPUS"),
            ("Cantina URI Escola", "URI-ESCOLA"),
        ]
        for name, code in locations:
            exists = session.exec(select(Location).where(Location.code == code)).first()
            if not exists:
                session.add(Location(name=name, code=code))
        session.commit()

        l1 = session.exec(select(Location).where(Location.code == "URI-CENTRO")).first()

        admin = session.exec(select(User).where(User.phone == "55999999901")).first()
        if not admin:
            admin = User(
                name="Admin Cafe Cantina",
                phone="55999999901",
                birth_date=date(1990, 1, 1),
                role=UserRole.admin,
                location_id=l1.id,
            )
            session.add(admin)

        attendant = session.exec(select(User).where(User.phone == "55999999902")).first()
        if not attendant:
            attendant = User(
                name="Atendente Principal",
                phone="55999999902",
                birth_date=date(1998, 5, 10),
                role=UserRole.attendant,
                location_id=l1.id,
            )
            session.add(attendant)

        customer = session.exec(select(User).where(User.phone == "55999999903")).first()
        if not customer:
            customer = User(
                name="Cliente Demo",
                phone="55999999903",
                birth_date=date(2006, 8, 22),
                role=UserRole.customer,
            )
            session.add(customer)
            session.flush()
            session.add(CustomerProfile(user_id=customer.id))
            for _ in range(7):
                register_paid_coffee(
                    session=session,
                    customer_user=customer,
                    performed_by_user_id=attendant.id if attendant else None,
                    location_id=l1.id if l1 else None,
                    origin=OriginType.attendant_phone_lookup,
                )

        campaign = session.exec(select(Campaign).where(Campaign.name == "Volta as Aulas 2026")).first()
        if not campaign:
            session.add(
                Campaign(
                    name="Volta as Aulas 2026",
                    is_active=True,
                    starts_at=datetime.utcnow() - timedelta(days=1),
                    ends_at=datetime.utcnow() + timedelta(days=30),
                    created_by_user_id=admin.id if admin else None,
                )
            )
        session.commit()
        print("Seed concluido.")
        print("Admin login: 55999999901 + 1990-01-01")
        print("Atendente login: 55999999902 + 1998-05-10")
        print("Cliente login: 55999999903 + 2006-08-22")


if __name__ == "__main__":
    run_seed()
