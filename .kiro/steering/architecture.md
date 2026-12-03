# Vivisect Architecture Steering Rules

1. **Truthful Replay, Not Voodoo:** Never claim `AsyncLocalStorage` captures arbitrary local variables. Propagate `{ traceId, reqLabel }` via `AsyncLocalStorage` and capture deterministic state snapshots with explicit `probe.checkpoint(service, stage, snapshot, status)` calls.
2. **Evidence vs. Inference:** The UI and Autopsy Dossier must always keep **Observed Evidence** (recorded trace facts) separate from **Probable Cause** (diagnostic inference).
3. **Test-Verified Healing Only:** Never transition `InventoryService` to `HEALED` solely on a file edit. Require a real execution of the concurrency regression test (`1 accepted, 1 rejected, stock = 0, testPassed = true`).
4. **Dual Mode Parity:** Every scene state must work identically from both live WebSocket events (`LIVE`) and the exported `recorded-case.json` bundle (`RECORDED / REPLAY`).
