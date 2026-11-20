import { v4 as uuidv4 } from 'uuid';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

// Primary index: id -> product (O(1) findById)
const productsById = new Map();
// Secondary index: sku -> product (O(1) findBySku)
const productsBySku = new Map();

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

function findById(id) {
  const product = productsById.get(id);
  if (!product || product.archivedAt !== null) {
    return null;
  }
  return product;
}

function findBySku(sku) {
  const product = productsBySku.get(sku);
  if (!product || product.archivedAt !== null) {
    return null;
  }
  return product;
}

const ALLOWED_UPDATE_FIELDS = ['name', 'sku', 'description', 'category', 'price', 'stock', 'status'];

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

function deleteProduct(id) {
  const product = productsById.get(id);
  if (!product || product.archivedAt !== null) {
    return false;
  }
  product.archivedAt = new Date();
  productsById.set(id, product);
  return true;
}

function restoreProduct(id) {
  const product = productsById.get(id);
  if (!product || product.archivedAt === null) {
    return null;
  }
  product.archivedAt = null;
  productsById.set(id, product);
  return product;
}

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