from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from backend.app.api.dependencies import get_laps_service
from backend.app.integrations.contract import LapsNotFoundError
from backend.app.models.queries import LapsQuery
from backend.app.services.laps_service import LapService


router=APIRouter(
    prefix='/laps',
    tags=['Laps'],
)


@router.get(
    '/',
    summary='Получить данные о кругах пилота',
    responses={404: {'description': 'Данные о кругах не найдены'}},
)
def get_laps(query: Annotated[LapsQuery, Query()], laps_service: Annotated[LapService, Depends(get_laps_service)]):
    try:
        return laps_service.get_laps(query)
    except LapsNotFoundError as error:
        raise HTTPException(status_code=404, detail='Lap data not found for this session and driver') from error

