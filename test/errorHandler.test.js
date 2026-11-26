import { expect } from 'chai';
import { createResponse, getStatusCode, errorHandler, notFoundHandler } from '../src/middleware/errorHandler.js';

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };
  return res;
}

function mockReq() {
  return {};
}

function mockNext() {
  return () => {};
}

describe('errorHandler middleware', () => {
  describe('createResponse', () => {
    it('returns response without details when details is null', () => {
      const result = createResponse(true, { data: 'test' }, null, null);
      expect(result).to.deep.equal({ success: true, data: { data: 'test' }, error: null });
      expect(result).to.not.have.property('details');
    });

    it('includes details when provided', () => {
      const result = createResponse(false, null, 'error message', [{ index: 0, errors: ['test'] }]);
      expect(result).to.deep.equal({
        success: false,
        data: null,
        error: 'error message',
        details: [{ index: 0, errors: ['test'] }]
      });
    });
  });

  describe('getStatusCode', () => {
    it('returns 409 for duplicate SKU', () => {
      const err = new Error('sku must be unique');
      expect(getStatusCode(err)).to.equal(409);
    });

    it('returns 422 for price precision error', () => {
      const err = new Error('price must have up to 2 decimal places');
      expect(getStatusCode(err)).to.equal(422);
    });

    it('returns 400 for validation errors with "must be"', () => {
      const err = new Error('name must be a non-empty string');
      expect(getStatusCode(err)).to.equal(400);
    });

    it('returns 400 for validation errors with "required"', () => {
      const err = new Error('name is required');
      expect(getStatusCode(err)).to.equal(400);
    });

    it('returns 400 for validation errors with "positive"', () => {
      const err = new Error('price must be a positive number');
      expect(getStatusCode(err)).to.equal(400);
    });

    it('returns 400 for validation errors with "decimal" (not price precision)', () => {
      const err = new Error('value must be a valid decimal number');
      expect(getStatusCode(err)).to.equal(400);
    });

    it('returns 500 for unknown errors', () => {
      const err = new Error('some random error');
      expect(getStatusCode(err)).to.equal(500);
    });

    it('returns 500 for error without message', () => {
      const err = new Error();
      expect(getStatusCode(err)).to.equal(500);
    });
  });

  describe('errorHandler', () => {
    it('handles SyntaxError for invalid JSON', () => {
      const err = new SyntaxError('Invalid JSON');
      err.status = 400;
      err.body = {};
      const req = mockReq();
      const res = mockRes();
      const next = mockNext();

      errorHandler(err, req, res, next);

      expect(res.statusCode).to.equal(400);
      expect(res.body).to.deep.equal({ success: false, data: null, error: 'Invalid JSON payload' });
    });

    it('handles bulk validation errors with details', () => {
      const err = new Error('Validation failed');
      err.status = 422;
      err.details = [{ index: 0, errors: ['name is required'] }];
      const req = mockReq();
      const res = mockRes();
      const next = mockNext();

      errorHandler(err, req, res, next);

      expect(res.statusCode).to.equal(422);
      expect(res.body.success).to.be.false;
      expect(res.body.error).to.equal('Validation failed');
      expect(res.body.details).to.deep.equal([{ index: 0, errors: ['name is required'] }]);
    });

    it('handles duplicate SKU error', () => {
      const err = new Error('sku must be unique');
      const req = mockReq();
      const res = mockRes();
      const next = mockNext();

      errorHandler(err, req, res, next);

      expect(res.statusCode).to.equal(409);
      expect(res.body.error).to.equal('sku must be unique');
    });

    it('handles price precision error', () => {
      const err = new Error('price must have up to 2 decimal places');
      const req = mockReq();
      const res = mockRes();
      const next = mockNext();

      errorHandler(err, req, res, next);

      expect(res.statusCode).to.equal(422);
      expect(res.body.error).to.equal('price must have up to 2 decimal places');
    });

    it('handles generic validation error', () => {
      const err = new Error('name must be a non-empty string');
      const req = mockReq();
      const res = mockRes();
      const next = mockNext();

      errorHandler(err, req, res, next);

      expect(res.statusCode).to.equal(400);
      expect(res.body.error).to.equal('name must be a non-empty string');
    });

    it('handles unknown error as 500', () => {
      const err = new Error('database connection failed');
      const req = mockReq();
      const res = mockRes();
      const next = mockNext();

      errorHandler(err, req, res, next);

      expect(res.statusCode).to.equal(500);
      expect(res.body.error).to.equal('database connection failed');
    });
  });

  describe('notFoundHandler', () => {
    it('returns 404 for unknown routes', () => {
      const req = mockReq();
      const res = mockRes();

      notFoundHandler(req, res);

      expect(res.statusCode).to.equal(404);
      expect(res.body).to.deep.equal({ success: false, data: null, error: 'Route not found' });
    });
  });
});