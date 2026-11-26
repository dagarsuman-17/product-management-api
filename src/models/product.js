import { v4 as uuidv4 } from 'uuid';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];
const SKU_REGEX = /^[A-Z0-9-]{3,20}$/;
const MAX_BATCH_SIZE = 100;

// Primary index: id -> product (O(1) findById)
const productsById = new Map();
// Secondary index: sku -> product (O(1) findBySku)
const productsBySku = new Map();
// Index: category -> Set<productId> (O(1) category lookup)
const productsByCategory = new Map();
// Index: status -> Set<productId> (O(1) status lookup)
const productsByStatus = new Map();

/**
 * Validates product data against business rules.
 * @param {Object} data - Product data to validate.
 * @param {boolean} [isUpdate=false] - Whether this is an update (partial) or create (full) validation.
 * @returns {string[]} Array of error messages (empty if valid).
 * @throws Never throws; returns validation errors as strings.
 */
function validateProduct(data, isUpdate = false) {
  const errors = [];

  if (!isUpdate) {
    if (!data.name || typeof data.name !== 'string' || data.name.trim() === '') {
      errors.push('name is required and must be a non-empty string');
    }
    if (!data.sku || typeof data.sku !== 'string' || data.sku.trim() === '') {
      errors.push('sku is required and must be a non-empty string');
    }
  } else {
    if (data.name !== undefined && (typeof data.name !== 'string' || data.name.trim() === '')) {
      errors.push('name must be a non-empty string');
    }
    if (data.sku !== undefined && (typeof data.sku !== 'string' || data.sku.trim() === '')) {
      errors.push('sku must be a non-empty string');
    }
  }

  if (data.sku !== undefined) {
    if (!SKU_REGEX.test(data.sku.trim())) {
      errors.push('sku must match format: uppercase alphanumeric with hyphens, 3-20 characters');
    }
    const existingProduct = productsBySku.get(data.sku);
    // SKU must be unique across all products (including archived for create, excluding self for update)
    if (existingProduct && (!isUpdate || existingProduct.id !== data.id)) {
      errors.push('sku must be unique');
    }
  }

  if (data.category !== undefined && !VALID_CATEGORIES.includes(data.category)) {
    errors.push(`category must be one of: ${VALID_CATEGORIES.join(', ')}`);
  }

  if (data.price !== undefined) {
    if (typeof data.price !== 'number' || data.price <= 0) {
      errors.push('price must be a positive number');
    } else if (!Number.isInteger(data.price * 100)) {
      // Price must have at most 2 decimal places (cents precision)
      errors.push('price must have up to 2 decimal places');
    }
  }

  if (data.stock !== undefined) {
    if (!Number.isInteger(data.stock) || data.stock < 0) {
      errors.push('stock must be a non-negative integer');
    }
  }

  if (data.status !== undefined && !VALID_STATUSES.includes(data.status)) {
    errors.push(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  return errors;
}

/**
 * Creates a new product with a generated UUID.
 * @param {Object} data - Product creation data.
 * @param {string} data.name - Product name (required, non-empty).
 * @param {string} data.sku - Stock Keeping Unit (required, non-empty, unique across all products).
 * @param {string} [data.description=''] - Product description.
 * @param {string} [data.category='other'] - Category: electronics, clothing, food, books, other.
 * @param {number} data.price - Price in dollars (required, positive, max 2 decimal places).
 * @param {number} [data.stock=0] - Stock quantity (non-negative integer).
 * @param {string} [data.status='active'] - Status: active, inactive, discontinued.
 * @returns {Object} The created product with id, createdAt, and archivedAt=null.
 * @throws {Error} If validation fails (e.g., missing required fields, invalid price, duplicate SKU).
 * @throws {Error} "sku must be unique" if a product with the same SKU already exists (including archived).
 */
function createProduct(data) {
  const errors = validateProduct(data);
  if (errors.length > 0) {
    throw new Error(errors.join('; '));
  }

  const product = {
    id: uuidv4(),
    name: data.name.trim(),
    sku: data.sku.trim(),
    description: data.description ? data.description.trim() : '',
    category: data.category || 'other',
    price: data.price,
    stock: data.stock || 0,
    status: data.status || 'active',
    createdAt: new Date(),
    archivedAt: null
  };

  productsById.set(product.id, product);
  productsBySku.set(product.sku, product);

  // Add to category index
  if (!productsByCategory.has(product.category)) {
    productsByCategory.set(product.category, new Set());
  }
  productsByCategory.get(product.category).add(product.id);

  // Add to status index
  if (!productsByStatus.has(product.status)) {
    productsByStatus.set(product.status, new Set());
  }
  productsByStatus.get(product.status).add(product.id);

  return product;
}

/**
 * Returns all non-archived products, optionally filtered.
 * @param {Object} [filters={}] - Query filters.
 * @param {string} [filters.category] - Filter by category (exact match).
 * @param {string} [filters.status] - Filter by status (exact match).
 * @param {number} [filters.minPrice] - Minimum price (inclusive).
 * @param {number} [filters.maxPrice] - Maximum price (inclusive).
 * @param {boolean} [filters.inStock] - If true, only return products with stock > 0.
 * @param {string} [filters.search] - Case-insensitive search on name and description.
 * @returns {Object[]} Array of product objects (archived products excluded).
 */
function findAll(filters = {}) {
  // Early exit: if no filters, return all non-archived directly from values()
  const hasFilters = filters.category || filters.status ||
                     filters.minPrice !== undefined || filters.maxPrice !== undefined ||
                     filters.inStock === true || filters.search;

  if (!hasFilters) {
    return Array.from(productsById.values())
      .filter(p => p.archivedAt === null);
  }

  const hasCategoryFilter = !!filters.category;
  const hasStatusFilter = !!filters.status;

  let candidateIds;

  // Use indexed lookup for category and/or status
  if (hasCategoryFilter && hasStatusFilter) {
    // Intersect both indexes
    const categoryIds = productsByCategory.get(filters.category) || new Set();
    const statusIds = productsByStatus.get(filters.status) || new Set();
    candidateIds = new Set([...categoryIds].filter(id => statusIds.has(id)));
  } else if (hasCategoryFilter) {
    candidateIds = new Set(productsByCategory.get(filters.category) || []);
  } else if (hasStatusFilter) {
    candidateIds = new Set(productsByStatus.get(filters.status) || []);
  } else {
    // No category/status filter, start with all non-archived
    candidateIds = new Set(
      Array.from(productsById.values())
        .filter(p => p.archivedAt === null)
        .map(p => p.id)
    );
  }

  // Convert to products and apply remaining filters
  let result = Array.from(candidateIds)
    .map(id => productsById.get(id))
    .filter(p => p && p.archivedAt === null);

  // Apply remaining filters (same as before)
  if (filters.minPrice !== undefined) {
    result = result.filter(p => p.price >= filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    result = result.filter(p => p.price <= filters.maxPrice);
  }
  if (filters.inStock === true) {
    result = result.filter(p => p.stock > 0);
  }
  if (filters.search) {
    const searchLower = filters.search.toLowerCase();
    result = result.filter(p =>
      p.name.toLowerCase().includes(searchLower) ||
      p.description.toLowerCase().includes(searchLower)
    );
  }

  return result;
}

/**
 * Finds a non-archived product by ID.
 * @param {string} id - Product UUID.
 * @returns {Object|null} Product object if found and not archived; null otherwise.
 * @note Archived products (archivedAt !== null) are excluded from lookups.
 */
function findById(id) {
  const product = productsById.get(id);
  if (!product || product.archivedAt !== null) {
    return null;
  }
  return product;
}

/**
 * Finds a non-archived product by SKU.
 * @param {string} sku - Product SKU.
 * @returns {Object|null} Product object if found and not archived; null otherwise.
 * @note Archived products (archivedAt !== null) are excluded from lookups.
 */
function findBySku(sku) {
  const product = productsBySku.get(sku);
  if (!product || product.archivedAt !== null) {
    return null;
  }
  return product;
}

const ALLOWED_UPDATE_FIELDS = ['name', 'sku', 'description', 'category', 'price', 'stock', 'status'];

/**
 * Updates a product by ID (partial update, PATCH semantics).
 * @param {string} id - Product UUID.
 * @param {Object} patch - Fields to update (unknown fields are stripped).
 * @param {string} [patch.name] - New name (non-empty string).
 * @param {string} [patch.sku] - New SKU (non-empty, unique if changed).
 * @param {string} [patch.description] - New description (empty string allowed).
 * @param {string} [patch.category] - New category (must be valid enum).
 * @param {number} [patch.price] - New price (positive, max 2 decimal places).
 * @param {number} [patch.stock] - New stock (non-negative integer).
 * @param {string} [patch.status] - New status (must be valid enum).
 * @returns {Object|null} Updated product if found and not archived; null if not found or archived.
 * @throws {Error} If validation fails (e.g., invalid price, duplicate SKU, invalid enum).
 * @note SKU change updates the secondary index; archived products cannot be updated.
 * @note Fields id, createdAt, archivedAt are immutable and stripped from patch.
 */
function updateProduct(id, patch) {
  const product = productsById.get(id);
  if (!product || product.archivedAt !== null) {
    return null;
  }

  // Track old values before update for index maintenance
  const oldCategory = product.category;
  const oldStatus = product.status;

  // Allowlist only permitted fields, strip unknown fields
  const allowedPatch = {};
  for (const field of ALLOWED_UPDATE_FIELDS) {
    if (patch[field] !== undefined) {
      allowedPatch[field] = patch[field];
    }
  }

  const errors = validateProduct({ ...allowedPatch, id }, true);
  if (errors.length > 0) {
    throw new Error(errors.join('; '));
  }

  // Handle SKU change: update secondary index
  const oldSku = product.sku;
  const newSku = allowedPatch.sku ? allowedPatch.sku.trim() : oldSku;

  const updatedProduct = {
    ...product,
    ...allowedPatch,
    name: allowedPatch.name ? allowedPatch.name.trim() : product.name,
    sku: newSku,
    description: allowedPatch.description !== undefined ? (allowedPatch.description ? allowedPatch.description.trim() : '') : product.description,
    category: allowedPatch.category !== undefined ? allowedPatch.category : product.category,
    price: allowedPatch.price !== undefined ? allowedPatch.price : product.price,
    stock: allowedPatch.stock !== undefined ? allowedPatch.stock : product.stock,
    status: allowedPatch.status !== undefined ? allowedPatch.status : product.status
  };

  productsById.set(id, updatedProduct);

  // Maintain SKU index if SKU changed
  if (newSku !== oldSku) {
    productsBySku.delete(oldSku);
    productsBySku.set(newSku, updatedProduct);
  }

  // Maintain category index if changed
  if (allowedPatch.category !== undefined && allowedPatch.category !== oldCategory) {
    productsByCategory.get(oldCategory)?.delete(id);
    if (!productsByCategory.has(allowedPatch.category)) {
      productsByCategory.set(allowedPatch.category, new Set());
    }
    productsByCategory.get(allowedPatch.category).add(id);
  }

  // Maintain status index if changed
  if (allowedPatch.status !== undefined && allowedPatch.status !== oldStatus) {
    productsByStatus.get(oldStatus)?.delete(id);
    if (!productsByStatus.has(allowedPatch.status)) {
      productsByStatus.set(allowedPatch.status, new Set());
    }
    productsByStatus.get(allowedPatch.status).add(id);
  }

  return updatedProduct;
}

/**
 * Soft-archives a product by setting archivedAt timestamp.
 * @param {string} id - Product UUID.
 * @returns {boolean} True if product was archived; false if not found or already archived.
 * @note This is a soft delete - the record is kept but excluded from findAll, findById, findBySku.
 * @note Archived products can be restored with restoreProduct().
 */
function deleteProduct(id) {
  const product = productsById.get(id);
  if (!product || product.archivedAt !== null) {
    return false;
  }
  product.archivedAt = new Date();
  productsById.set(id, product);

  // Remove from category and status indexes
  productsByCategory.get(product.category)?.delete(id);
  productsByStatus.get(product.status)?.delete(id);

  return true;
}

/**
 * Restores a soft-archived product by clearing archivedAt.
 * @param {string} id - Product UUID.
 * @returns {Object|null} Restored product if found and was archived; null if not found or not archived.
 * @note Restored products reappear in findAll, findById, findBySku.
 */
function restoreProduct(id) {
  const product = productsById.get(id);
  if (!product || product.archivedAt === null) {
    return null;
  }
  product.archivedAt = null;
  productsById.set(id, product);

  // Add back to category and status indexes
  if (!productsByCategory.has(product.category)) {
    productsByCategory.set(product.category, new Set());
  }
  productsByCategory.get(product.category).add(id);

  if (!productsByStatus.has(product.status)) {
    productsByStatus.set(product.status, new Set());
  }
  productsByStatus.get(product.status).add(id);

  return product;
}

/**
 * Clears all products from the in-memory store (for testing).
 * @returns {void}
 */
function resetStore() {
  productsById.clear();
  productsBySku.clear();
  productsByCategory.clear();
  productsByStatus.clear();
}

/**
 * Validates an array of product creation data for bulk create.
 * Checks each product individually, plus intra-batch SKU uniqueness.
 * For bulk create: name, sku, category, price, stock are required.
 * @param {Object[]} products - Array of product creation data.
 * @returns {{ valid: Object[], errors: { index: number, errors: string[] }[] }} Valid products and per-index errors.
 */
function validateProductsArray(products) {
  const valid = [];
  const errors = [];
  const seenSkus = new Set();

  for (let i = 0; i < products.length; i++) {
    const product = products[i];
    const productErrors = validateProduct(product);

    // For bulk create, category and stock are required (not optional like single create)
    if (product.category === undefined) {
      productErrors.push('category is required');
    }
    if (product.stock === undefined) {
      productErrors.push('stock is required');
    }

    // Check for intra-batch SKU duplicates
    if (product.sku) {
      const sku = product.sku.trim();
      if (seenSkus.has(sku)) {
        productErrors.push('sku must be unique within batch');
      } else {
        seenSkus.add(sku);
      }
    }

    if (productErrors.length > 0) {
      errors.push({ index: i, errors: productErrors });
    } else {
      valid.push({ ...product, sku: product.sku?.trim() });
    }
  }

  return { valid, errors };
}

/**
 * Creates multiple products atomically (all-or-nothing).
 * Validates entire batch first, then commits all to indexes.
 * @param {Object[]} productsData - Array of product creation data.
 * @returns {Object[]} Array of created products with ids and createdAt.
 * @throws {Error} If any product is invalid or SKU conflicts with existing store, with aggregated error message.
 * @throws {Object} ValidationError with details array for HTTP 422 response.
 */
function createBulk(productsData) {
  if (!Array.isArray(productsData) || productsData.length === 0) {
    const error = new Error('products must be a non-empty array');
    error.status = 400;
    error.details = [{ index: null, errors: ['products must be a non-empty array'] }];
    throw error;
  }

  if (productsData.length > MAX_BATCH_SIZE) {
    const error = new Error(`batch size exceeds maximum of ${MAX_BATCH_SIZE} products`);
    error.status = 400;
    error.details = [{ index: null, errors: [`batch size exceeds maximum of ${MAX_BATCH_SIZE} products`] }];
    throw error;
  }

  // Validate all products first
  const { valid, errors } = validateProductsArray(productsData);

  // Check for SKU conflicts with existing store
  for (const product of valid) {
    if (productsBySku.has(product.sku)) {
      errors.push({
        index: productsData.findIndex(p => p.sku === product.sku),
        errors: ['sku must be unique']
      });
    }
  }

  if (errors.length > 0) {
    const error = new Error('Validation failed for one or more products');
    error.status = 422;
    error.details = errors;
    throw error;
  }

  // All valid - commit atomically
  const created = [];
  const now = new Date();

  for (const data of valid) {
    const product = {
      id: uuidv4(),
      name: data.name.trim(),
      sku: data.sku,
      description: data.description ? data.description.trim() : '',
      category: data.category,
      price: data.price,
      stock: data.stock,
      status: data.status || 'active',
      createdAt: now,
      archivedAt: null
    };

    productsById.set(product.id, product);
    productsBySku.set(product.sku, product);

    // Category index
    if (!productsByCategory.has(product.category)) {
      productsByCategory.set(product.category, new Set());
    }
    productsByCategory.get(product.category).add(product.id);

    // Status index
    if (!productsByStatus.has(product.status)) {
      productsByStatus.set(product.status, new Set());
    }
    productsByStatus.get(product.status).add(product.id);

    created.push(product);
  }

  return created;
}

/**
 * Updates status for multiple products atomically (all-or-nothing).
 * Validates all IDs exist and are not archived before updating any.
 * @param {string[]} ids - Array of product UUIDs.
 * @param {string} status - New status (active, inactive, discontinued).
 * @returns {Object[]|null} Array of updated products if all found and not archived; null if any not found or archived.
 * @throws {Error} If validation fails (invalid status, empty ids array).
 */
function updateProductsBulkStatus(ids, status) {
  // Validate inputs - throw for validation failures
  if (!VALID_STATUSES.includes(status)) {
    const err = new Error(`status must be one of: ${VALID_STATUSES.join(', ')}`);
    err.status = 400;
    throw err;
  }

  if (!Array.isArray(ids) || ids.length === 0) {
    const err = new Error('ids must be a non-empty array');
    err.status = 400;
    throw err;
  }

  // First pass: verify all products exist and are not archived
  const products = [];
  for (const id of ids) {
    const product = productsById.get(id);
    if (!product || product.archivedAt !== null) {
      return null; // All-or-nothing: any missing/archived = reject entire batch
    }
    products.push(product);
  }

  // Second pass: update all products
  const updatedProducts = [];
  for (const product of products) {
    const oldStatus = product.status;

    const updatedProduct = {
      ...product,
      status
    };

    productsById.set(product.id, updatedProduct);

    // Maintain status index
    if (status !== oldStatus) {
      productsByStatus.get(oldStatus)?.delete(product.id);
      if (!productsByStatus.has(status)) {
        productsByStatus.set(status, new Set());
      }
      productsByStatus.get(status).add(product.id);
    }

    updatedProducts.push(updatedProduct);
  }

  return updatedProducts;
}

export const productModel = {
  findAll,
  findById,
  findBySku,
  reset: resetStore,
  clearAll: resetStore,
  create: createProduct,
  createBulk,
  validateProductsArray,
  update: updateProduct,
  updateBulkStatus: updateProductsBulkStatus,
  delete: deleteProduct,
  restore: restoreProduct
};
