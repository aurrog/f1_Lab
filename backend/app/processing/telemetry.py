from bisect import bisect_left
from datetime import timedelta

from backend.app.processing.dates import format_utc_datetime, parse_utc_datetime


COORDINATES=('x', 'y', 'z')
MAX_LOCATION_GAP=timedelta(seconds=2)


def merge_telemetry(car_data, location):
    positions={
        parse_utc_datetime(sample['date']): {axis: sample[axis] for axis in COORDINATES}
        for sample in location
        if all(sample.get(axis) is not None for axis in COORDINATES)
    }
    position_dates=sorted(positions)

    car_samples=[(parse_utc_datetime(sample['date']), sample) for sample in car_data]
    car_samples.sort(key=lambda sample: sample[0])

    return [
        {**sample, 'date': format_utc_datetime(date), **interpolate_position(date, position_dates, positions)}
        for date, sample in car_samples
    ]


def interpolate_position(date, position_dates, positions):
    index=bisect_left(position_dates, date)
    if index < len(position_dates) and position_dates[index] == date:
        return positions[date]
    if index == 0 or index == len(position_dates):
        return dict.fromkeys(COORDINATES)

    left_date=position_dates[index-1]
    right_date=position_dates[index]
    gap=right_date-left_date
    if gap > MAX_LOCATION_GAP:
        return dict.fromkeys(COORDINATES)

    fraction=(date-left_date)/gap
    left=positions[left_date]
    right=positions[right_date]
    return {axis: left[axis] + (right[axis]-left[axis])*fraction for axis in COORDINATES}
