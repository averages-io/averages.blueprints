# Security

**Found a problem?** Please email [help@averages.io](mailto:help@averages.io) instead of opening a public issue. Say what
you did and what happened. You'll get an answer, and credit if you want it.

Please test only with your own account, and don't try to reach anyone else's grades.

## How your grades are protected

- **The student says yes first.** Nothing is handed over before Allow, and Settings › Connected apps in Averages.io turns
  it off again.
- **A pass that works once.** Averages.io gives this site a pass that's good for one use, within a minute. It's after the
  `#` of the address, which browsers don't send to servers, and it's removed from the address right away.
- **A key that can only read grades.** The pass is traded for a key that works for at most 8 hours and only for this
  site's address. It's kept for that tab only. It stops when the student turns Blueprints off, signs out, or signs out
  everywhere. It can't read messages or files, turn in work or change anything.
- **The Schoology sign-in is never readable here.** It's encrypted inside the key, and only the API can open it.
- **Nothing else can run on the page.** The safety headers (`src/_headers`) allow only this site's own scripts, let it
  talk to `api.averages.io` and nowhere else, and stop other sites from putting it in a frame.
- **No cookies, no trackers, no other company's code.**

What-ifs and plans are in the browser's own storage. Anyone who can use the same browser profile could see them, like
anything else a browser remembers.

## Never in this repo

Keys, tokens, real grades or real names. This site needs no secrets at all: if something asks you to add one, it belongs
in the API, as a Cloudflare secret.
