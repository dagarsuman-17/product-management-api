export function createResponse(success, data = null, error = null, details = null) {
  const response = { success, data, error };
  if (details !== null) {
    response.details = details;
  }
  return response;
}

/**
 * Determines HTTP status code based on error message content.
 * @param {Error} err - The error to classify.
 * @returns {number} HTTP status code.
 */
export function getStatusCode(err) {
  const msg = err.message || '';

  // Duplicate SKU → 409 Conflict (per OpenAPI spec)
  if (msg.includes('sku must be unique')) {
    return 409;
  }

  // Price precision validation → 422 Unprocessable Entity (per OpenAPI spec)
  if (msg.includes('price must have up to 2 decimal places')) {
    return 422;
  }

  // Other validation errors → 400 Bad Request
  if (err.name === 'ValidationError' || msg.includes('must be') ||
      msg.includes('required') || msg.includes('positive') || msg.includes('decimal')) {
    return 400;
  }

  return 500;
}

export function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json(createResponse(false, null, 'Invalid JSON payload'));
  }

  // Handle bulk validation errors with details array (uses error's status code)
  if (err.status && err.details && Array.isArray(err.details)) {
    return res.status(err.status).json(createResponse(false, null, err.message, err.details));
  }

  const status = getStatusCode(err);
  res.status(status).json(createResponse(false, null, err.message));
}

export function notFoundHandler(req, res) {
  res.status(404).json(createResponse(false, null, 'Route not found'));
}