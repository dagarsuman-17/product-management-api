import { v4 as uuidv4 } from 'uuid';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

// Primary index: id -> product (O(1) findById)
const productsById = new Map();
// Secondary index: sku -> product (O(1) findBySku)
const productsBySku = new Map();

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
    return Array.from(productsById.values()).filter(p => p.archivedAt === null);
  }

  let result = Array.from(productsById.values()).filter(p => p.archivedAt === null);

  if (filters.category) {
    result = result.filter(p => p.category === filters.category);
  }

  if (filters.status) {
    result = result.filter(p => p.status === filters.status);
  }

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
  return product;
}

/**
 * Clears all products from the in-memory store (for testing).
 * @returns {void}
 */
function resetStore() {
  productsById.clear();
  productsBySku.clear();
}

export const productModel = {
  findAll,
  findById,
  findBySku,
  reset: resetStore,
  create: createProduct,
  update: updateProduct,
  delete: deleteProduct,
  restore: restoreProduct
};
