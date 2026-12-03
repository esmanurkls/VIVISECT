# VIVISECT — Live 3D Runtime Autopsy & Time-Travel Debugger

> **Two orders. One item. Both succeeded.**
> Built for **Kiroween 2026 (Category: Frankenstein)** — stitching together a Node.js runtime execution probe, deterministic checkpoint replay, a Three.js bioluminescent 3D city with a fuel-trailed cyber-pumpkin (`Kiro-Lantern`), and a Kiro MCP server for test-verified automated remediation.

---

## Why Vivisect?

Static code graphs look at dead repositories. **Vivisect** dissects a **living** system:

1. **Preview Healthy City (Trailer Horizon):** Intact reflective 3D service towers (`CheckoutService`, `InventoryService`, `OrdersService`) before execution.
2. **Pumpkin Runner & Fuel Trail:** Launching requests sends `Kiro-Lantern` flying along the 3D service conduits with a blazing volumetric light-ribbon fuel trail.
3. **Collision & Crumble (`stock: -1`):** Two concurrent orders (`req_A` and `req_B`) read `stock = 1` across an unguarded `await` boundary. `InventoryService` fractures and crumbles in 3D while the pumpkin's fuel trail drains to `0%`, surfacing **`Fuel Depleted — Generate Patch`**.
4. **First Divergence & Side-by-Side Race Replay:** Scrub the timeline to the exact collision millisecond, inspect **Observed Evidence** separately from **Probable Cause**, and compare `req_A` vs `req_B` side-by-side.
5. **Test-Verified Exorcism via Kiro MCP:** `vivisect-mcp` exposes `get_crash_autopsy` and `verify_exorcism` to Kiro IDE. Only after the real `node --test` regression suite **passes** (`1 accepted, 1 rejected, stock: 0`) does the fractured tower reconstruct, `Kiro-Lantern` refills its trail, **winks at the camera**, and drifts to sleep.

---

## How Kiro Was Used

- **Specs (`.kiro/specs/vivisect/`):** EARS requirements (`requirements.md`), system state machine (`design.md`), and task breakdown (`tasks.md`).
- **Steering (`.kiro/steering/`):**
  - `architecture.md`: Deterministic `probe.checkpoint()` replay and evidence-vs-inference separation.
  - `threejs-visuals.md`: Strict Pantone 4-color system (`Tap Shoe`, `Sage`, `Firecracker`, `Pureed Pumpkin`), `VIVISECT` wordmark-as-logo, and accessibility (`Reduced Motion` + Legend).
  - `mcp-contract.md`: MCP tool schemas.
- **Hooks (`.kiro/hooks/verify-regression-on-save.json`):** Automatically triggers regression verification whenever `InventoryService.js` or `CheckoutService.js` is modified.
- **MCP Server (`.kiro/settings/mcp.json` -> `packages/mcp-server`):** Connects Kiro IDE directly to `get_crash_autopsy` and `verify_exorcism`.

---

## Quick Start

### 1. Instant Browser Experience (`RECORDED` / `REPLAY` Mode)
```bash
npm install
npm run dev:web
```
Open `http://localhost:5173` and click **Start Investigation** to replay the genuine captured trace from `examples/haunted-api`.

### 2. Full Live Runtime + Kiro MCP Mode (`LIVE` Mode)
Terminal 1 — Start the haunted service + WebSocket probe (`http://localhost:7778`):
```bash
npm run dev:api
```
Terminal 2 — Start the 3D Vivisect Studio:
```bash
npm run dev:web
```
Run the regression test directly anytime:
```bash
npm run test:race
```
*(Before patching, `test:race` fails with `acceptedCount=2, finalStock=-1`. After exorcism with `withSkuLock`, `test:race` passes with `acceptedCount=1, rejectedCount=1, finalStock=0`.)*

---

## License
MIT — see [LICENSE](./LICENSE).

## Code Lab (any code, any repo)

Open the app → landing page → **Pick a specimen**:

| Input | What happens |
| --- | --- |
| Sample specimens | 4 buggy programs (race condition, infinite loop, null crash, stack overflow) with a one-click fix that re-runs and heals the city |
| Your own code | JS/TS is instrumented and **really executed** in a Web Worker sandbox (loop watchdog, uncaught errors, failed `console.assert`, promises that never settle). Every named function is a building |
| GitHub repo | Public repo via GitHub API → up to 150 JS/TS files → static autopsy, every file is a building, folders are districts |
| ZIP upload | Same static autopsy, entirely in the browser |

Click a collapsed / amber building for **what happened · why · fix · line**, or copy a ready-made fix prompt for Kiro.
Themes, building styles, sound and the spider cursor are in the ⚙ menu. Optional art can be dropped into `apps/web/public/assets/` (`hero-pumpkin.png`, `step-feed.png`, `step-city.png`, `step-autopsy.png`); the page falls back to built-in icons when a file is missing.
