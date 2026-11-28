from datetime import UTC, datetime

from pydantic import AwareDatetime, BaseModel, Field, field_validator, model_validator


class ApiQuery(BaseModel, extra='forbid'):
    pass


class RacesQuery(ApiQuery):
    year: int = Field(default=2026, gt=0)
    
class DriversQuery(ApiQuery):
    session_key: int = Field(gt=0)

class LapsQuery(ApiQuery):
    session_key: int = Field(gt=0)
    driver_number: int = Field(gt=0)


class TelemetryQuery(ApiQuery):
    session_key: int = Field(gt=0)
    driver_number: int = Field(gt=0)
    time_start: AwareDatetime | None = Field(
        default=None, description='Начало интервала включительно (ISO 8601 с часовым поясом)',
    )
    time_end: AwareDatetime | None = Field(
        default=None, description='Конец интервала не включительно (ISO 8601 с часовым поясом)',
    )

    @field_validator('time_start', 'time_end', mode='before')
    @classmethod
    def parse_time(cls, value):
        if isinstance(value, str):
            value=datetime.fromisoformat(value)
        if isinstance(value, datetime) and value.tzinfo is not None:
            try:
                return value.astimezone(UTC)
            except OverflowError as error:
                raise ValueError('time is outside the supported UTC date range') from error
        return value

    @model_validator(mode='after')
    def validate_time_range(self):
        if self.time_start is not None and self.time_end is not None and self.time_start >= self.time_end:
            raise ValueError('time_start must be before time_end')
        return self
