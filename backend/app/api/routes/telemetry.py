from typing import Annotated

from fastapi import APIRouter, Depends, Query

from backend.app.api.dependencies import get_telemetry_service
from backend.app.models.queries import TelemetryQuery
from backend.app.services.telemetry_service import TelemetryService


router=APIRouter(
    prefix='/telemetry',
    tags=['Telemetry']
)


@router.get('/', summary='Получить телеметрию пилота за гонку')
def get_telemetry(
    query: Annotated[TelemetryQuery, Query()],
    telemetry_service: Annotated[TelemetryService, Depends(get_telemetry_service)],
):
    return telemetry_service.get_telemetry(query)
