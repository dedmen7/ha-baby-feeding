"""What widgets and the lock screen show for the plan: plain texts and the Live Activity message."""

from datetime import datetime
from typing import Any
from zoneinfo import ZoneInfo

from .planning import Plan
from .texts import text

LIVE_ACTIVITY_TAG = 'baby_feeding'
STYLE = {
    'notification_icon': 'mdi:baby-bottle-outline',
    'notification_icon_color': '#D88959',
    'background_color': '#1C1C1E',
    'text_color': '#E8E2DC',
    'progress_bar_color': '#D88959',
}


def next_bottle_text(*, plan: Plan | None, now: datetime, time_zone: ZoneInfo, language: str) -> str:
    if plan is None:
        return text(language, 'not_planned')
    return _clock(moment=plan.due, time_zone=time_zone) if plan.due > now else text(language, 'now')


def progress_percent(*, plan: Plan | None, now: datetime) -> int:
    if plan is None or plan.due <= plan.feed_start:
        return 0
    elapsed = (now - plan.feed_start).total_seconds()
    span = (plan.due - plan.feed_start).total_seconds()
    # Steps of five keep widget refreshes rare without hiding real progress.
    return max(0, min(100, int(elapsed * 20 // span) * 5))


def feeding_reminder(*, plan: Plan, now: datetime, time_zone: ZoneInfo, dashboard_url: str, language: str) -> dict[str, Any]:
    summary = _due_status(due=plan.due, now=now, time_zone=time_zone, language=language)
    return {
        'title': text(language, 'reminder_title'),
        'message': text(language, 'reminder_message', summary=summary),
        'data': {'url': dashboard_url, 'push': {'sound': {'name': 'default', 'critical': 1, 'volume': 1.0}}},
    }


def lock_screen_message(*, plan: Plan | None, now: datetime, time_zone: ZoneInfo, dashboard_url: str, language: str) -> dict[str, Any] | None:
    if plan is None:
        return None
    title = text(language, 'next_bottle')
    due_clock = _clock(moment=plan.due, time_zone=time_zone)
    base = {
        'tag': LIVE_ACTIVITY_TAG, 'live_update': True, 'silent': True,
        'chronometer': True, 'when': plan.due.timestamp(), 'when_relative': False,
        **STYLE, 'url': dashboard_url,
    }
    if plan.due <= now:
        data = {**base, 'progress': 1, 'progress_max': 1, 'critical_text': text(language, 'due_since', due=due_clock)}
        return {
            'title': text(language, 'bottle_overdue'),
            'message': _due_status(due=plan.due, now=now, time_zone=time_zone, language=language),
            'data': data,
        }
    feed_key = 'bottle_ahead' if plan.feed_start > now else 'last_bottle'
    feed = text(language, feed_key, time=_clock(moment=plan.feed_start, time_zone=time_zone))
    data = {**base, 'critical_text': due_clock, 'progress_bar_direction': 'increasing'}
    return {'title': title, 'message': text(language, 'countdown', due=due_clock, feed=feed), 'data': data}


def _due_status(*, due: datetime, now: datetime, time_zone: ZoneInfo, language: str) -> str:
    minutes_late = int(max(0, now.timestamp() - due.timestamp()) // 60)
    due_clock = _clock(moment=due, time_zone=time_zone)
    if minutes_late == 0:
        return text(language, 'due_now', due=due_clock)
    hours, minutes = divmod(minutes_late, 60)
    elapsed = text(language, 'late_hours', hours=str(hours), minutes=str(minutes)) if hours else f'{minutes} min'
    return text(language, 'due_late', due=due_clock, elapsed=elapsed)


def _clock(*, moment: datetime, time_zone: ZoneInfo) -> str:
    return moment.astimezone(time_zone).strftime('%H:%M')
