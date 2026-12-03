export class InventoryStore {
  constructor(initialStock = { 'KIRO-LANTERN-01': 1 }) {
    this.stockMap = new Map(Object.entries(initialStock));
    this.locks = new Map();
  }

  async getStock(sku) {
    // Tiny async tick simulates DB read latency
    await new Promise((r) => setTimeout(r, 4));
    return this.stockMap.get(sku) ?? 0;
  }

  async setStock(sku, value) {
    await new Promise((r) => setTimeout(r, 3));
    this.stockMap.set(sku, value);
    return value;
  }

  async decrementStock(sku) {
    await new Promise((r) => setTimeout(r, 3));
    const current = this.stockMap.get(sku) ?? 0;
    const next = current - 1;
    this.stockMap.set(sku, next);
    return next;
  }

  async withSkuLock(sku, fn) {
    const previous = this.locks.get(sku) ?? Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    this.locks.set(sku, chained);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(sku) === chained) {
        this.locks.delete(sku);
      }
    }
  }
}

export class PaymentGateway {
  async authorize(orderId) {
    // Simulated async network call that yields the event loop
    await new Promise((r) => setTimeout(r, 14));
    return { authorized: true, orderId, txId: `tx_${orderId}` };
  }
}
