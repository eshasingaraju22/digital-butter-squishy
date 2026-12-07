# destress! squish the butter

A soft digital butter squishy inspired by a yellow-and-pink mockup. Press and hold for a squish, drag to stretch, and let go to watch it spring back. Includes adjustable softness, optional synthesized squish sounds, a persistent squish counter, touch controls, and keyboard support.

**[Play the butter squishy](https://eshasingaraju22.github.io/digital-butter-squishy/)**

## Play locally

Open `index.html` directly in a browser, or run:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000. No packages, build tools, external images, or API keys are needed.

## GitHub Pages

The site publishes from the root of the `main` branch. Commit and push changes to update the live website; no build step is needed.

When updating `butter.js` or `styles.css`, also change that file’s `?v=` value in `index.html` (a short content hash or a new version number works). This makes browsers request the updated file instead of reusing a cached copy. Reload already-open tabs after the Pages deployment finishes.

To configure a fork, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/(root)**, and save.

[GitHub Pages publishing documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Controls

- **Mouse / touch:** press and hold to compress; drag to stretch; release to rebound.
- **Keyboard:** focus the butter and hold **Space** or **Enter**. Release to rebound.
- **Softness:** ranges from firm and quick to extra squishy and slow.
- **Sound:** optional, off by default, using the bundled `squishsoundeffect.mp3` from 5–6 seconds.
- **Reset:** resets the shape and counter. Softness is preserved.
- **Milestones:** a cute banner appears every 50 squishes. Squish 67 brings up a full-screen 67 for 2.5 seconds. Reset clears celebrations and lets you start again.

The counter and softness are stored only in your browser. The toy works if browser storage is unavailable. It respects reduced-motion preferences and pauses animation when hidden.

## Visitor analytics

[Open the butter site’s GoatCounter dashboard](https://digital-butter-squishy.goatcounter.com/) and sign in with the existing GoatCounter account. This dashboard is private and separate from the portfolio site’s statistics.

GoatCounter records aggregate visits, referrers, and basic device and location statistics. It estimates unique visits within an eight-hour session, so the total is not an exact count of individual people. It does not use tracking cookies, and squish counts are not sent to GoatCounter. Analytics starts when the tracking script is deployed; past traffic cannot be recovered.

Localhost visits are ignored by GoatCounter by default. The butter still works when the analytics script is blocked or unavailable. See [GoatCounter’s instructions](https://www.goatcounter.com/help/skip-own) to exclude your own visits.

## How it works

`butter.js` paints an original butter texture, including the lettering, onto an offscreen canvas. A spring-based mesh deforms that texture as you interact. Highlights, edge shading, a changing shadow, and a local indentation give it depth. Everything runs in the browser using Canvas 2D.
