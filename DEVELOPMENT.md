# Developing Blueprints

What Blueprints is: [README](README.md). How the code is written: [CONVENTIONS](CONVENTIONS.md).

## Commands

You need [Node](https://nodejs.org) 20 or newer. The site itself has no packages; `npm install` only adds Wrangler,
which puts it on Cloudflare.

```bash
npm run dev            # http://localhost:8790/#pass=sample  (built again on every reload)
npm run dev -- --full  # a whole term of scores        --many  eight classes instead of five
npm run build          # src/ -> dist/                 (this is what Cloudflare runs)
npm test               # the grade math, no browser needed
npm run test:browser   # the whole site in Chromium    (once: npm i --no-save playwright && npx playwright install chromium)
npm run lint           # report-only checks (Biome)
```

`npm run dev` answers in place of the API with the made-up classes in `test/sample.mjs`. If something already runs on
port 8787, like the real API with `wrangler dev`, the grades come from there.

## Where things live

| File | What it does |
| --- | --- |
| `src/index.html` | The page around it, and the few styles for the very first picture |
| `src/first.js` | Runs before anything else: takes the pass out of the address, asks for the grades, draws the folded sheet |
| `src/site.html` | The top bar and the empty places the rest is drawn into |
| `src/js/words.js` | The page in the language picked in Averages.io: `T('{0} of {1}', 3, 20)` for our words, `N(name)` for class and assignment names |
| `src/words/words.txt` | Every sentence, as `English\|es\|fr\|pt\|de\|zh`. The build stops when one is missing |
| `src/words/school.txt` | Common class and assignment names. Keep it the same as `i18n/school.txt` in averages.io |
| `src/js/grades.js` | The classes and all the math. Doesn't touch the page, so the tests can run it alone |
| `src/js/load.js` | Turns the API's answer into classes, and looks for new grades when you come back |
| `src/js/keep.js` | Saves what-ifs and plans in the browser |
| `src/js/plot.js` | The graph, drawn on a canvas |
| `src/js/site.js` | Everything around the graph: Reach a grade, the lists, plans, undo, keys |
| `src/js/fold.js` | The page folding up and opening |
| `src/js/picture.js`, `logo.js` | Save as picture, and the logo as lines |
| `src/js/start.js` | Addresses, the messages when something's wrong, and the start |
| `src/css/` | `base` the page, `site` the look, `small` narrower windows, `fold` the sheet |
| `src/og.png` | The picture a link to the site shows in a chat (1200 x 630). Its words are in `src/index.html` |
| `src/_headers` | Safety headers. The build adds the fingerprint of `first.js` |
| `scripts/build.mjs` | Puts `src/` together in `dist/`. The scripts become one file, in the order of its `SCRIPTS` list |

## How the grades get here

```mermaid
sequenceDiagram
  participant A as app.averages.io
  participant P as api.averages.io
  participant B as blueprints.averages.app
  A->>P: may I? (once, when the student presses Allow)
  A->>P: a pass, please
  P-->>A: pass (works once, for a minute)
  A->>B: opens /#pass=... (the part after # never reaches a server)
  B->>P: the pass
  P-->>B: a read-only key, and the grades
  Note over B: later, with the key: the grades again
```

The API's side, with every rule, is `src/blueprints.ts` in
[averages.api](https://github.com/averages-io/averages.api). An answer looks like `test/sample.mjs` makes it.

Opened without a pass or a key (from a bookmark), the site goes to `app.averages.io/auth/blueprints`, which comes
right back with a pass, or asks first. Someone who isn't signed in to Averages.io goes to `averages.io/blueprints`.
Only the app can tell, so it's decided there.

## The fold is in two repos

The app folds its page into a small packet and turns it over. This site's first picture is the same packet in the same
place, so the change of address can't be seen, and then it unfolds. Going back is the other way round.

These have to stay the same in `src/js/fold.js` here and `public/js/averages-blueprints.js` in averages.io:
`foldsFor`, `packetOf`, `turnOver` and the logo. `src/first.js` works out the same size again, because it runs before
`fold.js` has loaded.

## Bigger windows

Up to a laptop's size the page lays itself out as usual. Above that everything grows with the window, by `fitWindow` in
`site.js`: it sets `--z`, the page's `zoom`. So in the styles, `vw` and `vh` are divided by `var(--z)`, and in the
scripts a pointer's place comes from `spotOn`.

## Going live

It's a [Cloudflare Worker with static files](https://developers.cloudflare.com/workers/static-assets/) and no code of
its own. First time:

1. In Cloudflare: **Workers & Pages › Create › Import a repository**, and pick this one.
   Build command `npm run build`, deploy command `npx wrangler deploy`.
2. `wrangler.jsonc` names the address, `blueprints.averages.app`. Cloudflare makes the DNS record itself, as long as
   averages.app is on the same account.
3. If averages.app has a redirect rule to app.averages.io, make sure it's only for `averages.app` and `www`, not for
   `*.averages.app`.

After that every push to `main` goes live by itself.

Who can use it is up to the API's `blueprints` switch: off means only the Averages.io school, by its Schoology school
id. So the order the first time is: the API, then this site, then the app.

## Checking a change

- `npm test` and `npm run build` pass. GitHub runs both on every push.
- For anything you can see: `npm run test:browser`, and look at it at 390, 1366 and 1920 wide.
- For the fold: watch it at full speed. Stepping through it hides flashes.
