import pytest

from backend.app.core.models import RepositoryQuery


def test_unknown_query_has_no_cache(repository):
    query = RepositoryQuery(
        query_type="get_drivers",
        session_key=9123,
    )

    assert repository.get(query) is None


def test_saved_drivers_can_be_loaded(repository):
    query = RepositoryQuery(
        query_type="get_drivers",
        session_key=9123,
    )
    data = [{"driver_number": 1}]

    repository.write(query.get_id(), data)
    result = repository.get(query)

    assert result == data


@pytest.mark.parametrize(('value', 'error'), [(object(), TypeError), (float('nan'), ValueError)])
def test_failed_write_preserves_cached_data(repository, value, error):
    query=RepositoryQuery(query_type='get_telemetry', session_key=9123, driver_number=12)
    cached_data=[{'speed': 100}]
    repository.write(query.get_id(), cached_data)

    with pytest.raises(error):
        repository.write(query.get_id(), [{'speed': value}])

    assert repository.get(query) == cached_data
    assert list(repository.dir_path.iterdir()) == [repository.dir_path / f'{query.get_id()}.json']


@pytest.mark.parametrize('contents', [b'[]', b'{', b'\xff'])
def test_unusable_existing_file_is_a_cache_miss(repository, contents):
    query=RepositoryQuery(query_type='get_drivers', session_key=9123)
    repository.write(query.get_id(), [{'driver_number': 1}])
    (repository.dir_path / f'{query.get_id()}.json').write_bytes(contents)

    assert repository.get(query) is None
