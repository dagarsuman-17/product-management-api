import { body, query, validationResult } from 'express-validator';

const VALID_CATEGORIES = ['electronics', 'clothing', 'food', 'books', 'other'];
const VALID_STATUSES = ['active', 'inactive', 'discontinued'];

function handleValidationErrors(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const messages = errors.array().map(e => e.msg).join('; ');
    return res.status(400).json({ success: false, data: null, error: messages });
  }
  next();
}

export const validateCreate = [
  body('name')
    .exists().withMessage('name is required')
    .isString().withMessage('name must be a string')
    .notEmpty().withMessage('name must be a non-empty string'),
  body('sku')
    .exists().withMessage('sku is required')
    .isString().withMessage('sku must be a string')
    .notEmpty().withMessage('sku must be a non-empty string'),
  body('description')
    .optional()
    .isString().withMessage('description must be a string'),
  body('category')
    .optional()
    .isIn(VALID_CATEGORIES).withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),
  body('price')
    .exists().withMessage('price is required')
    .isFloat({ gt: 0 }).withMessage('price must be a positive number')
    .custom(value => Number.isInteger(value * 100)).withMessage('price must have up to 2 decimal places'),
  body('stock')
    .optional()
    .isInt({ min: 0 }).withMessage('stock must be a non-negative integer'),
  body('status')
    .optional()
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  handleValidationErrors
];

export const validateUpdate = [
  body('name')
    .optional()
    .isString().withMessage('name must be a string')
    .notEmpty().withMessage('name must be a non-empty string'),
  body('sku')
    .optional()
    .isString().withMessage('sku must be a string')
    .notEmpty().withMessage('sku must be a non-empty string'),
  body('description')
    .optional()
    .isString().withMessage('description must be a string'),
  body('category')
    .optional()
    .isIn(VALID_CATEGORIES).withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),
  body('price')
    .optional()
    .isFloat({ gt: 0 }).withMessage('price must be a positive number')
    .custom(value => Number.isInteger(value * 100)).withMessage('price must have up to 2 decimal places'),
  body('stock')
    .optional()
    .isInt({ min: 0 }).withMessage('stock must be a non-negative integer'),
  body('status')
    .optional()
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  handleValidationErrors
];

export const validateFilters = [
  query('category')
    .optional()
    .isIn(VALID_CATEGORIES).withMessage(`category must be one of: ${VALID_CATEGORIES.join(', ')}`),
  query('status')
    .optional()
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  query('minPrice')
    .optional()
    .isFloat({ gt: 0 }).withMessage('minPrice must be a positive number'),
  query('maxPrice')
    .optional()
    .isFloat({ gt: 0 }).withMessage('maxPrice must be a positive number'),
  query('inStock')
    .optional()
    .isBoolean().withMessage('inStock must be true or false'),
  query('search')
    .optional()
    .isString().withMessage('search must be a string'),
  handleValidationErrors
];

export const validateBulkCreate = [
  body('products')
    .exists().withMessage('products array is required')
    .isArray({ min: 1 }).withMessage('products must be a non-empty array'),
  handleValidationErrors
];

/**
 * Validates bulk status update request body.
 * Checks: ids array exists and is non-empty, all IDs are valid UUIDs, no duplicate IDs,
 * status exists and is a valid enum value.
 * @returns {Array} Express-validator middleware chain.
 */
export const validateBulkStatusUpdate = [
  body('ids')
    .exists().withMessage('ids array is required')
    .isArray({ min: 1 }).withMessage('ids must be a non-empty array')
    .custom(ids => new Set(ids).size === ids.length).withMessage('ids must not contain duplicates'),
  body('ids.*')
    .isUUID().withMessage('each id must be a valid UUID'),
  body('status')
    .exists().withMessage('status is required')
    .isIn(VALID_STATUSES).withMessage(`status must be one of: ${VALID_STATUSES.join(', ')}`),
  handleValidationErrors
];