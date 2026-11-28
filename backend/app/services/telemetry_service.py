import logging

from backend.app.core.models import RepositoryQuery
from backend.app.integrations.contract import F1Client
from backend.app.models.queries import TelemetryQuery
from backend.app.processing.dates import format_utc_datetime
from backend.app.processing.telemetry import merge_telemetry
from backend.storage.contracts import BaseRepository


logger=logging.getLogger(__name__)


class TelemetryService:
    def __init__(self, data_client:F1Client, repository: BaseRepository):
        self.data_client=data_client
        self.repository=repository

    def get_telemetry(self, query: TelemetryQuery):
        logger.info('Getting telemetry: session_key=%s driver_number=%s', query.session_key, query.driver_number)

        repository_query=RepositoryQuery(
            query_type='get_telemetry',
            session_key=query.session_key,
            driver_number=query.driver_number,
        )

        data=self.repository.get(repository_query)
        if data is None:
            logger.info('Cache miss: session_key=%s driver_number=%s', query.session_key, query.driver_number)
            location=self.data_client.get_location(query.session_key, query.driver_number)
            car_data=self.data_client.get_car_data(query.session_key, query.driver_number)
            data=merge_telemetry(car_data, location)
            if any(sample['x'] is not None for sample in data):
                self.repository.write(repository_query.get_id(), data)
        else:
            logger.debug('Cache hit: session_key=%s driver_number=%s', query.session_key, query.driver_number)

        if query.time_start is None and query.time_end is None:
            return data

        # UTC timestamps with fixed precision sort in chronological order.
        time_start=format_utc_datetime(query.time_start) if query.time_start is not None else None
        time_end=format_utc_datetime(query.time_end) if query.time_end is not None else None
        return [
            sample for sample in data
            if (time_start is None or sample['date'] >= time_start)
            and (time_end is None or sample['date'] < time_end)
        ]
