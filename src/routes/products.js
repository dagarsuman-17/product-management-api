import express from 'express';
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

const router = express.Router();

router.get('/', validateFilters, getProducts);
router.get('/:id', getProductById);
router.post('/', validateCreate, createProduct);
router.post('/bulk', validateBulkCreate, createProductsBulk);
router.patch('/bulk-status', validateBulkStatusUpdate, updateProductsBulkStatus);
router.patch('/:id', validateUpdate, updateProduct);
router.delete('/:id', deleteProduct);
router.delete('/:id/restore', restoreProduct);

export default router;