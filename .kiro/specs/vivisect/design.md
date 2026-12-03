# Vivisect — Technical Design Specification

## Architecture
Vivisect stitches five distinct layers into a single cohesive Frankenstein system:
1. **`packages/probe`**: `AsyncLocalStorage` trace propagation + explicit `probe.checkpoint()` snapshot capture + ring buffer + WebSocket broadcaster (`ws://localhost:7777`).
2. **`examples/haunted-api`**: A realistic `CheckoutService -> InventoryService -> OrdersService` Node.js HTTP service with a reproducible TOCTOU race condition across an `await paymentGateway.authorize()` boundary and an automated `node:test` regression suite.
3. **`packages/mcp-server`**: A Model Context Protocol (MCP) server exposing `get_crash_autopsy` and `verify_exorcism` to Kiro IDE.
4. **`apps/web`**: React + Three.js (`@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`) 3D Cyber-Architecture studio with custom Fresnel/glow/fracture animations, a flying 3D Pumpkin (`Kiro-Lantern`) with a fuel trail, Side-by-Side Race View, Timeline Scrubber, and `Before vs After` test proof cards.

## State Machine
- `PREVIEW_HEALTHY`: Intact 3D architectural skyline ("Trailer Preview").
- `RUNNING`: Pumpkin launches along Bezier conduits with bright `Sage`/`Firecracker` fuel trail.
- `COLLISION_CRUMBLING`: Two colliding pulses arrive at `InventoryService`; `stock = -1` detected; tower segments fracture/tilt; fuel drains.
- `FUEL_DEPLETED`: Execution halts; overlay prompts user to trigger Kiro MCP patch & test verification.
- `EXORCISING`: Kiro MCP / `verify_exorcism` applies atomic reservation lock and runs `node --test`.
- `HEALED`: Regression test passes (`1 accepted, 1 rejected, stock: 0`); tower reconstructs; pumpkin refills trail, winks at camera, and settles into sleep animation.
