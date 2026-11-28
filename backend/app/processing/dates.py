from datetime import UTC, datetime


def parse_utc_datetime(value: str) -> datetime:
    date=datetime.fromisoformat(value)
    if date.tzinfo is None:
        return date.replace(tzinfo=UTC)
    return date.astimezone(UTC)


def format_utc_datetime(date: datetime) -> str:
    return date.astimezone(UTC).isoformat(timespec='microseconds').replace('+00:00', 'Z')
