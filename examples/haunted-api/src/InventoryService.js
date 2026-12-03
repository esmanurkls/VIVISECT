export class InventoryService {
  constructor({ store, paymentGateway, probe }) {
    this.store = store;
    this.paymentGateway = paymentGateway;
    this.probe = probe;
  }

  // VIVISECT_PATCH_START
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
  // VIVISECT_PATCH_END
}
