"""Feeding rhythm: three hours by day and the night interval for bottles started at night (from 22:30 unless set earlier)."""

from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

DAY_INTERVAL_HOURS = 3
DEFAULT_NIGHT_INTERVAL_HOURS = 4
MINIMUM_NIGHT_INTERVAL_HOURS = 3
MAXIMUM_NIGHT_INTERVAL_HOURS = 8
NIGHT_STARTS_AT = time(hour=22, minute=30)
EARLIEST_NIGHT_START = time(hour=18)
NIGHT_ENDS_AT = time(hour=7)


@dataclass(frozen=True)
class NightRhythm:
    """The parents' choice for nights: the default four hours or their own interval."""

    custom_enabled: bool = False
    custom_hours: int = DEFAULT_NIGHT_INTERVAL_HOURS
    starts_at: time = NIGHT_STARTS_AT
    morning_start: time | None = None
    no_night_feeds: bool = False

    def __post_init__(self) -> None:
        whole_hours = isinstance(self.custom_hours, int) and not isinstance(self.custom_hours, bool)
        if not whole_hours or not MINIMUM_NIGHT_INTERVAL_HOURS <= self.custom_hours <= MAXIMUM_NIGHT_INTERVAL_HOURS:
            raise ValueError('Choose a night interval of 3 to 8 whole hours.')
        if not isinstance(self.starts_at, time) or self.starts_at < EARLIEST_NIGHT_START:
            raise ValueError('The night starts between 18:00 and 23:59.')

        if self.morning_start is not None and (
            not isinstance(self.morning_start, time) or self.morning_start.hour >= 12
            or self.morning_start.second or self.morning_start.microsecond or self.morning_start.tzinfo is not None
        ):
            raise ValueError('Choose a morning start between 00:00 and 11:59.')

    @property
    def interval_hours(self) -> int:
        return self.custom_hours if self.custom_enabled else DEFAULT_NIGHT_INTERVAL_HOURS


def started_at_night(*, start: datetime, time_zone: ZoneInfo, starts_at: time = NIGHT_STARTS_AT, morning_start: time | None = None) -> bool:
    local = _aware(start).astimezone(time_zone)
    if morning_start is None or morning_start >= NIGHT_ENDS_AT:
        return local.time() >= starts_at or local.time() < NIGHT_ENDS_AT
    morning = datetime.combine(date=local.date(), time=morning_start, tzinfo=time_zone).astimezone(UTC)
    return local.time() >= starts_at or start.astimezone(UTC) < morning


def interval_hours(*, start: datetime, night_rhythm: NightRhythm, time_zone: ZoneInfo) -> int:
    at_night = started_at_night(start=start, time_zone=time_zone, starts_at=night_rhythm.starts_at, morning_start=night_rhythm.morning_start)
    return night_rhythm.interval_hours if at_night else DAY_INTERVAL_HOURS


def next_due(*, start: datetime, night_rhythm: NightRhythm, time_zone: ZoneInfo) -> datetime:
    actual = _aware(start).astimezone(UTC)
    local_start = actual.astimezone(time_zone)
    if night_rhythm.no_night_feeds and started_at_night(
        start=start, time_zone=time_zone, starts_at=night_rhythm.starts_at, morning_start=night_rhythm.morning_start
    ):
        morning_time = night_rhythm.morning_start or NIGHT_ENDS_AT
        target_day = local_start.date() + timedelta(days=1) if local_start.time() >= night_rhythm.starts_at else local_start.date()
        return datetime.combine(date=target_day, time=morning_time, tzinfo=time_zone).astimezone(UTC)
    hours = interval_hours(start=start, night_rhythm=night_rhythm, time_zone=time_zone)
    # Adding in UTC counts elapsed hours across a daylight-saving change.
    due = actual + timedelta(hours=hours)
    if night_rhythm.morning_start is None:
        return due
    # Use the local calendar day at the end of the interval, also when it crosses midnight or a clock change.
    due_day = due.astimezone(time_zone).date()
    if local_start.date() == due_day and local_start.time() >= NIGHT_ENDS_AT:
        return due
    morning = datetime.combine(date=due_day, time=night_rhythm.morning_start, tzinfo=time_zone).astimezone(UTC)
    return morning if actual < morning <= due else due


def _aware(moment: datetime) -> datetime:
    if moment.tzinfo is None:
        raise ValueError('A feeding moment needs a time zone.')
    return moment
