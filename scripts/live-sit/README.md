# Live SIT checks

Runs repeated shopper, brand, admin and guest flows on the real SIT site
(weaz.me) and writes pass or fail for each checklist line. It opens real pages
in Chrome and reads the real API. The other browser tests in this repository
use made-up data; this one does not.

## Use it

Run these in the project folder, on your own computer. Chrome or Edge is enough.

```
node scripts/live-sit/run.mjs --role=guest       # no sign-in needed
node scripts/live-sit/run.mjs signin shopper     # once per role, by hand
node scripts/live-sit/run.mjs signin brand
node scripts/live-sit/run.mjs signin admin
node scripts/live-sit/run.mjs                    # every read-only flow
```

Results are in `.tmp/live-sit/results/latest.md`, with the full detail in the
`.json` file beside it. Each result names the web build that was live. If a
deploy lands during a run the report says so, and the run should be repeated.

Other options: `--line=PRIV-04`, `--flow=guest-layout`, `--show` to watch,
`list` to see every flow, `signout brand` to forget a sign-in.

## Replay a bug

Every bug a live demo finds gets a replay named after it in `flows/replays.mjs`.
It goes back to the place where the bug showed and says whether it is still
there. Run it once the fix is live:

```
node scripts/live-sit/run.mjs --line=D2-01       # one bug
node scripts/live-sit/run.mjs --bugs             # all of them
```

### By itself, when a new build is live

```
node scripts/live-sit/run.mjs --flow=new-build
```

This reads which web build is live. If that build was already replayed it stops
at once. If not, it replays up to fourteen bugs, those still open first, and leaves
the rest for the next call. Put it in anything that calls it again and again.
Each line of its output names the bug, the checklist line and what changed:
`FIXED`, `GONE`, `STILL THERE`, `CAME BACK` or `NOT JUDGED`. The full list is in
`.tmp/live-sit/results/bugs.md`.

In a separate worktree with no branch and no local change, it first moves to the
latest SIT, so a replay that was merged with its fix is there in time.

To use a demo window that is already open and signed in, start that window with
a local debugging port and name the port, for example `ARU_LIVE_CDP_ADMIN=47313`.
The runner opens its own page there and closes only that page.

## Cases the live data does not have

Some flows in `flows/gaps.mjs` and `flows/demos.mjs` need a case that no SIT record has, such as an
order that is two days late or a payout account that is ready. They open the real page and give it a pretend
answer, or a pretend saved entry, inside the browser. Nothing of it is sent to
SIT, and saved entries are taken out again. Such a pass proves the live page,
not the live record, and the flow's title says so.

## Test records

`--writes` also makes a private draft product, design and collection, edits,
archives and restores them, and removes them again. It only works on a brand
you have named:

```
node scripts/live-sit/run.mjs allow-brand <username>
node scripts/live-sit/run.mjs --writes
```

## What a result means

| Result | Meaning |
| --- | --- |
| PASS | The script saw everything that line asks for on the web. |
| PASS (part) | It proved its share. A person still has to do the rest. |
| FAIL | At least one check failed. The report says which. |
| BLOCKED | It could not judge, for example because no such order exists or a sign-in ended. |

## Rules in the code

- Only `weaz.me` and `api.weaz.me` are reached. Other hosts may supply pictures
  and fonts, nothing else (`guard.mjs`).
- Payment, payout, refund, order status, dispute, role, settings, sign-in and
  admin writes are refused in every mode.
- A write needs a one-time permit for one exact address, and only for a record
  the runner made itself (`ledger.mjs`).
- A write with no clear answer is never sent again. The record is read, and the
  outcome is taken from that.
- Background writes that a page makes by itself, such as view counts and read
  receipts, are answered locally.
- The site renews its session on every page load, and SIT allows ten renewals a
  minute for one network address. The runner renews once per role and shares the
  answer between its pages, so it does not use up what other windows need. Runners
  on one computer count their renewals together and stop at five a minute.
- Only one replay per role runs at a time on one computer. A second one says so and
  stops. A turn left behind by a run that was stopped is taken over.
- Pages open at least one second apart. `ARU_LIVE_GAP=12` makes that twelve
  seconds, for when other windows on the same network use SIT too.
- Sign-ins stay in `.tmp/live-sit/profiles`, which Git ignores. Passwords are
  typed by a person into the site and are never read. Results hold no email,
  phone number, token or full id.
- Live runs refuse to start on a build server.

## Add a flow

Add an entry to a file in `flows/`: an id, a role, the checklist lines it
covers (`full` or `part`) and a `run` function that calls `ctx.check`. Then add
the healthy answer and one fault to `tests/stand-in.mjs`.

```
node --test "scripts/live-sit/tests/*.test.mjs"
```
