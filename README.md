# Product Management API

A RESTful Product Management API built with Express.js (ES Modules) featuring full CRUD operations, query filtering, soft-delete/archive pattern, input validation, and comprehensive test coverage. Products are stored in-memory with dual Map indexes (O(1) lookups by ID and SKU) supporting up to 50,000 SKUs efficiently.

---

## Prerequisites

- **Node.js** v20+ (tested on v20+)
- **npm** v6+ (bundled with Node.js)

---

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd product-management-api

# Install dependencies
npm install
```

---

## Running the Server

```bash
# Start production server (port 3000)
npm start

# Start development server with file watching
npm dev
```

The server runs at `http://localhost:3000` by default. Configure via `PORT` environment variable.

---

## Running Tests

```bash
# Run all tests (unit + integration) with Mocha
npm test

# Run tests with coverage report
npm run test:coverage
```

Coverage reports are generated in `coverage/` (HTML, text, LCOV formats). Target: **>85%** for `src/` files.

---

## API Endpoints

| Method | Path | Description | Status Codes | Example curl |
|--------|------|-------------|--------------|--------------|
| GET | `/products` | List all products with optional filters | `200`, `400`, `500` | `curl "http://localhost:3000/products?category=electronics&inStock=true"` |
| GET | `/products/:id` | Get a single product by ID | `200`, `404`, `500` | `curl "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000"` |
| POST | `/products` | Create a new product | `201`, `400`, `409`, `422`, `500` | `curl -X POST http://localhost:3000/products -H "Content-Type: application/json" -d '{"name":"Wireless Headphones","sku":"WH-001","description":"Premium wireless headphones","category":"electronics","price":199.99,"stock":50,"status":"active"}'` |
| POST | `/products/bulk` | Create multiple products atomically | `201`, `400`, `409`, `422`, `500` | `curl -X POST http://localhost:3000/products/bulk -H "Content-Type: application/json" -d '{"products":[{"name":"Bulk Item 1","sku":"BULK-001","price":10.00},{"name":"Bulk Item 2","sku":"BULK-002","price":20.00}]}'` |
| PATCH | `/products/:id` | Update a product (partial) | `200`, `400`, `404`, `409`, `422`, `500` | `curl -X PATCH http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000 -H "Content-Type: application/json" -d '{"price":149.99,"stock":25}'` |
| DELETE | `/products/:id` | Soft-archive a product | `200`, `404`, `500` | `curl -X DELETE "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000"` |
| DELETE | `/products/:id/restore` | Restore an archived product (returns full Product) | `200`, `404`, `500` | `curl -X DELETE "http://localhost:3000/products/550e8400-e29b-41d4-a716-446655440000/restore"` |
| POST | `/mcp` | MCP (Model Context Protocol) endpoint — JSON-RPC for tools/resources | `200`, `401`, `405`, `500` | `curl -X POST http://localhost:3000/mcp -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'` |

---

## Query Parameters (GET /products)

| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `category` | string | Filter by category: electronics, clothing, food, books, other | `?category=electronics` |
| `status` | string | Filter by status: active, inactive, discontinued | `?status=active` |
| `minPrice` | number | Minimum price (exclusive, > 0, max 2 decimal places) | `?minPrice=10` |
| `maxPrice` | number | Maximum price (exclusive, > 0, max 2 decimal places) | `?maxPrice=100` |
| `inStock` | string | Only products with stock > 0 (pass as `'true'` or `'false'`) | `?inStock=true` |
| `search` | string | Case-insensitive search on name & description | `?search=wireless` |

Multiple filters can be combined: `?category=electronics&minPrice=50&maxPrice=200&inStock=true`

> **Note:** `inStock` is passed as a string (`'true'` or `'false'`), not a JSON boolean. Price filters accept values > 0 with up to 2 decimal places.

---

## MCP Endpoint (`/mcp`)

The API includes an MCP (Model Context Protocol) server at `POST /mcp` for AI agent integration. It uses stateless Streamable HTTP transport (MCP spec 2025-03-26).

**Authentication**: Optional — set `MCP_API_KEY` env var to require `x-mcp-api-key` header.

### MCP Tools

