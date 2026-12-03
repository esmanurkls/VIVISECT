# Vivisect — Implementation Tasks

- [x] 1. Initialize monorepo workspace and `.kiro/` specs, steering rules, hooks, and MCP config
- [x] 2. Implement `packages/probe` deterministic checkpoint recorder, ring buffer, and WebSocket server
- [x] 3. Implement `examples/haunted-api` (`CheckoutService`, `InventoryService`, `OrdersService`) and concurrency regression test proving `stock = -1` failure before fix and `stock = 0` pass after fix
- [x] 4. Generate authentic `recorded-case.json` bundle from real `haunted-api` failing and passing test runs
- [x] 5. Implement `packages/mcp-server` (`get_crash_autopsy`, `verify_exorcism`) for Kiro IDE
- [x] 6. Build `apps/web` dark cockpit UI (`Tap Shoe`, `Sage`, `Firecracker`, `Pureed Pumpkin`, `Not Beast` display style)
- [x] 7. Build 3D R3F scene: reflective floor, architectural service towers, crumbling segments, shockwave, 3D Pumpkin (`Kiro-Lantern`), volumetric fuel trail, wink & sleep animations
- [x] 8. Wire Timeline Scrubber, Side-by-Side Race Collision, `Before vs After` test proof, Reduced Motion, and `LIVE / RECORDED / REPLAY` mode switching
