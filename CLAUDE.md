# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
yarn dev        # Start dev server on port 3000
yarn build      # Clean dist/, type-check, then Vite build
yarn preview    # Preview the production build
```

No test runner is configured. Ship quality is validated manually — see `docs/VALIDATION.md`.

## Architecture

This is a **Sunflower Land mini-game template**: a browser game built with React 19 + Phaser 3, bundled via Vite, written in TypeScript.

### Layer separation

| Concern | Where it lives |
|---------|---------------|
| Game canvas / simulation | `src/game/` — Phaser scenes & containers |
| HUD, modals, win/lose screens | `src/components/` — React only |
| Shared state (React ↔ Phaser) | `src/lib/gameStore.ts` — single Nanostores atom `$gameState` |
| API stubs / player profile | `src/lib/api.ts` |
| Portal / Minigames economy API | `src/lib/portal/` |
| Audio | `src/lib/audio.ts` + `src/config/audio.config.ts` (Howler) |
| UI primitives | `src/components/ui/` — Panel, Button, Label, Input, Icon |
| Popups (modal system) | `src/lib/popups.ts`, `src/lib/popupSingleton.ts`, `src/components/popups/` |
| Static asset config | `src/config/icons.config.ts`, `resources.config.ts`, `audio.config.ts` |
| Example mini-games | `src/examples/` — chickenRescue (default), boring, tileJump, goldenCrops, hideAndSeek, plazaParty, ui-resources |

### State sharing

- **React** reads store with `useStore($gameState)` from `@nanostores/react`.
- **Phaser scenes** call `$gameState.subscribe(handler)` and unsubscribe on `shutdown`.
- Never use ad-hoc `useState` for data that Phaser also needs — put it in `$gameState`.

### Popup system

- **One popup at a time** enforced by `PopupProvider` (mounted in `src/main.tsx`).
- Add a new popup: register its `PopupId` in `src/lib/popups.ts`, map it in `src/components/popups/popupRegistry.tsx`, then create the component under `src/components/popups/`.
- Open from anywhere: `popupSingleton.open("welcome")` / `popupSingleton.close()`.

### Portal / Minigames economy API

The game loads inside a Sunflower Land iframe. The parent injects a JWT via `?jwt=…`. All economy calls go to `https://economies-api.sunflower-land.com`:

- `GET /data?type=session` — load rules + player state on boot.
- `POST /action` with `{ type: "minigame.action", action: "<id>" }` — run a named economy rule.
- `POST /action` with `{ type: "generator.collected", itemId: "<jobId>" }` — harvest a timed job.
- `POST /action` with `{ type: "minigame.action", action: "score.submitted", score: N }` — persist highscore (reserved id, not defined in editor).

Portal helpers live in `src/lib/portal/` (`getPlayerEconomySession`, `postPlayerEconomyAction`, `getMinigamesApiUrl`, `getJwt`, etc.).

### Asset imports

Pixel art assets (icons, resources, SFX) come from a **sibling `images` repo** checked out next to this folder. Vite maps `@sl-assets` → `../images/assets`. Never commit private art packs; reference them through `src/config/*.config.ts`.

### Active game

The current game is `TileJump` (`src/examples/tileJump/`). `App.tsx` imports and mounts whatever example is active — check that file to see which `*App` is currently wired up.

## Key constraints

- **New UI control** → add a small primitive to `src/components/ui/` matching the pixel-panel style; don't inline one-off styles.
- **New Phaser game object** → create a class/container in `src/game/` or the example's `world/containers/`; keep scenes thin (orchestration + store subscriptions only).
- **Balance numbers, win/lose rules, copy** → keep `docs/GAME_SPEC.md` updated as the single source of truth before editing code.
- **Environment config** → `.env` / `.env.sample` for public endpoints; copy `.env.sample` → `.env` for local overrides.

## Related docs

`docs/ARCHITECTURE.md` — folder layout and component split rules  
`docs/TECHNICAL.md` — React ↔ Phaser wiring, store, popups, audio  
`docs/API.md` — full Minigames economy API builder guide  
`docs/GAME_SPEC.md` — active game rules, resources, win/lose conditions  
`docs/VALIDATION.md` — manual pre-ship checklist  
