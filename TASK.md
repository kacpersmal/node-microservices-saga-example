# Saga Pattern Microservices Example (Portfolio Demo)

## Goal
Quick-to-run demonstration of the Saga orchestration pattern for GitHub portfolio.
Focus: Clear demonstration of distributed transactions with compensation logic.

## Architecture (3 services)

### 1. Orders Service (Orchestrator)
- Coordinates the saga workflow
- Tracks order state and saga steps
- **Storage**: In-memory (simple Map or array)

### 2. Inventory Service
- Manages product stock
- Creates/releases reservations
- **Storage**: In-memory with simple stock counters

### 3. Payment Service
- Processes payments (simulated)
- **Storage**: In-memory payment records

## Simplified State Machine

### Order Status
- `PENDING` → order created
- `RESERVED` → inventory reserved
- `COMPLETED` → payment successful
- `CANCELLED` → failed and compensated

### Saga Steps (tracked internally)
- Reserve Inventory → Pay → Complete
- Compensation: Release reservation if payment fails

## API Endpoints (Simplified)

### Orders (Port 3000)
```
POST /orders
  body: { items: [{ productId, quantity }], userId }
  returns: { orderId, status }

GET /orders/:id
  returns: { orderId, status, steps, error? }

POST /orders/:id/fail-payment (demo endpoint to trigger compensation)
```

### Inventory (Port 3001)
```
POST /reserve
  body: { orderId, items }
  returns: { reservationId, success }

POST /release/:reservationId
  returns: { success }

GET /stock
  returns: current stock levels
```

### Payment (Port 3002)
```
POST /charge
  body: { orderId, amount }
  returns: { paymentId, status }

POST /fail-next (demo endpoint to simulate failure)
```

## Happy Path Flow
1. Client creates order → `POST /orders`
2. Orders service reserves inventory → `POST /reserve`
3. Orders service charges payment → `POST /charge`
4. Order marked as `COMPLETED`

## Failure + Compensation Flow
1. Client creates order → `POST /orders`
2. Orders service reserves inventory → `POST /reserve` ✓
3. Orders service charges payment → `POST /charge` ✗ FAILS
4. **Compensation**: Orders calls → `POST /release/:id` to free inventory
5. Order marked as `CANCELLED`

## Key Features for Demo

### Must Have
- ✅ Orchestration pattern (Orders coordinates)
- ✅ Compensation logic (release inventory on payment failure)
- ✅ Idempotency (same orderId = same result)
- ✅ Clear logging with correlation IDs

### Nice to Have (Keep Simple)
- Simple console logging showing saga steps
- Demo endpoints to trigger failures
- Basic error handling

### Skip for Portfolio Version
- ❌ Database persistence (use in-memory)
- ❌ Background workers/retry mechanisms
- ❌ Complex timeout handling
- ❌ Metrics/monitoring
- ❌ TTL-based expiration
- ❌ Production-grade concurrency handling

## Tech Stack (Lightweight)
- **Runtime**: Node.js + TypeScript
- **Framework**: Express (simple HTTP)
- **Storage**: In-memory (Maps/objects)
- **Setup**: npm scripts or single docker-compose command
- **Testing**: .http files (VS Code REST Client) for easy API testing

## Demo Experience
User should be able to:
1. Run single command: `npm start` or `docker-compose up`
2. Test with provided .http files (VS Code REST Client extension)
3. See clear console logs showing saga execution
4. Run happy path scenario (order succeeds)
5. Run failure scenario (payment fails → compensation triggers)
6. Verify inventory is released on payment failure

## .http Files to Include
- `examples/happy-path.http` - Complete successful order flow
- `examples/payment-failure.http` - Order with payment failure + compensation
- `examples/check-inventory.http` - Query stock levels before/after
- `examples/individual-services.http` - Test each service independently

## README.md Should Include
- Clear explanation of Saga pattern
- Architecture diagram (simple)
- Quick start instructions
- Example API calls with expected outputs
- Links to key code files

## Success Criteria
✅ Runs in < 1 minute from clone
✅ Clearly demonstrates saga orchestration
✅ Shows compensation working
✅ Clean, readable code
✅ Good documentation
