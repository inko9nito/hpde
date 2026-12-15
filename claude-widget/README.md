# HPDE Track Days — Claude iPhone widget (exploration)

A rebuild of the schedule widget (`scripts/hpde-widget.js`, Scriptable) as a
Claude app widget for the iPhone Home Screen and Lock Screen. It reads the
same feed, `https://myhpde.netlify.app/api/events.json`.

- On a track day: the next item on a board with a live countdown, then the
  rest of the day with run groups on track and in class.
- Other days: the next track day and days to go, then recent track days.

Published as a private Claude artifact (owner only). Not yet at parity with
the Scriptable widget: no session alerts (these widgets can't notify), and
the run-group filter is the `MY_GROUPS` constant in `widget.js` rather than a
widget parameter.

Source: `widget.js`, `widget.json`, `look.json`. Everything else in this
folder is written by the widget checker and is gitignored.
