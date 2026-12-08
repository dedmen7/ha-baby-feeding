# Baby Feeding for Home Assistant

[![Validate](https://github.com/dedmen7/ha-baby-feeding/actions/workflows/validate.yml/badge.svg)](https://github.com/dedmen7/ha-baby-feeding/actions/workflows/validate.yml)
[![Tests](https://github.com/dedmen7/ha-baby-feeding/actions/workflows/tests.yml/badge.svg)](https://github.com/dedmen7/ha-baby-feeding/actions/workflows/tests.yml)
[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories/)

A Home Assistant integration for bottle feeding. It keeps a diary of the bottles you give, reminds both parents when the next bottle is due, and shows the countdown on a dashboard card, in phone widgets and on the iPhone lock screen.

> **Status:** early and opinionated. The rhythm is the one this was built for: three hours by day and a configurable night interval for bottles started between 22:30 and 07:00. The interface is English with a Dutch translation; amounts are in ml (shown as cc in Dutch). More translations and configurable times are welcome as contributions.

## Features

- **Feeding rhythm** – three hours between bottles by day; bottles started at night use the night interval (four hours by default, or your own choice of three to eight). The night runs from 22:30 to 07:00 by default; the start can be set between 18:00 and 23:59. An optional local morning time caps the last night interval. With a five-hour night and an 08:00 morning, a 02:00 bottle leads to 07:00 and then 10:00. A 05:00 bottle leads to 08:00 and then 11:00. After the first day bottle, three hours count from its actual start.
- **One reminder per planned moment** – a critical notification on the phones you choose, with the planned time and any delay when it is sent. Changing the settings never repeats a reminder for a moment that has already alerted.
- **Bottles ahead** – a bottle can be saved up to 24 hours in advance; the next reminder then counts from that bottle.
- **Diary** – add earlier feeds, change or delete feeds, and see daily and weekly totals. Set a personal goal to see how many bottles have already been given since local midnight. Bottles saved ahead count as given once their time arrives. The timeline projects the total for the local calendar day and compares it with the daily goal. If a bottle is overdue, the projection assumes it is given now. The diary is stored by the integration and is also shown as a read-only calendar.
- **Intake** – see the recorded bottle count and amount across the last 24 elapsed hours and on each selected diary date. An optional weight in grams shows the [Voedingscentrum](https://www.voedingscentrum.nl/nl/zwanger-en-kind/borstvoeding-en-flesvoeding/flesvoeding-geven/hoeveel-flesvoeding-heeft-mijn-baby-nodig-) general estimate of roughly 150 ml/kg per 24 hours for exclusive formula feeding after initial build-up. Follow individual advice from your child health clinic. The estimate is for comparison with recorded intake. Open the per-bottle example and enter a bottle count to compare averages. This calculation is independent of the daily goal and does not change any settings or reminders.
- **Widgets** – `sensor.baby_feeding_next_bottle` (for example `14:30`, `Now` or `Not planned`, in the Home Assistant language) and `sensor.baby_feeding_progress` (0–100 % in steps of five). Phones get an `update_widgets` command after a change.
- **Lock screen** – a silent Live Activity that counts down before the planned time and shows elapsed time afterward, also in the Dynamic Island.
- **Dashboard card** – shipped with the integration and loaded on every dashboard; there is no resource to add.

## Requirements

- Home Assistant 2026.7.0 or later.
- The Home Assistant Companion app on the phones that should get reminders. For iPhones, allow **Critical Notifications** and **Live Activities** for Home Assistant in the iOS settings (iOS 17.2 or later for Live Activities).

## Installation

### HACS (recommended)

1. In HACS, open **⋮ → Custom repositories**.
2. Add `https://github.com/dedmen7/ha-baby-feeding` with type **Integration**.
3. Install **Baby Feeding** and restart Home Assistant.

### Manual

Copy `custom_components/baby_feeding` into the `custom_components` folder of your Home Assistant configuration and restart.

## Configuration

Go to **Settings → Devices & services → Add integration → Baby Feeding**. Choose:

- **Phones for reminders** – the `notify.mobile_app_*` actions of the parents' phones.
- **Dashboard path** – the view the reminder and the lock-screen countdown open, for example `/lovelace/baby`.

Both can be changed later under **Configure**. The default amount, the agreed maximum, the night interval and the start of the night, morning bottle time and optional daily goal are set on the card's settings tab.

## Dashboard card

```yaml
type: custom:baby-feeding-card
mode: main   # main, history, settings or timer
```

| Mode | Shows |
|---|---|
| `main` | Countdown, the bottle form, totals and the expected bottles for the next 24 hours |
| `history` | The diary by date. Open a saved feed to edit it or confirm its deletion. |
| `settings` | Default amount, maximum, night rhythm, morning bottle and daily goal |
| `timer` | Only the countdown, for a home view; add `navigation_path: /lovelace/baby` to open the feeding view on tap |

## Entities

| Entity | Content |
|---|---|
| `sensor.baby_feeding_next_feeding` | Timestamp of the next bottle |
| `sensor.baby_feeding_next_bottle` | Time of the next bottle as text, for widgets |
| `sensor.baby_feeding_progress` | Progress towards the next bottle in % |
| `sensor.baby_feeding_status` | `open` or `saved`, with the plan, settings and last week's feeds as attributes, used by the card |
| `calendar.baby_feeding_diary` | The diary as a read-only calendar |

Entity IDs are always English; names, texts and notifications follow the Home Assistant language (English, or Dutch).

## Actions

| Action | Purpose |
|---|---|
| `baby_feeding.save_bottle` | Save a bottle (`start`, `amount`); the next reminder counts from it. On today’s date or up to 24 hours ahead. For an older date, use Add earlier feed in the diary. |
| `baby_feeding.add_earlier_feed` | Add a past feed without moving the reminder |
| `baby_feeding.update_feed` | Change the time or amount of a feed (`feed_id`, `start`, `amount`) |
| `baby_feeding.delete_feed` | Remove a feed (`feed_id`) |
| `baby_feeding.new_bottle` | Open a new bottle in the card |
| `baby_feeding.set_settings` | Default amount, maximum, night interval, night start (`night_starts_at`), optional morning time (`morning_start`), daily count target (`daily_goal`) and weight (`weight_grams`, zero clears it). Omit the new fields to preserve them. Clear the time with an empty string and the goal with zero |
| `baby_feeding.import_calendar` | One-time import of feeds named like `70 ml` or `70 cc` from an existing calendar, into an empty diary |

Refused changes return a translated message, for example a second feed in the same minute or a bottle more than 24 hours ahead.

## Translations

The card follows the language each user picked in their profile, and the Home Assistant system language when they picked none. The sensors, reminders and lock-screen texts follow the system language. English is the default and Dutch is included. Add a language by adding a table to `texts.py`, a file in `translations/` and an entry in `BABY_FEEDING_TEXT` in the card.

## Privacy

Everything stays in your Home Assistant. The diary is stored in `.storage/baby_feeding`; notifications go only to the phones you select. The large card attributes are excluded from the recorder.

## Development

```bash
python -m pip install pytest-homeassistant-custom-component
python -m pytest
```

```bash
npm install
npm run test:card
```

The feeding rules live in plain Python (`schedule.py`, `planning.py`, `diary.py`, `display.py`) and are tested without Home Assistant; `test_integration.py` covers the integration in a running Home Assistant. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
