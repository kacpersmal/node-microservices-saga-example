# Saga Pattern Microservices Example

A clean, runnable demonstration of the **Saga orchestration pattern** for managing distributed transactions across microservices.

## What is the Saga Pattern?

In a microservices architecture, a business transaction often spans multiple services. The Saga pattern coordinates these distributed transactions by breaking them into a sequence of local transactions, with compensation logic to handle failures.

**Key Concepts:**
- **Orchestration**: A central coordinator (Orders service) manages the workflow
- **Compensation**: When a step fails, previous steps are undone (e.g., releasing reserved inventory)
- **Idempotency**: Operations can be safely retried without side effects

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                  Client Request                      │
└────────────────────┬────────────────────────────────┘
                     │
                     ▼
         ┌───────────────────────┐
         │   Orders Service      │  🎯 Saga Orchestrator
         │   (Port 3000)         │
         └───────────┬───────────┘
                     │
         ┌───────────┴───────────┐
         │                       │
         ▼                       ▼
┌────────────────┐      ┌────────────────┐
│   Inventory    │      │    Payment     │
│   Service      │      │    Service     │
│  (Port 3001)   │      │  (Port 3002)   │
└────────────────┘      └────────────────┘
```

### Services

1. **Orders Service** (Orchestrator)
   - Coordinates the saga workflow
   - Manages order state and saga steps
   - Implements compensation logic
   - [Code](services/orders/src/index.ts)

2. **Inventory Service**
   - Manages product stock levels
   - Creates and releases reservations
   - Idempotent by `orderId`
   - [Code](services/inventory/src/index.ts)

3. **Payment Service**
   - Processes payments (simulated)
   - Idempotent by `orderId`
   - Demo failure mode for testing
   - [Code](services/payment/src/index.ts)

## Saga Workflow

### Happy Path (Success)
```
1. Client creates order
2. Orders → Inventory: Reserve items ✓
3. Orders → Payment: Charge customer ✓
4. Order status: COMPLETED
```

### Failure + Compensation
```
1. Client creates order
2. Orders → Inventory: Reserve items ✓
3. Orders → Payment: Charge customer ✗ FAILS
4. Orders → Inventory: Release reservation (COMPENSATION)
5. Order status: CANCELLED
```

## Quick Start

### Prerequisites
- Node.js 20+ and npm, OR
- Docker and Docker Compose

### Option 1: Run with Docker (Recommended)

```bash
# Build and start all services
docker-compose up --build

# Services will be available at:
# - Orders:    http://localhost:3000
# - Inventory: http://localhost:3001
# - Payment:   http://localhost:3002
```

### Option 2: Run with npm

```bash
# Install dependencies
npm install

# Start all services concurrently
npm start

# Services will start on ports 3000, 3001, 3002
```

## Testing the Saga Pattern

### Using .http Files (VS Code REST Client)

The easiest way to test is using the provided `.http` files with the [REST Client](https://marketplace.visualstudio.com/items?itemName=humao.rest-client) extension:

1. **[Happy Path](examples/happy-path.http)** - Complete successful order
2. **[Payment Failure](examples/payment-failure.http)** - Trigger compensation
3. **[Check Inventory](examples/check-inventory.http)** - Monitor stock levels
4. **[Individual Services](examples/individual-services.http)** - Test services directly

### Manual Testing with curl

#### 1. Check Initial Inventory
```bash
curl http://localhost:3001/stock
# Response: {"success":true,"data":{"product-1":100,"product-2":50,"product-3":75}}
```

#### 2. Create Successful Order
```bash
curl -X POST http://localhost:3000/orders \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "items": [
      {"productId": "product-1", "quantity": 2, "price": 25.00}
    ]
  }'
# Response: {"success":true,"data":{"orderId":"...","status":"PENDING"}}
```

#### 3. Check Order Status
```bash
curl http://localhost:3000/orders/{orderId}
# Response includes: status, sagaStep, reservationId, paymentId
```

#### 4. Test Compensation (Payment Failure)
```bash
# Enable payment failure
curl -X POST http://localhost:3002/fail-next

# Create order (will fail at payment, trigger compensation)
curl -X POST http://localhost:3000/orders \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-456",
    "items": [
      {"productId": "product-1", "quantity": 1, "price": 25.00}
    ]
  }'

