import logging

from backend.app.core.models import RepositoryQuery
from backend.app.integrations.contract import F1Client
from backend.app.models.queries import LapsQuery
from backend.app.processing.dates import format_utc_datetime, parse_utc_datetime
from backend.storage.contracts import BaseRepository


logger=logging.getLogger(__name__)


def laps_processing(laps):
    return [
        {**lap, 'date_start': format_utc_datetime(parse_utc_datetime(lap['date_start']))}
        if lap.get('date_start') is not None else lap
        for lap in laps
    ]


class LapService:
    def __init__(self, data_client: F1Client, repository: BaseRepository):
        self.data_client=data_client
        self.file_repository=repository

    def get_laps(self, query: LapsQuery):
        logger.info('Getting laps: session_key=%s driver_number=%s', query.session_key, query.driver_number)

        repository_query=RepositoryQuery(
            query_type='get_laps',
            session_key=query.session_key,
            driver_number=query.driver_number,
        )

        cached_data=self.file_repository.get(repository_query)
        if cached_data is not None:
            logger.debug('Cache hit: session_key=%s driver_number=%s', query.session_key, query.driver_number)
            return laps_processing(cached_data)

        logger.info('Cache miss: session_key=%s driver_number=%s', query.session_key, query.driver_number)
        data_loaded=self.data_client.get_laps(query.session_key, query.driver_number)
        laps=laps_processing(data_loaded)
        self.file_repository.write(repository_query.get_id(), data_loaded)

        return laps