| Tool | Description | Input Schema |
|------|-------------|--------------|
| `list_products` | List products with optional filters | `category`, `status`, `minPrice`, `maxPrice`, `inStock`, `search` |
| `create_product` | Create a new product | `name`, `sku`, `description?`, `category`, `price`, `stock`, `status?` |
| `get_product` | Fetch a single product by UUID | `id` (UUID) |

### MCP Resources

| Resource URI | Description |
|--------------|-------------|
| `product://catalogue` | Live snapshot of all active products |
| `product://stats` | Aggregated counts by category & status |

### MCP Prompts

| Prompt | Description |
|--------|-------------|
| `seed_catalogue` | Create realistic test products across all categories |
| `review_schema` | Verify deployed API responses match the product schema |

**Example call**:
```bash
curl -X POST http://localhost:3000/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Product Schema

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `id` | string (UUID) | Auto-generated | Unique identifier (v4 UUID) |
| `name` | string | Yes | Product name (non-empty) |
| `sku` | string | Yes | Stock Keeping Unit (unique, non-empty; uniqueness enforced across all products including archived) |
| `description` | string | No | Product description (default: '') |
| `category` | string | No | Category: electronics, clothing, food, books, other (default: 'other') |
| `price` | number | Yes | Price in dollars (positive, max 2 decimal places) |
| `stock` | integer | No | Stock quantity (non-negative, default: 0) |
| `status` | string | No | Status: active, inactive, discontinued (default: 'active') |
| `createdAt` | string (ISO 8601) | Auto-generated | Creation timestamp |
| `archivedAt` | string (ISO 8601) / null | Auto-managed | Archive timestamp (null if active) |

---

## Response Format

All API responses follow a consistent envelope:

```json
{
  "success": true,
  "data": { ... },
  "error": null
}
```

| Field | Type | Description |
|-------|------|-------------|
| `success` | boolean | `true` for successful requests, `false` for errors |
| `data` | object/array/null | Response payload on success; `null` on error |
| `error` | string/null | Error message on failure; `null` on success |

> **Note:** `DELETE /products/:id/restore` returns the restored `Product` object in `data`, not a message object.

### Error Responses

When `success: false`, the response contains an error message:

```json
{
  "success": false,
  "data": null,
  "error": "sku must be unique"
}
```

Common error codes:
- `400` — Validation error (missing fields, invalid format, etc.)
- `404` — Product not found or archived
- `409` — Conflict (duplicate SKU)
- `422` — Unprocessable entity (validation failed, alternative to 400)
- `500` — Internal server error

---

## Project Folder Structure

```
product-management-api/
├── src/
│   ├── index.js                 # App entry point, starts Express server
│   ├── app.js                   # Express app configuration
│   ├── controllers/
│   │   └── productController.js # 7 route handlers (getProducts, getProductById, createProduct, createProductsBulk, updateProduct, deleteProduct, restoreProduct)
│   ├── middleware/
│   │   ├── catchAsync.js        # Async error wrapper for route handlers
│   │   └── errorHandler.js      # Centralized error formatting
│   ├── models/
│   │   └── product.js           # In-memory model with dual Map indexes + JSDoc
│   ├── routes/
│   │   └── products.js          # Router with validators on each route
│   └── validators/
│       └── productValidator.js  # express-validator chains (create, update, filters)
├── test/
│   ├── product.model.test.js    # 22 unit tests for model methods
│   └── products.api.test.js     # 33 integration tests for all endpoints
├── coverage/                    # Generated coverage reports (npm run test:coverage)
├── package.json
├── package-lock.json
└── README.md
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP server port |
| `NODE_ENV` | `development` | Environment mode (development, production, test) |

Example:
```bash
PORT=8080 NODE_ENV=production npm start
```

---

## Contributing

1. Fork the repository and create a feature branch.
2. Write tests for new functionality (unit + integration).
3. Ensure all tests pass (`npm test`) and coverage stays above 85%.
4. Follow existing code style: ES Modules, arrow functions, async/await, const over let.
5. Submit a pull request with a clear description of changes.

---

## License

MIT License - see [LICENSE](LICENSE) for details.