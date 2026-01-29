import express, { Request, Response } from 'express';
import axios from 'axios';
import {
  CreateOrderRequest,
  Order,
  OrderStatus,
  SagaStep,
  ApiResponse,
  ReserveInventoryRequest,
  ReserveInventoryResponse,
  ChargePaymentRequest,
  ChargePaymentResponse,
  createLogger,
  Logger,
} from 'shared';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 3000;

// Service URLs
const INVENTORY_URL = process.env.INVENTORY_URL || 'http://localhost:3001';
const PAYMENT_URL = process.env.PAYMENT_URL || 'http://localhost:3002';

app.use(express.json());

// In-memory storage
const orders = new Map<string, Order>();

// Helper to generate correlation ID
function getCorrelationId(req: Request): string {
  return (req.headers['x-correlation-id'] as string) || uuidv4();
}

// Calculate total amount from items
function calculateTotal(items: CreateOrderRequest['items']): number {
  return items.reduce((sum, item) => {
    const price = item.price || 10; // Default price for demo
    return sum + price * item.quantity;
  }, 0);
}

// Saga orchestration - Reserve inventory
async function reserveInventory(
  order: Order,
  logger: Logger
): Promise<{ success: boolean; reservationId?: string; error?: string }> {
  try {
    logger.info('Step 1: Reserving inventory', { orderId: order.orderId });

    const request: ReserveInventoryRequest = {
      orderId: order.orderId,
      items: order.items,
    };

    const response = await axios.post<ReserveInventoryResponse>(
      `${INVENTORY_URL}/reserve`,
      request,
      {
        headers: { 'x-correlation-id': order.correlationId },
        timeout: 5000,
      }
    );

    if (response.data.success) {
      logger.info('Inventory reserved successfully', {
        reservationId: response.data.reservationId,
      });
      return { success: true, reservationId: response.data.reservationId };
    } else {
      logger.error('Inventory reservation failed', { error: response.data.error });
      return { success: false, error: response.data.error };
    }
  } catch (error: any) {
    const errorMsg = error.response?.data?.error || error.message;
    logger.error('Inventory reservation failed with exception', { error: errorMsg });
    return { success: false, error: errorMsg };
  }
}

// Saga orchestration - Charge payment
async function chargePayment(
  order: Order,
  logger: Logger
): Promise<{ success: boolean; paymentId?: string; error?: string }> {
  try {
    logger.info('Step 2: Charging payment', { orderId: order.orderId, amount: order.totalAmount });

    const request: ChargePaymentRequest = {
      orderId: order.orderId,
      amount: order.totalAmount,
    };

    const response = await axios.post<ChargePaymentResponse>(
      `${PAYMENT_URL}/charge`,
      request,
      {
        headers: { 'x-correlation-id': order.correlationId },
        timeout: 5000,
      }
    );

    if (response.data.status === 'CAPTURED') {
      logger.info('Payment captured successfully', { paymentId: response.data.paymentId });
      return { success: true, paymentId: response.data.paymentId };
    } else {
      logger.error('Payment declined', { error: response.data.error });
      return { success: false, error: response.data.error };
    }
  } catch (error: any) {
    const errorMsg = error.response?.data?.error || error.message;
    logger.error('Payment failed with exception', { error: errorMsg });
    return { success: false, error: errorMsg };
  }
}

// Saga compensation - Release inventory reservation
async function releaseInventory(
  reservationId: string,
  logger: Logger
): Promise<{ success: boolean; error?: string }> {
  try {
    logger.info('Compensation: Releasing inventory', { reservationId });

    await axios.post(
      `${INVENTORY_URL}/release/${reservationId}`,
      {},
      {
        headers: { 'x-correlation-id': logger['context'].correlationId },
        timeout: 5000,
      }
    );

    logger.info('Inventory released successfully', { reservationId });
    return { success: true };
  } catch (error: any) {
    const errorMsg = error.response?.data?.error || error.message;
    logger.error('Failed to release inventory', { error: errorMsg });
    return { success: false, error: errorMsg };
  }
}

