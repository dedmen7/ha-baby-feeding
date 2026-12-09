# Changelog

## 0.4.2

- Added an on/off toggle (**Use fixed morning start**) in Day schedule settings so parents can easily enable or disable the fixed morning anchor (`08:00`) without having to clear a time input.

## 0.4.1

- Daily totals, daily goal and today's outlook always count per calendar day (`00:00–23:59`), so overnight and early-morning bottles count towards the current day. The configured morning start (`morning_start`) remains the anchor for the daytime rhythm and the next bottle when night feeds are disabled.

## 0.4.0

- The bottle form follows the local date at midnight. Use the diary to record a bottle from an earlier day. Saved feeds can be deleted from the diary after checking the date, time and amount.

- Set a morning bottle time and track a personal daily feeding goal in the card. The reminder and forecast follow the same morning transition, and when a morning start is set the daily total and goal count from that morning start to the next morning.
- Optional **No night feeds (daytime only)** setting (`no_night_feeds`) to skip overnight bottles and schedule the next bottle directly at the configured morning start.

## 0.3.1

- The card follows the language each user picked in their profile, so one parent can use it in English and the other in Dutch. Without a choice it follows the Home Assistant system language, as before.

## 0.3.0

- The start of the night is configurable (default 22:30, earliest 18:00) in the card settings and in `baby_feeding.set_settings` (`night_starts_at`). A bottle started at or after that time gets the night interval.
- The card follows the Home Assistant system language, like the entity names and notifications, instead of the browser language.

## 0.2.1

- The card URL carries a content hash, so browsers and the phone apps load the new card right after an update instead of a cached one.

## 0.2.0

- **Breaking:** entity IDs are English and fixed: `sensor.baby_feeding_next_feeding`, `sensor.baby_feeding_next_bottle`, `sensor.baby_feeding_progress`, `sensor.baby_feeding_status` and `calendar.baby_feeding_diary`. The status attributes are English too (`standard_amount`, `feeds`, …) and the status state is `open` or `saved`.
- The integration is called Baby Feeding. Entity names, reminders, lock-screen texts, widget texts and refusal messages are English with a Dutch translation, chosen by the Home Assistant language.
- The dashboard card is English with a Dutch translation, chosen by each user's language.
- Amounts are shown in ml (cc in Dutch); the import accepts both.
- Open-source README, MIT license, contributing guide, brand icon and CI for HACS, hassfest and tests.

## 0.1.0

- First version: feeding diary with its own storage and a read-only calendar, the day and night rhythm, one critical reminder per planned moment, bottles up to 24 hours ahead, widget sensors with `update_widgets`, a silent lock-screen countdown, the bundled dashboard card and a one-time calendar import.
