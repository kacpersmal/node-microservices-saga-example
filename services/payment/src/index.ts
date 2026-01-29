import express, { Request, Response } from 'express';
import {
  ChargePaymentRequest,
  ChargePaymentResponse,
  Payment,
  ApiResponse,
  createLogger,
} from 'shared';
import { v4 as uuidv4 } from 'uuid';

const app = express();
const PORT = process.env.PORT || 3002;

app.use(express.json());

// In-memory storage
const payments = new Map<string, Payment>();
let shouldFailNext = false; // Demo flag to simulate payment failures

// Helper to generate correlation ID
function getCorrelationId(req: Request): string {
  return (req.headers['x-correlation-id'] as string) || uuidv4();
}

// Middleware to log requests
app.use((req, _res, next) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('payment', correlationId);
  logger.info(`${req.method} ${req.path}`, { body: req.body });
  next();
});

// POST /charge - Process a payment
app.post('/charge', (req: Request, res: Response) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('payment', correlationId);
  const request = req.body as ChargePaymentRequest;

  logger.info('Processing payment', { orderId: request.orderId, amount: request.amount });

  // Check if payment already exists for this order (idempotency)
  const existingPayment = Array.from(payments.values()).find(
    (p) => p.orderId === request.orderId
  );

  if (existingPayment) {
    logger.info('Payment already exists (idempotent)', {
      paymentId: existingPayment.paymentId,
      status: existingPayment.status,
    });
    return res.json({
      paymentId: existingPayment.paymentId,
      status: existingPayment.status === 'CAPTURED' ? 'CAPTURED' : 'DECLINED',
    } as ChargePaymentResponse);
  }

  // Simulate payment processing with failure flag
  if (shouldFailNext) {
    shouldFailNext = false; // Reset flag
    logger.error('Payment declined (simulated failure)');

    const paymentId = uuidv4();
    const payment: Payment = {
      paymentId,
      orderId: request.orderId,
      amount: request.amount,
      status: 'DECLINED',
      createdAt: new Date(),
    };

    payments.set(paymentId, payment);

    return res.status(402).json({
      paymentId,
      status: 'DECLINED',
      error: 'Payment declined by provider',
    } as ChargePaymentResponse);
  }

  // Successful payment
  const paymentId = uuidv4();
  const payment: Payment = {
    paymentId,
    orderId: request.orderId,
    amount: request.amount,
    status: 'CAPTURED',
    createdAt: new Date(),
  };

  payments.set(paymentId, payment);

  logger.info('Payment captured successfully', { paymentId });

  res.status(201).json({
    paymentId,
    status: 'CAPTURED',
  } as ChargePaymentResponse);
});

// POST /fail-next - Demo endpoint to trigger next payment failure
app.post('/fail-next', (req: Request, res: Response) => {
  const correlationId = getCorrelationId(req);
  const logger = createLogger('payment', correlationId);

  shouldFailNext = true;
  logger.warn('Next payment will fail (demo mode)');

  res.json({
    success: true,
    message: 'Next payment will fail',
  } as ApiResponse<{ message: string }>);
});

// GET /payments - Get all payments (for debugging)
app.get('/payments', (_req: Request, res: Response) => {
  const paymentsArray = Array.from(payments.values());
  res.json({
    success: true,
    data: paymentsArray,
  } as ApiResponse<Payment[]>);
});

// Health check
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'healthy', service: 'payment' });
});

app.listen(PORT, () => {
  console.log(`💳 Payment service listening on port ${PORT}`);
});
