export class OrdersService {
  constructor({ probe }) {
    this.probe = probe;
    this.orders = [];
  }

  async createOrder({ orderId, sku, stockAfter }) {
    await new Promise((r) => setTimeout(r, 3));
    const order = {
      orderId,
      sku,
      stockAfter,
      createdAt: new Date().toISOString()
    };
    this.orders.push(order);

    this.probe.checkpoint(
      'OrdersService',
      'orderCreated',
      {
        orderId,
        sku,
        afterStock: stockAfter,
        totalOrders: this.orders.length,
        line: 16
      },
      stockAfter < 0 ? 'error' : 'ok',
      { file: 'examples/haunted-api/src/OrdersService.js', line: 16 }
    );
    return order;
  }
}
