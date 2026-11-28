from backend.app.processing.telemetry import merge_telemetry


def test_merge_keeps_car_samples_outside_the_location_coverage_and_in_gaps():
    car_data=[
        {'date': f'2026-03-08T04:00:{second:02d}Z', 'brake': brake}
        for second, brake in [(0, 0), (1, 100), (5, 0), (9, 100), (10, 0)]
    ]
    location=[
        {'date': '2026-03-08T04:00:01Z', 'x': 10, 'y': 20, 'z': 30},
        {'date': '2026-03-08T04:00:09Z', 'x': 30, 'y': 40, 'z': 50},
    ]

    merged=merge_telemetry(car_data, location)

    assert [(row['x'], row['y'], row['z']) for row in merged] == [
        (None, None, None), (10, 20, 30), (None, None, None), (30, 40, 50), (None, None, None),
    ]
    assert [row['brake'] for row in merged] == [0, 100, 0, 100, 0]


def test_merge_supports_an_empty_location_stream():
    car_data=[{'date': '2026-03-08T04:00:01.123456Z', 'speed': 100}]

    assert merge_telemetry(car_data, []) == [{**car_data[0], 'x': None, 'y': None, 'z': None}]


def test_merge_ignores_incomplete_location_samples():
    car_data=[{'date': '2026-03-08T04:00:01Z', 'speed': 100}]
    location=[
        {'date': '2026-03-08T04:00:00Z', 'x': 0, 'y': 10, 'z': 20},
        {'date': '2026-03-08T04:00:01Z', 'x': 100, 'y': None},
        {'date': '2026-03-08T04:00:02Z', 'x': 10, 'y': 20, 'z': 30},
    ]

    assert merge_telemetry(car_data, location) == [{
        'date': '2026-03-08T04:00:01.000000Z', 'speed': 100, 'x': 5, 'y': 15, 'z': 25,
    }]
