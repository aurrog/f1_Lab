from unittest.mock import Mock, call

import pytest
from fastapi.testclient import TestClient
from requests import ConnectionError, Response

from backend.app.core.config import Settings
from backend.app.core.models import RepositoryQuery
from backend.app.core.services import build_services


PARAMS={'session_key': 11234, 'driver_number': 12}
CAR_DATA=[
    {**PARAMS, 'date': '2026-03-08T04:00:02Z', 'speed': 160, 'n_gear': 5},
    {**PARAMS, 'date': '2026-03-08T05:00:01+01:00', 'speed': 140, 'n_gear': 4},
    {**PARAMS, 'date': '2026-03-08T04:00:00Z', 'speed': 120, 'n_gear': 3},
]
LOCATION=[
    {**PARAMS, 'date': '2026-03-08T04:00:02+00:00', 'x': 20, 'y': 40, 'z': 6},
    {**PARAMS, 'date': '2026-03-08T04:00:00+00:00', 'x': 0, 'y': 20, 'z': 2},
]


@pytest.fixture
def upstream(api_app, tmp_path, monkeypatch):
    cache_dir=tmp_path / 'cache'
    cache_dir.mkdir()
    settings=Settings(database_url=str(tmp_path / 'test.db'), cache_data_dir=cache_dir)
    api_app.state.services=build_services(settings)
    request=Mock()
    monkeypatch.setattr('backend.app.integrations.openf1.client.requests.get', request)
    return request


def openf1_response(data):
    response=Mock(status_code=200)
    response.json.return_value=data
    return response


def assert_cache_empty(api_app):
    repository=api_app.state.services.telemetry_service.repository
    assert not list(repository.dir_path.iterdir())
    assert repository.database.fetch_one('SELECT * FROM cached_responses') is None


def test_telemetry_caches_full_session_before_filtering(client, api_app, upstream):
    upstream.side_effect=[openf1_response(LOCATION), openf1_response(CAR_DATA)]

    path='/api/v1/telemetry/'
    response=client.get(path, params={
        **PARAMS,
        'time_start': '2026-03-08T05:00:01+01:00',
        'time_end': '2026-03-08T04:00:02Z',
    })

    assert response.status_code == 200
    assert response.json() == [{
        **PARAMS,
        'date': '2026-03-08T04:00:01.000000Z', 'speed': 140, 'n_gear': 4,
        'x': 10, 'y': 30, 'z': 4,
    }]

    full_response=client.get(path, params=PARAMS)
    assert full_response.status_code == 200
    full_data=full_response.json()
    assert [sample['speed'] for sample in full_data] == [120, 140, 160]
    assert [sample['x'] for sample in full_data] == [0, 10, 20]

    repository=api_app.state.services.telemetry_service.repository
    assert repository.get(RepositoryQuery(query_type='get_telemetry', **PARAMS)) == full_data
    assert len(list(repository.dir_path.iterdir())) == 1

    assert client.get(path, params={**PARAMS, 'time_end': '2026-03-08T04:00:01Z'}).json() == full_data[:1]
    assert client.get(path, params={**PARAMS, 'time_start': '2026-03-08T04:00:02Z'}).json() == full_data[2:]
    assert client.get(path, params={**PARAMS, 'time_start': '2026-03-08T04:00:03Z'}).json() == []
    assert upstream.call_args_list == [
        call('https://api.openf1.org/v1/location', params=PARAMS, timeout=20),
        call('https://api.openf1.org/v1/car_data', params=PARAMS, timeout=20),
    ]


@pytest.mark.parametrize('params', [
    {'driver_number': 12},
    {'session_key': 11234},
    {**PARAMS, 'session_key': 'unknown'},
    {**PARAMS, 'driver_number': 0},
    {**PARAMS, 'time_start': 'invalid'},
    {**PARAMS, 'time_start': '1700000000'},
    {**PARAMS, 'time_start': '2026-03-08T04:00:00'},
    {**PARAMS, 'time_start': '0001-01-01T00:00:00+01:00'},
    {**PARAMS, 'time_end': '9999-12-31T23:59:59-01:00'},
    {**PARAMS, 'time_strat': '2026-03-08T04:00:00Z'},
    {**PARAMS, 'time_start': '2026-03-08T04:00:02Z', 'time_end': '2026-03-08T04:00:01Z'},
    {**PARAMS, 'time_start': '2026-03-08T05:00:01+01:00', 'time_end': '2026-03-08T04:00:01Z'},
])
def test_telemetry_rejects_invalid_parameters(client, api_app, upstream, params):
    assert client.get('/api/v1/telemetry/', params=params).status_code == 422
    upstream.assert_not_called()
    assert_cache_empty(api_app)


