# LifeSim: Choices

A 3D life simulator for teenagers. You plan each day, live it in small 3D scenes, and see how everyday choices shape five attributes: Physical, Appearance, Assets, Intelligence and EQ. Real teen risks (drinking, vaping, pills, drink spiking, drunk driving, sex and consent, sexting, scams) show up as event cards, and every consequence unlocks a short lesson in your journal.

## Play

```bash
npm install
npm run dev            # http://localhost:5173
npm run dev -- --host  # also prints a LAN URL to open on your phone (same Wi-Fi)
```

Controls work the same with a mouse or a finger:

- Tap an object or a person to open the radial menu. Tap the ground to walk.
- Drag to pan. Use a right-drag, a two-finger twist, or Q/E to rotate. Scroll or pinch to zoom.
- Space pauses. Keys 1, 2 and 3 set the speed. Double-click or double-tap re-centers the camera.

## How it works

- `src/sim/` holds the pure game rules. There is no Three.js in it, and it is unit-tested.
  - `actions.ts` lists what each object does (time, needs, attributes, money, impairment).
  - `life.ts` handles days, sleep, hangovers, aging, investments, salary, jobs and death.
  - `planner.ts` builds the morning plan cards and friend invitations.
  - `events/` has the event cards (`teen.ts`, `adult.ts`, `milestones.ts`) and the engine that picks and applies them.
  - `social.ts` covers chatting, flirting, invitations and the mentor's tips.
- `src/world/` holds the Three.js side: a procedural scene per location, avatars, an overhead camera, A* pathfinding, and the impairment post-processing shader.
- `src/ui/` contains the HTML overlays: HUD, radial menu, event cards, planner and screens.

## Languages

English, 繁體中文 and 简体中文. Pick a language on the title screen or from the 🌐 menu in game.

UI text is wrapped in `tr('English text', { params })`, and the English text is the key. Translations live in `src/i18n/locales/<locale>/{ui,content,events,lessons}.json`.

- `npm run i18n:extract` rebuilds `src/i18n/catalog.json` and reports which strings each locale is missing.
- `npm run i18n:check` does the same but fails if any string is untranslated.
- `npm run i18n:leftovers` lists English strings that aren't wrapped in `tr()` yet.

To add a language:
1. Add it to `LOCALES` in `src/i18n/index.ts`.
2. Create its four JSON files.
3. Run `npm run i18n:check`.

## Build and install as an app

```bash
npm test
npm run build   # static site in dist/, with a PWA manifest and service worker
```

It's live at https://andrewyao.app/life/. To publish a new version, run `scripts/deploy-web.sh`. It tests, builds and copies the game into `../andrewyao-app/public/life`. Then commit and push that repo, and its Cloudflare Worker deploys on push.

Installing it to a phone's home screen and playing offline needs HTTPS. Host `dist/` on any static host, such as GitHub Pages, Netlify or Vercel.
