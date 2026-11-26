# Research Notes: Product Management API Patterns

## 1. Model Method Structure (`src/models/product.js`)

**Naming Convention**
- Functions use camelCase: `createProduct`, `findAll`, `findById`, `updateProduct`, `deleteProduct`, `restoreProduct`, `createBulk`, `updateProductsBulkStatus`
- Internal helpers use `validateProduct`, `validateProductsArray`
- Exported as `productModel` object with method aliases: `create`, `findAll`, `findById`, `findBySku`, `update`, `delete`, `restore`, `createBulk`, `updateBulkStatus`, `validateProductsArray`, `reset`

**Error Handling**
- **Validation failures**: Throw `Error` with concatenated messages (`errors.join('; ')`)
- **Not found / already archived**: Return `null` (for `findById`, `findBySku`, `updateProduct`, `restoreProduct`) or `false` (for `deleteProduct`)
- **Bulk operations (all-or-nothing)**: `createBulk` throws aggregated error; `updateProductsBulkStatus` returns `null` for any failure (validation, missing, archived)
- **Never throws for business logic "not found"** — only for invalid input

**Return Values**
- Success: Return the created/updated/found product object (or array for bulk/findAll)
- Failure: `null`, `false`, or thrown `Error` (see above)
- Products include system fields: `id`, `createdAt`, `archivedAt`

**Index Maintenance (Critical Pattern)**
- Four Maps/Sets maintained synchronously:
  - `productsById` (primary): `id → product`
  - `productsBySku` (secondary): `sku → product`
  - `productsByCategory`: `category → Set<id>`
  - `productsByStatus`: `status → Set<id>`
- **Create**: Add to all four indexes
- **Update**: Track old values (`oldCategory`, `oldStatus`, `oldSku`), update primary index, then conditionally update secondary indexes only if changed
- **Delete (archive)**: Remove from category/status indexes; keep in primary/sku indexes but mark `archivedAt`
- **Restore**: Add back to category/status indexes; clear `archivedAt`
- **Bulk create**: Validate all first, then single commit loop adding to all indexes
- **Bulk status**: Verify all exist first, then update status index for each

---

## 2. Validator Export/Import Pattern (`src/validators/productValidator.js`)

**Naming Convention**
- Exported as named exports: `validateCreate`, `validateUpdate`, `validateFilters`, `validateBulkCreate`, `validateBulkStatusUpdate`
- Each is an **array of express-validator middlewares** ending with `handleValidationErrors`
- Constants `VALID_CATEGORIES`, `VALID_STATUSES` defined locally (duplicated from model)

**express-validator Chains**
- **Body validators** (`validateCreate`, `validateUpdate`, `validateBulkCreate`, `validateBulkStatusUpdate`): Use `body('field')`
- **Query validators** (`validateFilters`): Use `query('field')`
- **Required fields**: `.exists().withMessage(...)`
- **Optional fields**: `.optional()` then type/enum checks
- **Custom validations**: `.custom(value => ...)` for price decimal places, UUID arrays, duplicate IDs
- **Nested array validation**: `body('ids.*').isUUID()` validates each element

**handleValidationErrors**
```javascript
function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map(e => e.msg).join('; ');
    return res.status(400).json({ success: false, data: null, error: messages });
  }
  next();
}
```
- Returns standardized error envelope matching API spec
- Joins multiple validation errors with `; ` delimiter

**Import Pattern (in routes)**
```javascript
import { validateCreate, validateUpdate, validateFilters, validateBulkCreate, validateBulkStatusUpdate } from '../validators/productValidator.js';
```

---

## 3. Controller → Model Calling Pattern (`src/controllers/productController.js`)

**catchAsync Wrapper**
- Every exported handler wrapped: `export const handlerName = catchAsync(async (req, res, next) => { ... })`
- `catchAsync` (from `../middleware/catchAsync.js`) catches rejected promises and forwards to `next(err)`
- Enables async/await without try/catch in handlers

**createResponse Helper**
```javascript
function createResponse(success, data = null, error = null) {
  return { success, data, error };
}
```
- Single source of truth for response envelope
- Used for both success (`createResponse(true, data)`) and error (`createResponse(false, null, 'message')`)