def test_telemetry_retries_after_an_upstream_failure(client, api_app, upstream):
    upstream.side_effect=[
        openf1_response(LOCATION), ConnectionError('OpenF1 unavailable'),
        openf1_response(LOCATION), openf1_response(CAR_DATA),
    ]
    path='/api/v1/telemetry/'

    with pytest.raises(ConnectionError):
        client.get(path, params=PARAMS)

    repository=api_app.state.services.telemetry_service.repository
    assert repository.get(RepositoryQuery(query_type='get_telemetry', **PARAMS)) is None

    data=client.get(path, params=PARAMS).json()
    assert len(data) == len(CAR_DATA)
    assert client.get(path, params=PARAMS).json() == data
    assert upstream.call_count == 4


def test_laps_normalizes_timestamps_on_cache_miss_and_hit(client, upstream):
    laps=[
        {**PARAMS, 'lap_number': 1, 'date_start': '2026-03-08T05:00:01.123456+01:00', 'lap_duration': 97.414},
        {**PARAMS, 'lap_number': 2, 'date_start': None, 'duration_sector_1': 23.03},
    ]
    upstream.return_value=openf1_response(laps)
    path='/api/v1/laps/'

    first_response=client.get(path, params=PARAMS)
    cached_response=client.get(path, params=PARAMS)

    assert first_response.status_code == cached_response.status_code == 200
    assert first_response.json() == cached_response.json() == [
        {**laps[0], 'date_start': '2026-03-08T04:00:01.123456Z'},
        laps[1],
    ]
    upstream.assert_called_once_with('https://api.openf1.org/v1/laps', params=PARAMS, timeout=20)


def test_laps_returns_not_found_when_openf1_has_no_lap_data(api_app, upstream):
    not_found=Response()
    not_found.status_code=404
    not_found.url='https://api.openf1.org/v1/laps'
    params={'session_key': 11261, 'driver_number': 3}
    laps=[{**params, 'lap_number': 1}]
    upstream.side_effect=[not_found, openf1_response(laps)]

    with TestClient(api_app, raise_server_exceptions=False) as client:
        response=client.get('/api/v1/laps/', params=params)
        assert response.status_code == 404
        assert response.json() == {'detail': 'Lap data not found for this session and driver'}
        assert_cache_empty(api_app)

        available=client.get('/api/v1/laps/', params=params)
        assert available.status_code == 200
        assert available.json() == laps

    assert upstream.call_count == 2


@pytest.mark.parametrize(('route', 'params'), [
    ('races', {'year': 0}),
    ('races', {'yaer': 2024}),
    ('drivers', {'session_key': 'invalid'}),
    ('laps', {'session_key': 11234, 'driver_number': -1}),
])
def test_invalid_queries_do_not_touch_cache(client, api_app, upstream, route, params):
    assert client.get(f'/api/v1/{route}/', params=params).status_code == 422
    upstream.assert_not_called()
    assert_cache_empty(api_app)


@pytest.mark.parametrize(('route', 'params', 'requests_per_fetch'), [
    ('races', {'year': 2026}, 1),
    ('drivers', {'session_key': 11234}, 1),
    ('laps', PARAMS, 1),
    ('telemetry', PARAMS, 2),
])
def test_empty_datasets_are_returned_without_caching(client, api_app, upstream, route, params, requests_per_fetch):
    upstream.return_value=openf1_response([])

    for _ in range(2):
        response=client.get(f'/api/v1/{route}/', params=params)
        assert response.status_code == 200
        assert response.json() == []
        assert_cache_empty(api_app)

    assert upstream.call_count == 2 * requests_per_fetch


@pytest.mark.parametrize(('route', 'params', 'payload'), [
    ('races', {'year': 2026}, {'detail': 'Bad response'}),
    ('drivers', {'session_key': 11234}, [{'session_key': 11261, 'driver_number': 12}]),
    ('laps', PARAMS, [{**PARAMS, 'lap_number': 1, 'date_start': 'invalid'}]),
    ('telemetry', PARAMS, [{'detail': 'Bad response'}]),
])
def test_bad_provider_responses_do_not_create_cache(api_app, upstream, route, params, payload):
    upstream.return_value=openf1_response(payload)

    with TestClient(api_app, raise_server_exceptions=False) as client:
        assert client.get(f'/api/v1/{route}/', params=params).status_code == 500

    assert_cache_empty(api_app)


def test_telemetry_without_coordinates_does_not_create_cache(client, api_app, upstream):
    upstream.side_effect=[openf1_response([]), openf1_response(CAR_DATA)]

    response=client.get('/api/v1/telemetry/', params=PARAMS)

    assert response.status_code == 200
    assert len(response.json()) == len(CAR_DATA)
    assert all(sample['x'] is None for sample in response.json())
    assert_cache_empty(api_app)


def test_health_does_not_use_cache(client, api_app, upstream):
    assert client.get('/api/v1/health/').status_code == 200
    upstream.assert_not_called()
    assert_cache_empty(api_app)