// Execute the saga
async function executeSaga(order: Order): Promise<void> {
  const logger = createLogger('orders', order.correlationId);

  logger.info('🚀 Starting saga execution', { orderId: order.orderId });

  // Step 1: Reserve inventory
  order.sagaStep = SagaStep.RESERVING;
  order.updatedAt = new Date();
  orders.set(order.orderId, order);

  const reserveResult = await reserveInventory(order, logger);

  if (!reserveResult.success) {
    // Reservation failed - no compensation needed
    order.status = OrderStatus.CANCELLED;
    order.sagaStep = SagaStep.RESERVE_FAILED;
    order.error = reserveResult.error;
    order.updatedAt = new Date();
    orders.set(order.orderId, order);

    logger.error('❌ Saga failed: Inventory reservation failed', { error: reserveResult.error });
    return;
  }

  // Update order with reservation
  order.reservationId = reserveResult.reservationId;
  order.status = OrderStatus.RESERVED;
  order.sagaStep = SagaStep.RESERVED;
  order.updatedAt = new Date();
  orders.set(order.orderId, order);

  // Step 2: Charge payment
  order.sagaStep = SagaStep.PAYING;
  order.updatedAt = new Date();
  orders.set(order.orderId, order);

  const paymentResult = await chargePayment(order, logger);

  if (!paymentResult.success) {
    // Payment failed - compensate by releasing inventory
    logger.warn('⚠️  Payment failed, starting compensation');

    order.sagaStep = SagaStep.COMPENSATING;
    order.error = paymentResult.error;
    order.updatedAt = new Date();
    orders.set(order.orderId, order);

    const releaseResult = await releaseInventory(order.reservationId!, logger);

    if (releaseResult.success) {
      order.status = OrderStatus.CANCELLED;
      order.sagaStep = SagaStep.COMPENSATED;
      logger.info('✅ Compensation successful: Inventory released');
    } else {
      order.sagaStep = SagaStep.PAYMENT_FAILED;
      logger.error('❌ Compensation failed: Could not release inventory');
    }

    order.updatedAt = new Date();
    orders.set(order.orderId, order);
    return;
  }

  // Success! Complete the order
  order.paymentId = paymentResult.paymentId;
  order.status = OrderStatus.COMPLETED;
  order.sagaStep = SagaStep.PAID;
  order.updatedAt = new Date();
  orders.set(order.orderId, order);

  logger.info('✅ Saga completed successfully', { orderId: order.orderId });
}

// Middleware to log requests
app.use((req, _res, next) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('orders', correlationId);
  logger.info(`${req.method} ${req.path}`, { body: req.body });
  next();
});

// POST /orders - Create a new order and execute saga
app.post('/orders', async (req: Request, res: Response) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('orders', correlationId);
  const request = req.body as CreateOrderRequest;

  logger.info('Creating new order', { userId: request.userId, itemCount: request.items.length });

  // Create order
  const orderId = uuidv4();
  const order: Order = {
    orderId,
    userId: request.userId,
    items: request.items,
    status: OrderStatus.PENDING,
    sagaStep: SagaStep.CREATED,
    totalAmount: calculateTotal(request.items),
    correlationId,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  orders.set(orderId, order);

  // Execute saga asynchronously
  executeSaga(order).catch((error) => {
    logger.error('Saga execution error', { error: error.message });
  });

  // Return immediately with order ID
  res.status(201).json({
    success: true,
    data: {
      orderId: order.orderId,
      status: order.status,
      correlationId: order.correlationId,
    },
  } as ApiResponse<{ orderId: string; status: OrderStatus; correlationId: string }>);
});

// GET /orders/:id - Get order details
app.get('/orders/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const order = orders.get(id);

  if (!order) {
    return res.status(404).json({
      success: false,
      error: 'Order not found',
    } as ApiResponse<never>);
  }

  res.json({
    success: true,
    data: order,
  } as ApiResponse<Order>);
});

// GET /orders - Get all orders
app.get('/orders', (_req: Request, res: Response) => {
  const allOrders = Array.from(orders.values());
  res.json({
    success: true,
    data: allOrders,
  } as ApiResponse<Order[]>);
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'healthy', service: 'orders' });
});

app.listen(PORT, () => {
  console.log(`📦 Orders service (Saga Orchestrator) listening on port ${PORT}`);
  console.log(`Inventory URL: ${INVENTORY_URL}`);
  console.log(`Payment URL: ${PAYMENT_URL}`);
});
