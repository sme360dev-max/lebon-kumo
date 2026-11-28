# QA

Screenshots and Lighthouse reports are kept out of the repository (`qa/` is ignored). This is the latest state.

## Gate

`npm run gate`: typecheck, lint, unit tests (Vitest), build, the full e2e suite (Playwright). Green at the last round.

## Lighthouse (live, le-bon-silk.vercel.app, round 13)

| Page | Mobile | Desktop | CLS (mobile) |
| --- | --- | --- | --- |
| /login | 92 | 100 | 0 |
| /book | 98 | 100 | 0.008 |
| /about | 92 | 100 | 0 |

Home is the heaviest page (the hero's liquid and cut-outs): about 64-80 mobile, 97-99 desktop, depending on the run.

## Checked by hand (round 13, live, 1440x900, 1366x768, 390x844)

- Login: the cover lift, a wrong password (shake, message, the seal stays generic), sign-in (seal morph and foil, then /passport), create account by click and by press-and-hold, an early release that springs back.
- Book: Table 1 / 4 / 8 and the 9th-guest switch; Function 24 (birthday, work do, submit); Catering pick-up vs delivery and submit.
- About: a full wheel scroll at 1440x900, 1366x768, 1280x720 and 390x844; nothing clipped, no sideways scroll.

## Tools

- `scripts/perf-audit.mjs <label> <url>` (env `ROUTES`, `FORMS`, `NO_TRACE=1`): Lighthouse.
- `scripts/seal-sheet.mjs`: renders ten names' seals to `qa/r13/seal-sheet.png` for a visual check.
