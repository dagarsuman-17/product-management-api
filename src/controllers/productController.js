import { productModel } from '../models/product.js';

function createResponse(success, data = null, error = null) {
  return { success, data, error };
}

export async function getProducts(req, res, next) {
  try {
    const filters = {
      category: req.query.category,
      status: req.query.status,
      minPrice: req.query.minPrice ? parseFloat(req.query.minPrice) : undefined,
      maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice) : undefined,
      search: req.query.search
    };

    const products = productModel.findAll(filters);
    res.json(createResponse(true, products));
  } catch (err) {
    next(err);
  }
}

export async function getProductById(req, res, next) {
  try {
    const product = productModel.findById(req.params.id);
    if (!product) {
      return res.status(404).json(createResponse(false, null, 'Product not found'));
    }
    res.json(createResponse(true, product));
  } catch (err) {
    next(err);
  }
}

export async function createProduct(req, res, next) {
  try {
    const product = productModel.create(req.body);
    res.status(201).json(createResponse(true, product));
  } catch (err) {
    if (err.message.includes('required') || err.message.includes('unique') ||
        err.message.includes('must be') || err.message.includes('positive')) {
      return res.status(400).json(createResponse(false, null, err.message));
    }
    next(err);
  }
}

export async function updateProduct(req, res, next) {
  try {
    const product = productModel.update(req.params.id, req.body);
    if (!product) {
      return res.status(404).json(createResponse(false, null, 'Product not found'));
    }
    res.json(createResponse(true, product));
  } catch (err) {
    if (err.message.includes('unique') || err.message.includes('must be') ||
        err.message.includes('positive')) {
      return res.status(400).json(createResponse(false, null, err.message));
    }
    next(err);
  }
}

export async function deleteProduct(req, res, next) {
  try {
    const deleted = productModel.delete(req.params.id);
    if (!deleted) {
      return res.status(404).json(createResponse(false, null, 'Product not found'));
    }
    res.json(createResponse(true, { message: 'Product deleted successfully' }));
  } catch (err) {
    next(err);
  }
}