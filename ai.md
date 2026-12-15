# ai.md — Vault Rush

> Handoff note for AI agents. Read this first, then [CLAUDE.md](CLAUDE.md) (authoritative project log — AGENTS.md mirrors it), [idea.md](idea.md) (the original brief) and [README.md](README.md) (player-facing). Owner: **Avijit Bose** (`Avijit0104`). See also `../ai.md` and `C:\claude_work\SKILLS-AND-RULES.md`.

## What this is

**Vault Rush**: a mobile-first **multiplayer heist strategy game** for 4–6 players. Each round players tap money boxes (claim), rival pods (raid) or their vault (secure) within a 15/20/30 s timer; all actions resolve **simultaneously**. Bots fill seats so there are always ≥4 players. The arena itself is the interface — not a text quiz.

- **Live:** https://vault-rush.avibose000.workers.dev (Cloudflare Workers)
- **Backup:** https://vault-rush-njwu.onrender.com (Render free)
- **GitHub:** `Avijit0104/vault-rush`

## Status

Finished and playable. Performance was heavily tuned after real multiplayer sessions lagged (see below). Listed on the Friend's Night hub.

## Owner's hard rules (important)

- **Every screen must show "Made by Avijit Bose"** — fixed `<footer class="credit">` in `public/index.html`. Never remove it.
- **Everything free** — hosting, fonts, sounds. Art is hand-made SVG (`js/art.js`); all audio is synthesized (`js/audio.js`). No asset licences.
- **Never `git push` or create GitHub repos from this PC.** The owner pushes from another PC/account. Keep the repo deploy-ready. *(He has sometimes said "git push origin main" explicitly — do it only when he says so in this session.)*
- **Owner's layout brief:** portrait arena, players down the LEFT and RIGHT edges, boxes stacked down the MIDDLE, each player with a crate on the outer edge. **No card-style player tiles.** Keep this unless he changes it.

## Stack & run

Node.js + `ws`, no build step. UMD `shared/` modules run in BOTH the server (`require`) and the browser (`<script>`). Server-authoritative; solo mode runs the same `GameRoom` in the browser.

```bash
npm install && npm start      # Express static + ws at /ws
npm test                      # engine + end-to-end-over-WebSockets
npx wrangler@4 dev            # Cloudflare version
```

## Architecture

- `public/` — static client: `index.html` (screens + credit footer + splash), `css/style.css` (neon heist theme, side-seats + centre runway), `js/audio.js` (settings + SFX + procedural music), `js/art.js` (SVG characters/crates/coins), `js/wsio.js` + `js/net.js` (tiny Socket.IO stand-in over plain WS; Online + Local conns), `js/anim.js` (FX), `js/app.js` (screens, input, tutorial, resolution animation).
- `shared/` (UMD, server+browser): `config.js` (**all** balance numbers), `engine.js` (pure rules: boxes, events, `resolveRound`, ranking, awards, bot AI), `room.js` (state machine LOBBY→INTRO→ACTION→RESOLVING→…→GAMEOVER).
- `server/hub.js` — online rooms, shared by both servers (no network code). `server/server.js` — Node (Express + `ws`, `/healthz`, `/stats`).
- `worker.mjs` + `wrangler.jsonc` + `public/_headers` — Cloudflare version: Durable Object `Game` (named `vault-rush`) runs `server/hub.js` in memory. **Rooms are NOT persisted** here (live timers) — a deploy/restart ends running games, as on Render.

## Key rule decisions (see CLAUDE.md for the full list)

Pre-round snapshot for all amounts; multiple raiders share one loot; vault fee 5% on secure; bounty (richest loses 100% when raided); random events from round 3; endgame multipliers (HEAT/DANGER/FINAL HEIST) with secure disabled in the final; LOCK IN jumps the timer to 3 s; spectators join mid-game and get a seat on Play Again; awards at game end. Looting takes **95%** of the target's unsecured money (owner's change). Max **2 lives** each (reduced from 4).

## Performance (the big theme of this project)

Multiplayer sessions lagged/froze and showed "reconnecting" on real phones. Fixes made: a lighter per-tick `state` event, lightweight rendering, connection timeouts, reduced/trimmed animations (they were pressuring the server), smarter but cheaper bot AI, and — on Cloudflare only — `idleCloseMs: 15 min` so lobby/gameover rooms with no activity close (to stay inside the ~13,000 GB-s/day object budget shared across all the owner's games). Node keeps no idle close. Some lag on a friend's older phone remained and is partly device-bound.

## Gotchas

- Don't push `node_modules`.
- Bots were often idle and didn't secure — the owner asked for stronger/smarter bots; the EV model was tuned (sim ~67% claim / 21% raid / 12% secure). Keep bots active.
- Keep animations light — they directly affected server/phone load here.

## Sensible next steps

Continue watching real-phone performance; keep the arena layout and credit footer; keep Node and Cloudflare in sync. Don't push unless the owner says to in-session.

- **Friend's Night hub hooks (2026-12-12):** `/live` returns `{"rooms":n,"players":m}` (people connected; bots excluded) with `Access-Control-Allow-Origin: *`, cached 15 s per Worker instance; the hub shows "🔥 N people playing now". On load the client reads `#name=…` (set by the hub, never sent to a server) into its saved-name key, then removes it from the address bar. Keep both in Node and Cloudflare entry points.
- **Open rooms / "Let anyone join" (2026-12-15):** in the lobby the host gets a switch `🌍 Let anyone join` (off by default; others see a `🌍 Open to anyone` badge); it sends `setOpen bool` (host only, `GameRoom.open`, in the state as `open`). `/live` also returns `open: [{room, host, players, max}]` (flag on, still LOBBY, humans < 6, someone connected; newest 8) so the hub can list the room and open `?room=CODE`. Shared hub code, so Node and Cloudflare both have it.
