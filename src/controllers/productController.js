import { productModel } from '../models/product.js';
import { catchAsync } from '../middleware/catchAsync.js';

function createResponse(success, data = null, error = null) {
  return { success, data, error };
}

export const getProducts = catchAsync(async (req, res) => {
  const filters = {
    category: req.query.category,
    status: req.query.status,
    minPrice: req.query.minPrice ? parseFloat(req.query.minPrice) : undefined,
    maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice) : undefined,
    inStock: req.query.inStock === 'true',
    search: req.query.search
  };

  const products = productModel.findAll(filters);
  res.json(createResponse(true, products));
});

export const getProductById = catchAsync(async (req, res) => {
  const product = productModel.findById(req.params.id);
  if (!product) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, product));
});

export const createProduct = catchAsync(async (req, res) => {
  const product = productModel.create(req.body);
  res.status(201).json(createResponse(true, product));
});

export const updateProduct = catchAsync(async (req, res) => {
  const product = productModel.update(req.params.id, req.body);
  if (!product) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, product));
});

export const deleteProduct = catchAsync(async (req, res) => {
  const deleted = productModel.delete(req.params.id);
  if (!deleted) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, { message: 'Product deleted successfully' }));
});

export const restoreProduct = catchAsync(async (req, res) => {
  const product = productModel.restore(req.params.id);
  if (!product) {
    return res.status(404).json(createResponse(false, null, 'Product not found'));
  }
  res.json(createResponse(true, product));
});