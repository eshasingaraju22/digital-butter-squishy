# destress! squish the butter

A soft digital butter squishy inspired by a yellow-and-pink mockup. Press and hold for a squish, drag to stretch, and let go to watch it spring back. Includes adjustable softness, optional squish sounds, a persistent squish counter, an opt-in leaderboard, touch controls, and keyboard support.

**[Play the butter squishy](https://eshasingaraju22.github.io/digital-butter-squishy/)**

## Play locally

Open `index.html` directly in a browser, or run:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. No packages or build tools are needed. The toy works offline; the shared leaderboard uses the configured Supabase project.

## GitHub Pages

The site publishes from the root of the `main` branch. Commit and push changes to update the live website; no build step is needed.

When updating a JavaScript or CSS file, also change that file’s `?v=` value in `index.html` (a short content hash or a new version number works). This makes browsers request the updated file instead of reusing a cached copy. Reload already-open tabs after the Pages deployment finishes.

To configure a fork, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/(root)**, and save.

[GitHub Pages publishing documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Controls

- **Mouse / touch:** press and hold to compress; drag to stretch; release to rebound.
- **Keyboard:** focus the butter and hold **Space** or **Enter**. Release to rebound.
- **Softness:** ranges from firm and quick to extra squishy and slow.
- **Sound:** optional, off by default, using the bundled `squishsoundeffect.mp3` from 5–6 seconds.
- **Reset:** resets the shape and counter. Softness is preserved.
- **Milestones:** a cute banner appears every 50 squishes. Squish 67 brings up a full-screen 67 for 2.5 seconds. Reset clears celebrations and lets you start again.

The private counter and softness are stored only in your browser. The toy works if browser storage is unavailable. It respects reduced-motion preferences and pauses animation when hidden.

## Opt-in leaderboard

Open **leaderboard**, choose a nickname, check the public-sharing consent box, and join. No visitor account is required. Anyone can view the top 20; members also see their own rank even outside the top 20. Only squishes made after joining contribute. Resetting the private counter does not reset leaderboard points. Leaving removes the public nickname and score; explicitly rejoining starts at zero.

The dialog is centered on desktop and becomes a bottom sheet on phones. It supports keyboard focus, Escape, screen-reader announcements, and touch-sized controls. The butter has no focus oval; keyboard focus subtly highlights the Space hint instead.

Membership belongs to the current browser. A random 256-bit token stays in local storage; only its hash is stored in the database. Clearing browser data loses the ability to manage that entry. Scores sync in batches, with unsent points kept locally if the connection fails. A failed opt-out pauses new scores and clearly offers a retry; it does not pretend the public entry was removed.

The free Supabase project is [digital-butter-squishy](https://supabase.com/dashboard/project/oqxewgbhvtuaqrsmhlio). `leaderboard-config.js` contains only its public publishable key, which is designed for browser use. Never replace it with a secret or service-role key. `supabase/leaderboard.sql` defines the table and the four limited RPCs. Direct table access is denied to browser clients, RLS is enabled, and only nickname, score, rank, and whether an entry is yours are returned. Nicknames are unique without regard to case. The server rejects malformed input and implausible score bursts; this casual browser toy is not a cheat-proof competition.

To set up a fork, create a Supabase project, run `supabase/leaderboard.sql` in its SQL Editor, and replace the URL and publishable key in `leaderboard-config.js`. No Supabase Auth configuration or client library is required. To remove an inappropriate entry, use the project's SQL Editor to set that row's `active` to `false`, `nickname` to `null`, and `score` to `0`. The hidden record retains only its token hash and timestamps.

Run `python3 tests/leaderboard-api.py` to verify the configured API. It creates temporary test entries and removes their public data afterward. Checks cover consent-independent viewing, private table access, nickname validation, score persistence, ownership, rate limits, opt-out, and rejoining.

## Visitor analytics

[Open the butter site’s GoatCounter dashboard](https://digital-butter-squishy.goatcounter.com/) and sign in with the existing GoatCounter account. This dashboard is private and separate from the portfolio site’s statistics.

GoatCounter records aggregate visits, referrers, and basic device and location statistics. It estimates unique visits within an eight-hour session, so the total is not an exact count of individual people. It does not use tracking cookies, and squish counts are not sent to GoatCounter. Analytics starts when the tracking script is deployed; past traffic cannot be recovered.

Localhost visits are ignored by GoatCounter by default. The butter still works when the analytics script is blocked or unavailable. See [GoatCounter’s instructions](https://www.goatcounter.com/help/skip-own) to exclude your own visits.

## How it works

`butter.js` paints an original butter texture, including the lettering, onto an offscreen canvas. A spring-based mesh deforms that texture as you interact. Highlights, edge shading, a changing shadow, and a local indentation give it depth. Everything runs in the browser using Canvas 2D.
