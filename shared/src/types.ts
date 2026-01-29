// Order status types
export enum OrderStatus {
  PENDING = 'PENDING',
  RESERVED = 'RESERVED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

// Saga step status for internal tracking
export enum SagaStep {
  CREATED = 'CREATED',
  RESERVING = 'RESERVING',
  RESERVED = 'RESERVED',
  RESERVE_FAILED = 'RESERVE_FAILED',
  PAYING = 'PAYING',
  PAID = 'PAID',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  COMPENSATING = 'COMPENSATING',
  COMPENSATED = 'COMPENSATED',
}

// Item in an order
export interface OrderItem {
  productId: string;
  quantity: number;
  price?: number;
}

// Order entity
export interface Order {
  orderId: string;
  userId: string;
  items: OrderItem[];
  status: OrderStatus;
  sagaStep: SagaStep;
  reservationId?: string;
  paymentId?: string;
  totalAmount: number;
  error?: string;
  correlationId: string;
  createdAt: Date;
  updatedAt: Date;
}

// Create order request
export interface CreateOrderRequest {
  userId: string;
  items: OrderItem[];
}

// Reservation entity
export interface Reservation {
  reservationId: string;
  orderId: string;
  items: OrderItem[];
  status: 'ACTIVE' | 'RELEASED' | 'EXPIRED';
  createdAt: Date;
}

// Reserve inventory request
export interface ReserveInventoryRequest {
  orderId: string;
  items: OrderItem[];
}

// Reserve inventory response
export interface ReserveInventoryResponse {
  reservationId: string;
  success: boolean;
  error?: string;
}

// Payment entity
export interface Payment {
  paymentId: string;
  orderId: string;
  amount: number;
  status: 'PENDING' | 'CAPTURED' | 'DECLINED' | 'REFUNDED';
  createdAt: Date;
}

// Charge payment request
export interface ChargePaymentRequest {
  orderId: string;
  amount: number;
}

// Charge payment response
export interface ChargePaymentResponse {
  paymentId: string;
  status: 'CAPTURED' | 'DECLINED';
  error?: string;
}

// API Response wrapper
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// Logger interface for correlation IDs
export interface LogContext {
  correlationId: string;
  service: string;
  [key: string]: any;
}
