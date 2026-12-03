import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InventoryStore, PaymentGateway } from './store.js';
import { OrdersService } from './OrdersService.js';
import { CheckoutService } from './CheckoutService.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const INVENTORY_FILE_PATH = resolve(__dirname, 'InventoryService.js');

export function readInventorySourceExcerpt() {
  const raw = readFileSync(INVENTORY_FILE_PATH, 'utf8');
  const lines = raw.split(/\r?\n/);
  const startIdx = Math.max(0, lines.findIndex((l) => l.includes('VIVISECT_PATCH_START')));
  const endIdx = lines.findIndex((l) => l.includes('VIVISECT_PATCH_END'));
  const sliceEnd = endIdx > startIdx ? endIdx + 1 : Math.min(lines.length, startIdx + 45);
  const excerptLines = lines.slice(startIdx, sliceEnd).map((text, idx) => ({
    line: startIdx + idx + 1,
    text
  }));
  return {
    file: 'examples/haunted-api/src/InventoryService.js',
    isPatched: raw.includes('withSkuLock('),
    lines: excerptLines
  };
}

export async function runConcurrentCheckoutScenario(probe, { runType } = {}) {
  // Bust ESM cache via query param so live edits to InventoryService.js take effect immediately
  const { InventoryService } = await import(`./InventoryService.js?t=${Date.now()}`);

  const sku = 'KIRO-LANTERN-01';
  const store = new InventoryStore({ [sku]: 1 });
  const paymentGateway = new PaymentGateway();
  const inventoryService = new InventoryService({ store, paymentGateway, probe });
  const ordersService = new OrdersService({ probe });
  const checkoutService = new CheckoutService({ inventoryService, ordersService, probe });

  const excerpt = readInventorySourceExcerpt();
  const inferredType = runType ?? (excerpt.isPatched ? 'after' : 'before');

  probe.startRun({
    scenario: 'Checkout -> Inventory -> Orders (Last-Item Race)',
    runType: inferredType
  });

  const tStart = performance.now();

  // Trigger two concurrent orders separated by 2ms against final stock = 1
  const pA = checkoutService.placeOrder({
    orderId: 'ord_A101',
    reqLabel: 'req_A',
    sku
  });

  const pB = new Promise((resolve) => setTimeout(resolve, 2)).then(() =>
    checkoutService.placeOrder({
      orderId: 'ord_B102',
      reqLabel: 'req_B',
      sku
    })
  );

  const results = await Promise.all([pA, pB]);
  const durationMs = Number((performance.now() - tStart).toFixed(2));

  const finalStock = await store.getStock(sku);
  const acceptedCount = results.filter((r) => r.accepted).length;
  const rejectedCount = results.filter((r) => !r.accepted).length;
  const testPassed = acceptedCount === 1 && rejectedCount === 1 && finalStock === 0;

  const dossier = probe.completeRun({
    runType: inferredType,
    acceptedCount,
    rejectedCount,
    finalStock,
    testPassed,
    durationMs,
    sourceExcerpt: excerpt
  });

  return { results, finalStock, acceptedCount, rejectedCount, testPassed, dossier };
}
