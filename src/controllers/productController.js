import { productModel } from '../models/product.js';
import { catchAsync } from '../middleware/catchAsync.js';

/**
 * Product Controller
 *
 * Express route handlers for the Product Management API.
 * All handlers use the standardized response envelope { success, data, error }
 * and are wrapped with catchAsync for consistent error handling.
 *
 * Exports:
 * - getProducts: GET /products - List products with optional filters
 * - getProductById: GET /products/:id - Get a single product by UUID
 * - createProduct: POST /products - Create a new product
 * - updateProduct: PATCH /products/:id - Partial update of a product
 * - deleteProduct: DELETE /products/:id - Soft-archive a product
 * - restoreProduct: DELETE /products/:id/restore - Restore an archived product
 * - createProductsBulk: POST /products/bulk - Create multiple products atomically
 * - updateProductsBulkStatus: PATCH /products/bulk-status - Update status for multiple products
 *
 * Internal helpers (not exported):
 * - sanitizeProduct / sanitizeProducts: Strip archivedAt from API responses
 * - createResponse: Build standardized API response envelope
 *
 * @module controllers/productController
 */

/**
 * Strips internal fields from product before returning to API consumers.
 * archivedAt is internal state and must not appear in API responses (per CLAUDE.md).
 * @param {Object} product - Product object.
 * @returns {Object} Product without archivedAt field.
 */
function sanitizeProduct(product) {
  const { archivedAt, ...sanitized } = product;
  return sanitized;
}

/**
 * Sanitizes array of products for API response.
 * @param {Object[]} products - Array of product objects.
 * @returns {Object[]} Array of sanitized products.
 */
function sanitizeProducts(products) {
  return products.map(sanitizeProduct);
}

/**
 * PATCH /products/bulk-status - Update status for multiple products.
 * @param {import("express").Request} req - Express request object (body: { ids: string[], status: string }).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON array of updated products.
 * @status 200 - Success, returns array of updated products.
 * @status 400 - Validation error (invalid status, invalid UUIDs, missing fields).
 * @status 404 - One or more products not found or archived (all-or-nothing).
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const updateProductsBulkStatus = catchAsync(async (req, res, next) => {
  const { ids, status } = req.body;
  const products = productModel.updateBulkStatus(ids, status);
  if (!products) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, sanitizeProducts(products)));
});

/**
 * Standardized API response format.
 * @param {boolean} success - Whether the request succeeded.
 * @param {*} [data=null] - Response payload on success.
 * @param {string} [error=null] - Error message on failure.
 * @param {*} [details=null] - Additional error details (e.g., per-item validation errors).
 * @returns {{success: boolean, data: *, error: string, details: *}} Formatted response object.
 */
function createResponse(success, data = null, error = null, details = null) {
  const response = { success, data, error };
  if (details !== null) {
    response.details = details;
  }
  return response;
}

/**
 * GET /products - List products with optional filters.
 * @param {import("express").Request} req - Express request object.
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON array of products.
 * @status 200 - Success, returns array of products (possibly empty).
 * @status 400 - Invalid query parameters (e.g., non-numeric minPrice/maxPrice, invalid category).
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const getProducts = catchAsync(async (req, res, next) => {
  const filters = {
    category: req.query.category,
    status: req.query.status,
    minPrice: req.query.minPrice ? parseFloat(req.query.minPrice) : undefined,
    maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice) : undefined,
    inStock: req.query.inStock === 'true',
    search: req.query.search?.trim()
  };

  const products = productModel.findAll(filters);
  res.json(createResponse(true, sanitizeProducts(products)));
});

/**
 * GET /products/:id - Get a single product by ID.
 * @param {import("express").Request} req - Express request object (params.id required).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON product object.
 * @status 200 - Success, returns product.
 * @status 404 - Product not found or archived.
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const getProductById = catchAsync(async (req, res, next) => {
  const product = productModel.findById(req.params.id);
  if (!product) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, sanitizeProduct(product)));
});

/**
 * POST /products - Create a new product.
 * @param {import("express").Request} req - Express request object (body: name, sku, price, description?, category?, stock?, status?).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON created product.
 * @status 201 - Success, returns created product with id and createdAt.
 * @status 400 - Validation error (missing required fields, invalid price, invalid enum, duplicate SKU).
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const createProduct = catchAsync(async (req, res, next) => {
  const product = productModel.create(req.body);
  res.status(201).json(createResponse(true, sanitizeProduct(product)));
});

/**
 * PATCH /products/:id - Update a product (partial update).
 * @param {import("express").Request} req - Express request object (params.id required, body: allowed fields: name, sku, description, category, price, stock, status).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON updated product.
 * @status 200 - Success, returns updated product (unknown fields stripped, id/createdAt/archivedAt immutable).
 * @status 404 - Product not found or archived.
 * @status 400 - Validation error (invalid price, duplicate SKU, invalid enum).
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const updateProduct = catchAsync(async (req, res, next) => {
  const product = productModel.update(req.params.id, req.body);
  if (!product) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, sanitizeProduct(product)));
});

/**
 * DELETE /products/:id - Soft-archive a product.
 * @param {import("express").Request} req - Express request object (params.id required).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON confirmation message.
 * @status 200 - Success, returns { message: 'Product deleted successfully' }.
 * @status 404 - Product not found or already archived.
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const deleteProduct = catchAsync(async (req, res, next) => {
  const deleted = productModel.delete(req.params.id);
  if (!deleted) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, { message: 'Product deleted successfully' }));
});

/**
 * DELETE /products/:id/restore - Restore a soft-archived product.
 * @param {import("express").Request} req - Express request object (params.id required).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON restored product.
 * @status 200 - Success, returns restored product (archivedAt cleared).
 * @status 404 - Product not found or not archived.
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const restoreProduct = catchAsync(async (req, res, next) => {
  const product = productModel.restore(req.params.id);
  if (!product) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, sanitizeProduct(product)));
});

/**
 * POST /products/bulk - Create multiple products atomically.
 * @param {import("express").Request} req - Express request object (body: { products: ProductInput[] }).
 * @param {import("express").Response} res - Express response object.
 * @param {import("express").NextFunction} next - Express next middleware function.
 * @returns {Promise<void>} Responds with JSON object containing created count and products.
 * @status 201 - Success, returns { created: N, products: [...] }.
 * @status 400 - Batch size exceeds maximum (100) or empty products array.
 * @status 422 - Validation error (invalid product data, duplicate SKU in batch or with existing).
 * @status 500 - Server error (handled by catchAsync/errorHandler).
 */
export const createProductsBulk = catchAsync(async (req, res, next) => {
  try {
    const products = productModel.createBulk(req.body.products);
    const sanitized = sanitizeProducts(products);
    res.status(201).json(createResponse(true, { created: sanitized.length, products: sanitized }));
  } catch (err) {
    // Model throws errors with status and details for bulk validation failures
    if (err.status && err.details) {
      return res.status(err.status).json(createResponse(false, null, err.message, err.details));
    }
    throw err; // Re-throw for errorHandler
  }
});