import { readFileSync, writeFileSync } from 'node:fs';
import { INVENTORY_FILE_PATH } from './runner.js';

const UNGUARDED_BLOCK = `  // VIVISECT_PATCH_START
  async reserve(sku, orderId) {
    const stock = await this.store.getStock(sku);
    this.probe.checkpoint(
      'InventoryService',
      'readStock',
      { orderId, sku, stock, line: 12 },
      stock > 0 ? 'warning' : 'ok',
      { file: 'examples/haunted-api/src/InventoryService.js', line: 12 }
    );

    if (stock < 1) {
      this.probe.checkpoint(
        'InventoryService',
        'rejected',
        { orderId, sku, stock, reason: 'OUT_OF_STOCK', line: 21 },
        'ok',
        { file: 'examples/haunted-api/src/InventoryService.js', line: 21 }
      );
      return { accepted: false, reason: 'OUT_OF_STOCK', stock };
    }

    // Yields event loop while a concurrent order can also read stock = 1
    this.probe.checkpoint(
      'InventoryService',
      'awaitPayment',
      { orderId, sku, stock, line: 31 },
      'warning',
      { file: 'examples/haunted-api/src/InventoryService.js', line: 31 }
    );
    await this.paymentGateway.authorize(orderId);

    const nextStock = await this.store.decrementStock(sku);
    const isNegative = nextStock < 0;

    this.probe.checkpoint(
      'InventoryService',
      'writeStock',
      { orderId, sku, readStock: stock, afterStock: nextStock, line: 41 },
      isNegative ? 'error' : 'ok',
      { file: 'examples/haunted-api/src/InventoryService.js', line: 41 }
    );

    return { accepted: true, stock: nextStock };
  }
  // VIVISECT_PATCH_END`;

const ATOMIC_BLOCK = `  // VIVISECT_PATCH_START
  async reserve(sku, orderId) {
    return this.store.withSkuLock(sku, async () => {
      this.probe.checkpoint(
        'InventoryService',
        'acquireLock',
        { orderId, sku, lock: 'ACQUIRED', line: 11 },
        'healed',
        { file: 'examples/haunted-api/src/InventoryService.js', line: 11 }
      );

      const stock = await this.store.getStock(sku);
      this.probe.checkpoint(
        'InventoryService',
        'readStock',
        { orderId, sku, stock, line: 20 },
        'ok',
        { file: 'examples/haunted-api/src/InventoryService.js', line: 20 }
      );

      if (stock < 1) {
        this.probe.checkpoint(
          'InventoryService',
          'rejected',
          { orderId, sku, stock, reason: 'OUT_OF_STOCK', line: 29 },
          'healed',
          { file: 'examples/haunted-api/src/InventoryService.js', line: 29 }
        );
        return { accepted: false, reason: 'OUT_OF_STOCK', stock };
      }

      this.probe.checkpoint(
        'InventoryService',
        'awaitPayment',
        { orderId, sku, stock, line: 39 },
        'ok',
        { file: 'examples/haunted-api/src/InventoryService.js', line: 39 }
      );
      await this.paymentGateway.authorize(orderId);

      const nextStock = await this.store.decrementStock(sku);

      this.probe.checkpoint(
        'InventoryService',
        'writeStock',
        { orderId, sku, readStock: stock, afterStock: nextStock, line: 49 },
        'healed',
        { file: 'examples/haunted-api/src/InventoryService.js', line: 49 }
      );

      return { accepted: true, stock: nextStock };
    });
  }
  // VIVISECT_PATCH_END`;

function replacePatchedRegion(replacement) {
  const raw = readFileSync(INVENTORY_FILE_PATH, 'utf8');
  const start = raw.indexOf('  // VIVISECT_PATCH_START');
  const endMarker = '  // VIVISECT_PATCH_END';
  const end = raw.indexOf(endMarker);
  if (start === -1 || end === -1) {
    throw new Error('Could not locate VIVISECT_PATCH markers in InventoryService.js');
  }
  const updated = raw.slice(0, start) + replacement + raw.slice(end + endMarker.length);
  writeFileSync(INVENTORY_FILE_PATH, updated, 'utf8');
  return updated;
}

export function applyAtomicLockPatch() {
  replacePatchedRegion(ATOMIC_BLOCK);
  return { patched: true };
}

export function restoreUnguardedRace() {
  replacePatchedRegion(UNGUARDED_BLOCK);
  return { patched: false };
}

export function isInventoryPatched() {
  const raw = readFileSync(INVENTORY_FILE_PATH, 'utf8');
  return raw.includes('withSkuLock(');
}
