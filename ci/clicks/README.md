# Clicking the app through

The default way to test a release (APP_RULES, "Testing by clicking through the app"). `run.sh` builds the app, starts it against a scratch database built from
the migrations, and follows whole processes in Chrome the way members would: one browser per member, taps only, each branch to its end.
Sign-in is answered by `gate.cjs`; everything else (data, permissions, functions) is real. Not covered: real phones, push, email.

- `flow-*.cjs`: one file per process. `kit.cjs`: browsers, checks, faults (no signal, save refused, answer lost, slow). `app.cjs`: what a member does, in taps.
- A new or changed process gets its paths here in the same release. Run that flow and the ones that depend on it; everything once a quarter.
- Check what was saved against what the people chose, and make their choices differ from what the app would suggest.
- `node ci/clicks/flow-x.cjs "words"` runs only the paths with those words, while the servers are up. Screenshots: `$CLICKS_DIR/shots`.
