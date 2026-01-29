import express, { Request, Response } from 'express';
import {
  ReserveInventoryRequest,
  ReserveInventoryResponse,
  Reservation,
  ApiResponse,
  createLogger,
} from 'shared';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(express.json());

// In-memory storage
const stock = new Map<string, number>([
  ['product-1', 100],
  ['product-2', 50],
  ['product-3', 75],
]);

const reservations = new Map<string, Reservation>();

// Helper to generate correlation ID
function getCorrelationId(req: Request): string {
  return (req.headers['x-correlation-id'] as string) || uuidv4();
}

// Middleware to log requests
app.use((req, _res, next) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('inventory', correlationId);
  logger.info(`${req.method} ${req.path}`, { body: req.body });
  next();
});

// GET /stock - Get current stock levels
app.get('/stock', (_req: Request, res: Response) => {
  const stockObj: Record<string, number> = {};
  stock.forEach((quantity, productId) => {
    stockObj[productId] = quantity;
  });

  res.json({
    success: true,
    data: stockObj,
  } as ApiResponse<Record<string, number>>);
});

// POST /reserve - Reserve inventory for an order
app.post('/reserve', (req: Request, res: Response) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('inventory', correlationId);
  const request = req.body as ReserveInventoryRequest;

  logger.info('Reserving inventory', { orderId: request.orderId, items: request.items });

  // Check if reservation already exists (idempotency)
  const existingReservation = Array.from(reservations.values()).find(
    (r) => r.orderId === request.orderId
  );

  if (existingReservation) {
    logger.info('Reservation already exists (idempotent)', {
      reservationId: existingReservation.reservationId,
    });
    return res.json({
      reservationId: existingReservation.reservationId,
      success: true,
    } as ReserveInventoryResponse);
  }

  // Check if all items are in stock
  for (const item of request.items) {
    const available = stock.get(item.productId) || 0;
    if (available < item.quantity) {
      logger.error('Insufficient stock', {
        productId: item.productId,
        requested: item.quantity,
        available,
      });
      return res.status(409).json({
        reservationId: '',
        success: false,
        error: `Insufficient stock for product ${item.productId}. Available: ${available}, Requested: ${item.quantity}`,
      } as ReserveInventoryResponse);
    }
  }

  // Reserve the items (reduce stock)
  for (const item of request.items) {
    const current = stock.get(item.productId) || 0;
    stock.set(item.productId, current - item.quantity);
  }

  // Create reservation
  const reservationId = uuidv4();
  const reservation: Reservation = {
    reservationId,
    orderId: request.orderId,
    items: request.items,
    status: 'ACTIVE',
    createdAt: new Date(),
  };

  reservations.set(reservationId, reservation);

  logger.info('Reservation created successfully', { reservationId });

  res.status(201).json({
    reservationId,
    success: true,
  } as ReserveInventoryResponse);
});

// POST /release/:reservationId - Release a reservation
app.post('/release/:reservationId', (req: Request, res: Response) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('inventory', correlationId);
  const { reservationId } = req.params;

  logger.info('Releasing reservation', { reservationId });

  const reservation = reservations.get(reservationId);

  if (!reservation) {
    logger.warn('Reservation not found (idempotent - already released?)', { reservationId });
    return res.json({
      success: true,
      message: 'Reservation not found (may already be released)',
    } as ApiResponse<{ message: string }>);
  }

  if (reservation.status === 'RELEASED') {
    logger.info('Reservation already released (idempotent)', { reservationId });
    return res.json({
      success: true,
      message: 'Reservation already released',
    } as ApiResponse<{ message: string }>);
  }

  // Return items to stock
  for (const item of reservation.items) {
    const current = stock.get(item.productId) || 0;
    stock.set(item.productId, current + item.quantity);
  }

  reservation.status = 'RELEASED';
  reservations.set(reservationId, reservation);

  logger.info('Reservation released successfully', { reservationId });

  res.json({
    success: true,
    message: 'Reservation released',
  } as ApiResponse<{ message: string }>);
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'healthy', service: 'inventory' });
});

app.listen(PORT, () => {
  console.log(`🏪 Inventory service listening on port ${PORT}`);
  console.log(`Initial stock:`, Object.fromEntries(stock));
});
