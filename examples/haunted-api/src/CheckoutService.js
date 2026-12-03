export class CheckoutService {
  constructor({ inventoryService, ordersService, probe }) {
    this.inventoryService = inventoryService;
    this.ordersService = ordersService;
    this.probe = probe;
  }

  async placeOrder({ orderId, reqLabel, sku }) {
    return this.probe.withTrace({ traceId: orderId, reqLabel }, async () => {
      this.probe.checkpoint(
        'CheckoutService',
        'receiveOrder',
        { orderId, sku, line: 10 },
        'ok',
        { file: 'examples/haunted-api/src/CheckoutService.js', line: 10 }
      );

      const reservation = await this.inventoryService.reserve(sku, orderId);

      if (!reservation.accepted) {
        this.probe.checkpoint(
          'CheckoutService',
          'checkoutRejected',
          { orderId, sku, stock: reservation.stock, statusCode: 409, line: 20 },
          'ok',
          { file: 'examples/haunted-api/src/CheckoutService.js', line: 20 }
        );
        return { status: 409, accepted: false, orderId, stock: reservation.stock };
      }

      const order = await this.ordersService.createOrder({
        orderId,
        sku,
        stockAfter: reservation.stock
      });

      this.probe.checkpoint(
        'CheckoutService',
        'checkoutComplete',
        { orderId, sku, afterStock: reservation.stock, statusCode: 201, line: 34 },
        reservation.stock < 0 ? 'error' : 'ok',
        { file: 'examples/haunted-api/src/CheckoutService.js', line: 34 }
      );

      return { status: 201, accepted: true, orderId, order, stock: reservation.stock };
    });
  }
}