# Check order status - should be CANCELLED with COMPENSATED step
curl http://localhost:3000/orders/{orderId}

# Verify inventory was released (stock back to original)
curl http://localhost:3001/stock
```

## Order States

### Order Status
- `PENDING` - Order created, saga starting
- `RESERVED` - Inventory successfully reserved
- `COMPLETED` - Payment captured, order complete
- `CANCELLED` - Failed and compensated

### Saga Steps (Internal)
- `CREATED` - Initial state
- `RESERVING` - Calling inventory service
- `RESERVED` - Inventory reserved
- `RESERVE_FAILED` - Reservation failed
- `PAYING` - Calling payment service
- `PAID` - Payment successful
- `PAYMENT_FAILED` - Payment failed
- `COMPENSATING` - Running compensation
- `COMPENSATED` - Compensation complete

## Key Features Demonstrated

✅ **Saga Orchestration** - Central coordinator manages workflow
✅ **Compensation Logic** - Automatic rollback on failures
✅ **Idempotency** - Safe to retry operations
✅ **Correlation IDs** - Request tracing across services
✅ **Clear Logging** - See saga execution in console
✅ **Failure Simulation** - Demo endpoints to trigger errors

## Project Structure

```
.
├── services/
│   ├── orders/          # Saga orchestrator
│   │   └── src/
│   │       └── index.ts
│   ├── inventory/       # Inventory management
│   │   └── src/
│   │       └── index.ts
│   └── payment/         # Payment processing
│       └── src/
│           └── index.ts
├── shared/              # Shared types and utilities
│   └── src/
│       ├── types.ts
│       └── logger.ts
├── examples/            # .http test files
│   ├── happy-path.http
│   ├── payment-failure.http
│   ├── check-inventory.http
│   └── individual-services.http
├── docker-compose.yml
└── package.json
```

## API Endpoints

### Orders Service (3000)
- `POST /orders` - Create order (executes saga)
- `GET /orders/:id` - Get order details
- `GET /orders` - List all orders
- `GET /health` - Health check

### Inventory Service (3001)
- `POST /reserve` - Reserve inventory
- `POST /release/:id` - Release reservation
- `GET /stock` - Get stock levels
- `GET /health` - Health check

### Payment Service (3002)
- `POST /charge` - Process payment
- `POST /fail-next` - Enable failure for next charge (demo)
- `GET /payments` - List all payments
- `GET /health` - Health check

## Observability

All services log with structured output including:
- **Correlation ID** - Traces request across services
- **Service name** - Identifies log source
- **Saga steps** - Shows workflow progression
- **Success/failure** - Clear indication of outcomes

Example log output:
```
[2024-01-29T10:00:00.000Z] [INFO] [orders] 🚀 Starting saga execution {"correlationId":"abc-123","orderId":"order-456"}
[2024-01-29T10:00:00.100Z] [INFO] [inventory] Reserving inventory {"correlationId":"abc-123","orderId":"order-456"}
[2024-01-29T10:00:00.200Z] [INFO] [payment] Processing payment {"correlationId":"abc-123","orderId":"order-456"}
[2024-01-29T10:00:00.300Z] [INFO] [orders] ✅ Saga completed successfully {"correlationId":"abc-123","orderId":"order-456"}
```

## What Makes This a Good Example?

### Design Decisions
- **In-memory storage** - Quick to run, no database setup
- **Orchestration over choreography** - Simpler to understand and debug
- **Explicit compensation** - Shows rollback logic clearly
- **Idempotency** - Demonstrates production-ready pattern
- **Demo failure modes** - Easy to test edge cases

### Not Included (Simplified for Demo)
- Database persistence
- Retry mechanisms
- TTL/expiration handling
- Message queues
- Service discovery
- Production monitoring

## Learning Resources

- [Saga Pattern (Microsoft)](https://docs.microsoft.com/en-us/azure/architecture/reference-architectures/saga/saga)
- [Microservices Patterns (Chris Richardson)](https://microservices.io/patterns/data/saga.html)
- [Distributed Transactions: The Saga Pattern](https://developers.redhat.com/articles/2021/09/21/distributed-transaction-patterns-microservices-compared)

## License

MIT

---

Built with Node.js, TypeScript, and Express. Demonstrates distributed transaction patterns for microservices architecture.
