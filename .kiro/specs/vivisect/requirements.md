# Vivisect — Requirements Specification (Kiroween 2026)

## Overview
Vivisect is a live 3D spatial runtime autopsy and deterministic checkpoint-replay debugger for Node.js/TypeScript applications, paired with a Kiro MCP server for test-verified automated bug remediation ("Exorcism").

## Functional Requirements

### Requirement 1: Deterministic Concurrency Failure Detection
- **When** two concurrent checkout requests (`req_A` and `req_B`) target the final unit of stock (`stock = 1`), **the system shall** trace both requests across `CheckoutService -> InventoryService -> OrdersService` using explicit `probe.checkpoint()` instrumentation.
- **When** both requests read `stock = 1` across an asynchronous `await` boundary and write decremented stock, **the system shall** detect the first divergence at `InventoryService` (`stock: -1`) and fail the regression test (`acceptedCount === 1 && finalStock >= 0`).

### Requirement 2: Explicit Checkpoint Replay ("Time-Travel") & Root Cause Separation
- **While** inspecting a captured or live incident, **the system shall** record ordered execution frames (`tMs`, `reqLabel`, `service`, `stage`, `snapshot`) in a deterministic ring buffer.
- **When** the user scrubs the timeline slider, **the system shall** synchronize the 3D city state, pumpkin position, fuel trail level, side-by-side race collision lanes, and variable snapshots to the exact millisecond.
- **The inspector shall** visually separate **Observed Evidence** (recorded trace facts) from **Probable Cause** (inferred TOCTOU async race diagnosis).

### Requirement 3: 3D Bioluminescent City, Pumpkin Runner & Fuel-Depletion Loop
- **Before execution starts**, **the system shall** render an intact, illuminated 3D architectural city preview of the target services.
- **While requests execute**, a 3D Jack-o'-Lantern runner (`Kiro-Lantern`) with a volumetric light-ribbon fuel trail **shall** traverse the conduits between towers.
- **When** a fatal divergence (`stock: -1`) occurs, **the system shall** visually fracture/crumble `InventoryService`, drain the pumpkin's fuel trail to zero, and surface a `"Fuel Depleted — Generate Patch"` prompt.
- **When** the regression test passes after remediation, **the system shall** reconstruct the fractured tower, restore the fuel trail, and animate the pumpkin winking toward the camera before entering sleep mode.

### Requirement 4: Test-Verified Healing via Kiro MCP & Dual Mode Support
- **The MCP server (`vivisect-mcp`) shall** expose `get_crash_autopsy` and `verify_exorcism` tools.
- **The 3D tower shall** only transition to the `HEALED` state after the regression test actually executes and passes (`1 accepted, 1 rejected, stock: 0`).
- **The web UI shall** support both `RECORDED / REPLAY` mode (1-click `Start Investigation` with zero backend setup) and `LIVE` mode (WebSocket connection to `examples/haunted-api`).
