"""Texts the integration sends to phones and widgets, in English with translations per Home Assistant language."""

TEXTS = {
    'en': {
        'not_planned': 'Not planned',
        'now': 'Now',
        'next_bottle': 'Next bottle',
        'bottle_overdue': 'Bottle overdue',
        'due_since': 'Since {due}',
        'due_now': 'Scheduled for {due} · due now',
        'due_late': 'Scheduled for {due} · {elapsed} overdue',
        'late_hours': '{hours} h {minutes} min',
        'countdown': 'at {due} · {feed}',
        'last_bottle': 'last bottle {time}',
        'bottle_ahead': 'bottle at {time}',
        'reminder_title': 'Time for the bottle',
        'reminder_message': '{summary}. Fill in the amount drunk and tap Save.',
        'unit': 'ml',
    },
    'nl': {
        'not_planned': 'Niet gepland',
        'now': 'Nu',
        'next_bottle': 'Volgende fles',
        'bottle_overdue': 'Fles over tijd',
        'due_since': 'Sinds {due}',
        'due_now': 'Gepland om {due} · nu aan de beurt',
        'due_late': 'Gepland om {due} · {elapsed} over tijd',
        'late_hours': '{hours} uur {minutes} min',
        'countdown': 'om {due} · {feed}',
        'last_bottle': 'laatste fles {time}',
        'bottle_ahead': 'fles om {time}',
        'reminder_title': 'Tijd voor de voeding',
        'reminder_message': '{summary}. Vul de gedronken hoeveelheid in en tik op Opslaan.',
        'unit': 'cc',
    },
}


def text(language: str, key: str, **values: str) -> str:
    table = TEXTS.get(language.split('-')[0].lower(), TEXTS['en'])
    return table[key].format(**values)
