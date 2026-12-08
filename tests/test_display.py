"""What the widgets and the lock screen show for the current plan."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from custom_components.baby_feeding.display import feeding_reminder, lock_screen_message, next_bottle_text, progress_percent
from custom_components.baby_feeding.planning import Plan

AMSTERDAM = ZoneInfo('Europe/Amsterdam')
DASHBOARD = '/dashboard-main/voeding'
STYLE = {
    'notification_icon': 'mdi:baby-bottle-outline', 'notification_icon_color': '#D88959', 'background_color': '#1C1C1E',
    'text_color': '#E8E2DC', 'progress_bar_color': '#D88959', 'url': DASHBOARD,
}


def local(value: str) -> datetime:
    return datetime.fromisoformat(value).replace(tzinfo=AMSTERDAM)


def plan(*, start: str, due: str, alerted: bool = False) -> Plan:
    return Plan(feed_id='feed-1', feed_start=local(start), due=local(due), alerted=alerted, claimed=alerted)


@pytest.mark.parametrize(('due', 'expected'), [('2026-11-14T14:12', '14:12'), ('2026-11-15T03:10', '03:10'), ('2026-11-14T12:38', 'Now'), ('2026-11-14T11:00', 'Now')])
def test_next_bottle_text_shows_the_local_clock_time_or_now(due: str, expected: str) -> None:
    current = plan(start='2026-11-14T09:00', due=due)
    assert next_bottle_text(plan=current, now=local('2026-11-14T12:38'), time_zone=AMSTERDAM, language='en') == expected


def test_next_bottle_text_without_a_plan() -> None:
    assert next_bottle_text(plan=None, now=local('2026-11-14T12:38'), time_zone=AMSTERDAM, language='en') == 'Not planned'


@pytest.mark.parametrize(
    ('now', 'expected'),
    [
        ('2026-11-14T10:00:00', 0), ('2026-11-14T10:08:59', 0), ('2026-11-14T10:09:00', 5), ('2026-11-14T11:30:00', 50),
        ('2026-11-14T12:59:59', 95), ('2026-11-14T13:00:00', 100), ('2026-11-14T15:00:00', 100), ('2026-11-14T09:00:00', 0),
    ],
)
def test_progress_fills_in_steps_of_five(now: str, expected: int) -> None:
    assert progress_percent(plan=plan(start='2026-11-14T10:00', due='2026-11-14T13:00'), now=local(now)) == expected


def test_progress_without_a_plan_is_empty() -> None:
    assert progress_percent(plan=None, now=local('2026-11-14T11:30')) == 0


def test_lock_screen_counts_down_to_the_next_bottle() -> None:
    message = lock_screen_message(plan=plan(start='2026-11-14T17:00', due='2026-11-14T20:00'), now=local('2026-11-14T17:30'), time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language='en')
    assert message == {
        'title': 'Next bottle',
        'message': 'at 20:00 · last bottle 17:00',
        'data': {
            'tag': 'baby_feeding', 'live_update': True, 'silent': True, 'chronometer': True, 'when': local('2026-11-14T20:00').timestamp(), 'when_relative': False,
            'critical_text': '20:00', 'progress_bar_direction': 'increasing', **STYLE,
        },
    }


def test_lock_screen_names_a_bottle_that_is_set_ahead() -> None:
    message = lock_screen_message(plan=plan(start='2026-11-14T17:10', due='2026-11-14T20:10'), now=local('2026-11-14T16:50'), time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language='en')
    assert message['message'] == 'at 20:10 · bottle at 17:10'
    assert message['data']['when'] == local('2026-11-14T20:10').timestamp()


@pytest.mark.parametrize(('due', 'summary'), [
    ('2026-11-14T17:30', 'Gepland om 17:30 · nu aan de beurt'),
    ('2026-11-14T17:20', 'Gepland om 17:20 · 10 min over tijd'),
    ('2026-11-14T16:17', 'Gepland om 16:17 · 1 uur 13 min over tijd'),
])
def test_overdue_reminder_and_live_activity_use_the_original_deadline(due: str, summary: str) -> None:
    planned = plan(start='2026-11-14T13:30', due=due)
    now = local('2026-11-14T17:30')
    message = lock_screen_message(plan=planned, now=now, time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language='nl')
    assert message == {
        'title': 'Fles over tijd',
        'message': summary,
        'data': {
            'tag': 'baby_feeding', 'live_update': True, 'silent': True,
            'chronometer': True, 'when': local(due).timestamp(), 'when_relative': False,
            'progress': 1, 'progress_max': 1, 'critical_text': 'Sinds ' + due[-5:], **STYLE,
        },
    }
    reminder = feeding_reminder(plan=planned, now=now, time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language='nl')
    assert reminder['message'].startswith(summary + '. ')
    assert reminder['data']['push']['sound'] == {'name': 'default', 'critical': 1, 'volume': 1.0}


def test_overdue_minutes_are_elapsed_time_through_a_clock_change() -> None:
    due = datetime.fromisoformat('2026-10-25T02:50:00+02:00')
    planned = Plan(feed_id='feed-1', feed_start=local('2026-10-24T22:50'), due=due)
    reminder = feeding_reminder(
        plan=planned, now=datetime.fromisoformat('2026-10-25T02:10:00+01:00'),
        time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language='en',
    )
    assert reminder['message'].startswith('Scheduled for 02:50 · 20 min overdue.')


def test_lock_screen_stays_untouched_without_a_plan() -> None:
    assert lock_screen_message(plan=None, now=local('2026-11-14T17:30'), time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language='en') is None


@pytest.mark.parametrize(('language', 'texts'), [
    ('nl', ('Niet gepland', 'om 20:00 · laatste fles 17:00', 'Volgende fles')),
    ('nl-BE', ('Niet gepland', 'om 20:00 · laatste fles 17:00', 'Volgende fles')),
    ('de', ('Not planned', 'at 20:00 · last bottle 17:00', 'Next bottle')),
])
def test_texts_follow_the_home_assistant_language_with_english_as_fallback(language: str, texts: tuple[str, str, str]) -> None:
    not_planned, countdown, title = texts
    assert next_bottle_text(plan=None, now=local('2026-11-14T17:30'), time_zone=AMSTERDAM, language=language) == not_planned
    message = lock_screen_message(plan=plan(start='2026-11-14T17:00', due='2026-11-14T20:00'), now=local('2026-11-14T17:30'), time_zone=AMSTERDAM, dashboard_url=DASHBOARD, language=language)
    assert (message['message'], message['title']) == (countdown, title)
