# Spec: Renewing the sign-in on the first tap

Status: agreed, 2026-12-06. Roadmap item: **Faster entry → Renew the sign-in on the first tap**.
Replaced on 2026-12-18 by [apps-script-web-app.md](apps-script-web-app.md): the app no longer signs in to Google.

## Why

Google's sign-in in the app lasts one hour, and a browser-only app can't renew it in the background (that needs a
server, which the app deliberately doesn't have). Today the app waits until something needs Google: Месец says to
tap Влез, the badge shows **Влез**, or a save stops to open Google's window. The author wants the renewal to happen
up front, on the first tap, so the app is ready by the time it's needed.

## Behaviour

### When it renews

- On the **first tap anywhere in the app** after it is **opened or returned to** (switching back from another app,
  unlocking the phone, a fresh start).
- Only if Google's sign-in has **run out or has less than 10 minutes left**. With more time left, nothing happens.
- The tap opens Google's short window, which closes by itself, and **the tap still does its normal job** (a keypad
  digit is typed, a tab opens, a category is chosen).
- Once renewed, the badge at the top goes back to **Синхронизирано** and waiting entries are sent, as after tapping
  Влез today. **No message** is shown.
- Only one Google window at a time: a Save or Влез tap while the window is open doesn't open a second one.

### Only for a set-up app

- Only with the real Google sheet: not in the demo (`?demo=1`), not before Google is configured, not before a sheet
  has been chosen, and not before you have signed in and allowed access once (the first sign-in stays on the
  **Влез и избери таблица** button).

### If it doesn't work

- If you close the window, or Google refuses, the app **doesn't try again by itself until you leave the app and
  come back**. Meanwhile it behaves as today: the **Влез** badge shows, Save opens the window, and entries saved
  without a sign-in wait on the phone.

### Offline

- No window while the phone is offline. The **first tap after the internet is back** renews, and that is still the
  one try for this return.

## Sheet

Nothing changes in the sheet.

## Offline and other phones

The waiting queue works as today; a renewal sends what's waiting, like tapping Влез. Each phone has its own
Google sign-in, so other phones are not affected.

## Texts (bg / en)

No new texts. Existing ones stay: **Влез** / *Sign in*, the cancelled and failed sign-in messages.

## Tests

In `tests/sign-in.spec.js`, with the phone's clock moved by `phone.laterBy`:

- After 55 minutes, returning to the app and tapping a keypad digit opens Google's window once, the digit is
  typed, and the badge shows Синхронизирано. A save right after needs no second window.
- After 30 minutes, the first tap opens no window.
- Closing the window: further taps open none and the Влез badge shows; after leaving and returning, the first tap
  opens it again.
- Offline at the first tap: no window; once back online, the next tap opens it.
- The demo never opens a window. A phone that has never signed in doesn't either.

## Out of scope

- Keeping the sign-in longer than Google's hour (needs a server or a different backend).
- Renewing in the background without a tap (browsers only allow Google's window after a tap).

## Changes

| File | Change |
|---|---|
| `app.js` | The first-tap check after opening or returning, with the 10-minute margin, one try per return, waiting for the internet. |
| `backend.js` | A way to ask Google for a new hour while the old one hasn't fully run out. |
| `README.md` | "Signing in again" in Good to know. |
| `ROADMAP.md` | The item, ticked and moved to Done when built. |