**sanitizeProduct / sanitizeProducts**
```javascript
function sanitizeProduct(product) {
  const { archivedAt, ...sanitized } = product;
  return sanitized;
}
function sanitizeProducts(products) {
  return products.map(sanitizeProduct);
}
```
- **Always called before sending product(s) to client**
- Strips internal `archivedAt` field (per CLAUDE.md: "archivedAt must never appear in API responses")
- Applied to single product (`sanitizeProduct`) or arrays (`sanitizeProducts`)

**Model Call Pattern**
```javascript
// Read operations
const products = productModel.findAll(filters);
res.json(createResponse(true, sanitizeProducts(products)));

// Single read with 404 check
const product = productModel.findById(req.params.id);
if (!product) return res.status(404).json(createResponse(false, null, 'Product not found'));
res.json(createResponse(true, sanitizeProduct(product)));

// Create (throws on validation error → catchAsync → errorHandler)
const product = productModel.create(req.body);
res.status(201).json(createResponse(true, sanitizeProduct(product)));

// Update with 404 check
const product = productModel.update(req.params.id, req.body);
if (!product) return res.status(404).json(createResponse(false, null, 'Product not found'));
res.json(createResponse(true, sanitizeProduct(product)));

// Delete (soft archive) with 404 check
const deleted = productModel.delete(req.params.id);
if (!deleted) return res.status(404).json(createResponse(false, null, 'Product not found'));
res.json(createResponse(true, { message: 'Product deleted successfully' }));

// Bulk operations
const products = productModel.createBulk(req.body.products);
res.status(201).json(createResponse(true, sanitizeProducts(products)));

// Bulk status with 404 check (model returns null on any failure)
const products = productModel.updateBulkStatus(ids, status);
if (!products) return res.status(404).json(createResponse(false, null, 'Product not found'));
res.json(createResponse(true, sanitizeProducts(products)));
```

**Key Points**
- Controllers do **no validation** — validators run as middleware before controller
- Controllers do **no business logic** — delegate entirely to model
- Controllers handle **HTTP concerns only**: status codes, response formatting, 404 checks
- `req.body` passed directly to model (validators already sanitized/validated)

---

## 4. Route Import & Middleware Chain (`src/routes/products.js`)

**Import Structure**
```javascript
import {
  getProducts,
  getProductById,
  createProduct,
  createProductsBulk,
  updateProduct,
  updateProductsBulkStatus,
  deleteProduct,
  restoreProduct
} from '../controllers/productController.js';
import { validateCreate, validateUpdate, validateFilters, validateBulkCreate, validateBulkStatusUpdate } from '../validators/productValidator.js';
```

**Route Ordering (Critical)**
```javascript
router.get('/', validateFilters, getProducts);           // Collection first
router.get('/:id', getProductById);                      // Then single resource
router.post('/', validateCreate, createProduct);
router.post('/bulk', validateBulkCreate, createProductsBulk);
router.patch('/bulk-status', validateBulkStatusUpdate, updateProductsBulkStatus);
router.patch('/:id', validateUpdate, updateProduct);     // After bulk routes
router.delete('/:id', deleteProduct);                    // No validator (id in params)
router.delete('/:id/restore', restoreProduct);           // No validator
```
- **Collection routes before parameterized routes** — prevents `/bulk` matching `/:id`
- **Bulk routes before single-resource routes** — same reason
- Parameter-only routes (`/:id`, `/:id/restore`) have no body validators

**Middleware Chain Pattern**
```
[HTTP Method] → [Validator Middleware Array] → [Controller Handler]
```
- Validator arrays (e.g., `validateCreate`) contain multiple `body()`/`query()` checks + `handleValidationErrors`
- `handleValidationErrors` calls `next()` on success → controller executes
- On validation failure, `handleValidationErrors` sends 400 response directly (does not call `next()`)
- Controller wrapped in `catchAsync` → errors flow to global `errorHandler` middleware

**No Validator Needed For**
- `GET /:id` — id validated by model (returns null if invalid format/not found)
- `DELETE /:id` — same
- `DELETE /:id/restore` — same
- Model handles UUID format validation internally via Map lookup