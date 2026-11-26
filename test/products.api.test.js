import { expect } from 'chai';
import supertest from 'supertest';
import { createApp } from '../src/app.js';
import { productModel } from '../src/models/product.js';

let app;
let request;

async function seedProducts() {
  const products = [
    {
      name: 'Wireless Headphones',
      sku: 'WH-001',
      description: 'Premium wireless headphones with noise cancellation',
      category: 'electronics',
      price: 199.99,
      stock: 50,
      status: 'active'
    },
    {
      name: 'Cotton T-Shirt',
      sku: 'CT-001',
      description: 'Comfortable cotton t-shirt',
      category: 'clothing',
      price: 29.99,
      stock: 0,
      status: 'active'
    },
    {
      name: 'Programming Book',
      sku: 'PB-001',
      description: 'Learn JavaScript programming',
      category: 'books',
      price: 49.99,
      stock: 25,
      status: 'active'
    },
    {
      name: 'USB Cable',
      sku: 'UC-001',
      description: 'Fast charging USB-C cable',
      category: 'electronics',
      price: 12.99,
      stock: 100,
      status: 'active'
    }
  ];

  for (const product of products) {
    const res = await request
      .post('/products')
      .send(product)
      .expect(201);
  }
}

async function cleanup() {
  productModel.reset();
}

describe('Products API Integration Tests', () => {
  beforeEach(async () => {
    app = createApp();
    request = supertest(app);
    await cleanup();
    await seedProducts();
  });

  after(async () => {
    await cleanup();
  });

  describe('GET /products', () => {
    it('returns 200 and an array', async () => {
      const res = await request.get('/products').expect(200);
      expect(res.body.data).to.be.an('array');
    });

    it('returns only non-archived products', async () => {
      const allBefore = await request.get('/products').expect(200);
      const firstId = allBefore.body.data[0].id;

      await request.delete(`/products/${firstId}`).expect(200);

      const allAfter = await request.get('/products').expect(200);
      const found = allAfter.body.data.find(p => p.id === firstId);
      expect(found).to.be.undefined;
    });

    it('?category=electronics returns only matching products', async () => {
      const res = await request.get('/products').query({ category: 'electronics' }).expect(200);

      expect(res.body.data.every(p => p.category === 'electronics')).to.be.true;
      expect(res.body.data.length).to.be.at.least(2);
    });

    it('?minPrice and ?maxPrice filter correctly', async () => {
      const res = await request.get('/products').query({ minPrice: 20, maxPrice: 60 }).expect(200);

      expect(res.body.data.every(p => p.price >= 20 && p.price <= 60)).to.be.true;
      expect(res.body.data.some(p => p.sku === 'CT-001')).to.be.true;
      expect(res.body.data.some(p => p.sku === 'PB-001')).to.be.true;
    });

    it('?inStock=true returns products with stock > 0', async () => {
      const res = await request.get('/products').query({ inStock: 'true' }).expect(200);

      expect(res.body.data.every(p => p.stock > 0)).to.be.true;
      expect(res.body.data.some(p => p.sku === 'CT-001')).to.be.false;
    });

    it('?search=<term> matches on name and description', async () => {
      const res = await request.get('/products').query({ search: 'wireless' }).expect(200);

      expect(res.body.data.length).to.equal(1);
      expect(res.body.data[0].sku).to.equal('WH-001');
    });

    it('?search=<term> matches on description', async () => {
      const res = await request.get('/products').query({ search: 'javascript' }).expect(200);

      expect(res.body.data.length).to.equal(1);
      expect(res.body.data[0].sku).to.equal('PB-001');
    });

    it('returns 400 for non-numeric minPrice', async () => {
      await request.get('/products').query({ minPrice: 'abc' }).expect(400);
    });

    it('returns 400 for invalid category enum', async () => {
      await request.get('/products').query({ category: 'unknown' }).expect(400);
    });
  });

  describe('GET /products/:id', () => {
    it('returns 200 with the correct product', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      const res = await request.get(`/products/${targetId}`).expect(200);

      expect(res.body.data.id).to.equal(targetId);
      expect(res.body.data.name).to.exist;
    });

    it('returns 404 for an unknown id', async () => {
      await request.get('/products/00000000-0000-0000-0000-000000000000').expect(404);
    });

    it('returns 404 for an archived product id', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      await request.delete(`/products/${targetId}`).expect(200);
      await request.get(`/products/${targetId}`).expect(404);
    });
  });

  describe('POST /products', () => {
    it('returns 201 with the created product including id and createdAt', async () => {
      const newProduct = {
        name: 'New Product',
        sku: 'NP-001',
        description: 'A new product',
        category: 'electronics',
        price: 79.95,  // Use price that passes 2-decimal validation
        stock: 10
      };

      const res = await request.post('/products').send(newProduct).expect(201);

      expect(res.body.data).to.have.property('id');
      expect(res.body.data).to.have.property('createdAt');
      expect(res.body.data.name).to.equal('New Product');
      expect(res.body.data.sku).to.equal('NP-001');
    });

    it('returns 400 when name is missing', async () => {
      await request.post('/products').send({ sku: 'TEST-001', price: 10 }).expect(400);
    });

    it('returns 400 when price is negative', async () => {
      await request.post('/products').send({ name: 'Test', sku: 'TEST-002', price: -5 }).expect(400);
    });

    it('returns 409 Conflict when sku already exists', async () => {
      await request.post('/products').send({ name: 'Duplicate', sku: 'WH-001', price: 10 }).expect(409);
    });

    it('returns 409 Conflict when duplicate SKU', async () => {
      await request.post('/products').send({ name: 'Duplicate', sku: 'WH-001', price: 10 })
        .expect(409);
    });

    it('rejects price = 0 (must be positive)', async () => {
      await request.post('/products').send({ name: 'Zero Price', sku: 'ZP-001', price: 0 }).expect(400);
    });

    it('accepts stock = 0 (out of stock is valid)', async () => {
      const res = await request.post('/products').send({ name: 'Out of Stock', sku: 'OS-001', price: 10, stock: 0 }).expect(201);
      expect(res.body.data.stock).to.equal(0);
    });
  });

  describe('PATCH /products/:id', () => {
    it('returns 200 with only the patched fields changed', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;
      const originalSku = all.body.data[0].sku;
      const originalCreatedAt = all.body.data[0].createdAt;

      const res = await request.patch(`/products/${targetId}`).send({ price: 149.99, stock: 5 }).expect(200);

      expect(res.body.data.price).to.equal(149.99);
      expect(res.body.data.stock).to.equal(5);
      expect(res.body.data.sku).to.equal(originalSku);
      expect(res.body.data.createdAt).to.equal(originalCreatedAt);
    });

    it('returns 404 for an unknown id', async () => {
      await request.patch('/products/00000000-0000-0000-0000-000000000000').send({ price: 10 }).expect(404);
    });

    it('returns 200 when the body is empty (no-op update)', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      const res = await request.patch(`/products/${targetId}`).send({}).expect(200);
      expect(res.body.data.id).to.equal(targetId);
    });

    it('allows updating sku (model accepts sku change)', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      const res = await request.patch(`/products/${targetId}`).send({ sku: 'NEW-SKU-001' }).expect(200);

      expect(res.body.data.sku).to.equal('NEW-SKU-001');
    });

    it('does not allow updating id', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      const res = await request.patch(`/products/${targetId}`).send({ id: 'new-id-123' }).expect(200);

      expect(res.body.data.id).to.equal(targetId);
    });

    it('strips unknown fields from PATCH body', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;
      const originalName = all.body.data[0].name;

      const res = await request.patch(`/products/${targetId}`).send({
        price: 88.88,
        unknownField: 'should-be-stripped',
        anotherUnknown: 123
      }).expect(200);

      expect(res.body.data.price).to.equal(88.88);
      expect(res.body.data.name).to.equal(originalName);
      expect(res.body.data).to.not.have.property('unknownField');
      expect(res.body.data).to.not.have.property('anotherUnknown');
    });

    it('returns 404 when PATCH on an archived product', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      await request.delete(`/products/${targetId}`).expect(200);
      await request.patch(`/products/${targetId}`).send({ price: 10 }).expect(404);
    });
  });

  describe('DELETE /products/:id', () => {
    it('returns 200', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      await request.delete(`/products/${targetId}`).expect(200);
    });

    it('subsequent GET /products/:id returns 404', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      await request.delete(`/products/${targetId}`).expect(200);
      await request.get(`/products/${targetId}`).expect(404);
    });
  });

  describe('DELETE /products/:id/restore', () => {
    it('returns 200 and product reappears in GET /products', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      await request.delete(`/products/${targetId}`).expect(200);

      let allAfter = await request.get('/products').expect(200);
      expect(allAfter.body.data.some(p => p.id === targetId)).to.be.false;

      const res = await request.delete(`/products/${targetId}/restore`).expect(200);

      expect(res.body.data.id).to.equal(targetId);
      expect(res.body.data.archivedAt).to.be.undefined;

      allAfter = await request.get('/products').expect(200);
      expect(allAfter.body.data.some(p => p.id === targetId)).to.be.true;
    });

    it('returns 404 when restoring a product that was never archived', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      // Product is active, not archived
      await request.delete(`/products/${targetId}/restore`).expect(404);
    });
  });

  describe('Concurrency', () => {
    it('Two concurrent POSTs with same SKU -- only one succeeds', async () => {
      const product = {
        name: 'Concurrent Test',
        sku: 'CONCURRENT-001',
        price: 50,
        stock: 10
      };

      const [res1, res2] = await Promise.all([
        request.post('/products').send(product),
        request.post('/products').send(product)
      ]);

      const successCount = [res1, res2].filter(r => r.status === 201).length;
      const conflictCount = [res1, res2].filter(r => r.status === 400 || r.status === 409).length;

      expect(successCount).to.equal(1);
      expect(conflictCount).to.equal(1);
    });
  });

  describe('POST /products/bulk', () => {
    beforeEach(async () => {
      await cleanup();
    });

    it('returns 201 with object containing created count and products array on success', async () => {
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Bulk 1', sku: 'BULK-001', price: 10.00, category: 'electronics', stock: 5 },
          { name: 'Bulk 2', sku: 'BULK-002', price: 20.00, category: 'clothing', stock: 10 }
        ]
      }).expect(201);

      expect(res.body.data).to.have.property('created', 2);
      expect(res.body.data.products).to.be.an('array').with.lengthOf(2);
      expect(res.body.data.products[0]).to.have.property('id');
      expect(res.body.data.products[0]).to.have.property('createdAt');
      expect(res.body.data.products[0].name).to.equal('Bulk 1');
      expect(res.body.data.products[0].sku).to.equal('BULK-001');
      expect(res.body.data.products[1].name).to.equal('Bulk 2');
      expect(res.body.data.products[1].sku).to.equal('BULK-002');
    });

    it('returns 400 when products array is missing', async () => {
      await request.post('/products/bulk').send({}).expect(400);
    });

    it('returns 400 when products array is empty', async () => {
      await request.post('/products/bulk').send({ products: [] }).expect(400);
    });

    it('returns 422 and rejects entire batch when one product is invalid', async () => {
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Valid', sku: 'BULK-003', price: 10.00, category: 'electronics', stock: 5 },
          { sku: 'BULK-004', price: 20.00, category: 'electronics', stock: 10 } // missing name
        ]
      }).expect(422);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.include('Validation failed');
      expect(res.body.details).to.be.an('array');
      expect(res.body.details.some(d => d.errors.some(e => e.includes('name is required')))).to.be.true;
    });

    it('rejects entire batch on duplicate SKU within batch', async () => {
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Bulk 1', sku: 'BULK-005', price: 10.00, category: 'electronics', stock: 5 },
          { name: 'Bulk 2', sku: 'BULK-005', price: 20.00, category: 'electronics', stock: 10 } // duplicate SKU in batch
        ]
      }).expect(422);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.include('Validation failed');
      expect(res.body.details).to.be.an('array');
      expect(res.body.details.some(d => d.errors.some(e => e.includes('sku must be unique within batch')))).to.be.true;
    });

    it('rejects entire batch on SKU conflict with existing product', async () => {
      // First create a product
      await request.post('/products').send({ name: 'Existing', sku: 'EXIST-001', price: 10 }).expect(201);

      // Try bulk create with conflicting SKU
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Bulk 1', sku: 'BULK-006', price: 10.00, category: 'electronics', stock: 5 },
          { name: 'Bulk 2', sku: 'EXIST-001', price: 20.00, category: 'electronics', stock: 10 } // conflicts with existing
        ]
      }).expect(422);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.include('Validation failed');
      expect(res.body.details).to.be.an('array');
      expect(res.body.details.some(d => d.errors.some(e => e.includes('sku must be unique')))).to.be.true;
    });

    it('atomic rollback: no products created when batch has an error', async () => {
      // Verify initial count
      const before = await request.get('/products').expect(200);
      const initialCount = before.body.data.length;

      // Attempt bulk with one invalid product
      await request.post('/products/bulk').send({
        products: [
          { name: 'Valid 1', sku: 'BULK-007', price: 10.00, category: 'electronics', stock: 5 },
          { name: 'Valid 2', sku: 'BULK-008', price: 20.00, category: 'electronics', stock: 10 },
          { sku: 'BULK-009', price: 30.00, category: 'electronics', stock: 15 } // invalid - missing name
        ]
      }).expect(422);

      // Verify no products were created
      const after = await request.get('/products').expect(200);
      expect(after.body.data.length).to.equal(initialCount);
    });

    it('strips unknown fields from each product in batch', async () => {
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Bulk', sku: 'BULK-010', price: 10.00, category: 'electronics', stock: 5, unknownField: 'should-be-stripped' }
        ]
      }).expect(201);

      expect(res.body.data.products[0]).to.not.have.property('unknownField');
    });

    it('returns 422 for invalid price in batch', async () => {
      await request.post('/products/bulk').send({
        products: [
          { name: 'Valid', sku: 'BULK-011', price: 10.00, category: 'electronics', stock: 5 },
          { name: 'Invalid Price', sku: 'BULK-012', price: -5, category: 'electronics', stock: 10 } // negative price
        ]
      }).expect(422);
    });

    it('returns 422 for invalid category enum in batch', async () => {
      await request.post('/products/bulk').send({
        products: [
          { name: 'Bulk', sku: 'BULK-013', price: 10.00, category: 'invalid-category', stock: 5 }
        ]
      }).expect(422);
    });

    it('returns 422 for invalid status enum in batch', async () => {
      await request.post('/products/bulk').send({
        products: [
          { name: 'Bulk', sku: 'BULK-014', price: 10.00, category: 'electronics', stock: 5, status: 'invalid-status' }
        ]
      }).expect(422);
    });

    it('creates products with default values when optional fields omitted', async () => {
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Minimal', sku: 'BULK-015', price: 15.00, category: 'electronics', stock: 0 }
        ]
      }).expect(201);

      expect(res.body.data.products[0].description).to.equal('');
      expect(res.body.data.products[0].category).to.equal('electronics');
      expect(res.body.data.products[0].stock).to.equal(0);
      expect(res.body.data.products[0].status).to.equal('active');
    });

    it('returns 400 when batch exceeds 100 items', async () => {
      const products = Array.from({ length: 101 }, (_, i) => ({
        name: `Product ${i + 1}`,
        sku: `BULK-${String(i + 1).padStart(3, '0')}`,
        price: 10.00,
        category: 'electronics',
        stock: 5
      }));

      const res = await request.post('/products/bulk').send({ products }).expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.include('batch size exceeds maximum of 100 products');
    });
  });

  describe('PATCH /products/bulk-status', () => {
    beforeEach(async () => {
      await cleanup();
      await seedProducts();
    });

    it('returns 200 with array of updated products on success', async () => {
      const all = await request.get('/products').expect(200);
      const ids = all.body.data.slice(0, 2).map(p => p.id);

      const res = await request.patch('/products/bulk-status').send({
        ids,
        status: 'inactive'
      }).expect(200);

      expect(res.body.data).to.be.an('array').with.lengthOf(2);
      expect(res.body.data[0].status).to.equal('inactive');
      expect(res.body.data[1].status).to.equal('inactive');
      expect(res.body.data[0].id).to.equal(ids[0]);
      expect(res.body.data[1].id).to.equal(ids[1]);
    });

    it('returns 400 when ids array is missing', async () => {
      await request.patch('/products/bulk-status').send({ status: 'inactive' }).expect(400);
    });

    it('returns 400 when ids array is empty', async () => {
      await request.patch('/products/bulk-status').send({ ids: [], status: 'inactive' }).expect(400);
    });

    it('returns 400 when status is missing', async () => {
      const all = await request.get('/products').expect(200);
      const ids = all.body.data.slice(0, 2).map(p => p.id);

      await request.patch('/products/bulk-status').send({ ids }).expect(400);
    });

    it('returns 400 when status is invalid', async () => {
      const all = await request.get('/products').expect(200);
      const ids = all.body.data.slice(0, 2).map(p => p.id);

      await request.patch('/products/bulk-status').send({ ids, status: 'invalid' }).expect(400);
    });

    it('returns 400 when an id is not a valid UUID', async () => {
      await request.patch('/products/bulk-status').send({
        ids: ['not-a-uuid', '550e8400-e29b-41d4-a716-446655440000'],
        status: 'inactive'
      }).expect(400);
    });

    it('returns 404 when one product does not exist', async () => {
      const all = await request.get('/products').expect(200);
      const ids = [all.body.data[0].id, '00000000-0000-0000-0000-000000000000'];

      const res = await request.patch('/products/bulk-status').send({
        ids,
        status: 'inactive'
      }).expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.equal('Product not found');
    });

    it('returns 404 when one product is archived', async () => {
      const all = await request.get('/products').expect(200);
      const targetId = all.body.data[0].id;

      await request.delete(`/products/${targetId}`).expect(200);

      const ids = [targetId, all.body.data[1].id];

      const res = await request.patch('/products/bulk-status').send({
        ids,
        status: 'inactive'
      }).expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.equal('Product not found');
    });

    it('all-or-nothing: no products updated when one is not found', async () => {
      const all = await request.get('/products').expect(200);
      const validId = all.body.data[0].id;
      const invalidId = '00000000-0000-0000-0000-000000000000';

      await request.patch('/products/bulk-status').send({
        ids: [validId, invalidId],
        status: 'inactive'
      }).expect(404);

      // Verify the valid product was not updated
      const check = await request.get(`/products/${validId}`).expect(200);
      expect(check.body.data.status).to.equal('active');
    });

    it('all-or-nothing: no products updated when one is archived', async () => {
      const all = await request.get('/products').expect(200);
      const validId = all.body.data[1].id;
      const archivedId = all.body.data[0].id;

      await request.delete(`/products/${archivedId}`).expect(200);

      await request.patch('/products/bulk-status').send({
        ids: [validId, archivedId],
        status: 'inactive'
      }).expect(404);

      // Verify the valid product was not updated
      const check = await request.get(`/products/${validId}`).expect(200);
      expect(check.body.data.status).to.equal('active');
    });

    it('updates status to active', async () => {
      const all = await request.get('/products').expect(200);
      const ids = all.body.data.slice(0, 2).map(p => p.id);

      // First set them to inactive
      await request.patch('/products/bulk-status').send({ ids, status: 'inactive' }).expect(200);

      // Then set them back to active
      const res = await request.patch('/products/bulk-status').send({ ids, status: 'active' }).expect(200);

      expect(res.body.data[0].status).to.equal('active');
      expect(res.body.data[1].status).to.equal('active');
    });

    it('updates status to discontinued', async () => {
      const all = await request.get('/products').expect(200);
      const ids = all.body.data.slice(0, 2).map(p => p.id);

      const res = await request.patch('/products/bulk-status').send({ ids, status: 'discontinued' }).expect(200);

      expect(res.body.data[0].status).to.equal('discontinued');
      expect(res.body.data[1].status).to.equal('discontinued');
    });

    it('maintains status index after bulk update', async () => {
      const all = await request.get('/products').expect(200);
      const ids = all.body.data.slice(0, 2).map(p => p.id);

      await request.patch('/products/bulk-status').send({ ids, status: 'inactive' }).expect(200);

      // Filter by inactive status
      const inactive = await request.get('/products').query({ status: 'inactive' }).expect(200);
      expect(inactive.body.data.length).to.be.at.least(2);

      // Filter by active status - should not include updated products
      const active = await request.get('/products').query({ status: 'active' }).expect(200);
      const updatedIds = inactive.body.data.map(p => p.id);
      expect(active.body.data.some(p => updatedIds.includes(p.id))).to.be.false;
    });
  });

  describe('Error Handling', () => {
    it('returns 400 for invalid JSON payload', async () => {
      const res = await request
        .post('/products')
        .set('Content-Type', 'application/json')
        .send('{ invalid json')
        .expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.equal('Invalid JSON payload');
    });

    it('returns 422 for price with more than 2 decimal places', async () => {
      const res = await request.post('/products').send({
        name: 'Test Product',
        sku: 'TEST-001',
        price: 10.123, // 3 decimal places
        category: 'electronics',
        stock: 5
      }).expect(422);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.include('price must have up to 2 decimal places');
    });

    it('returns 404 for unknown route', async () => {
      const res = await request.get('/unknown-route').expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.equal('Route not found');
    });

    it('returns 422 with details for bulk validation error', async () => {
      const res = await request.post('/products/bulk').send({
        products: [
          { name: 'Valid', sku: 'BULK-ERR-001', price: 10.00, category: 'electronics', stock: 5 },
          { name: 'Invalid Price', sku: 'BULK-ERR-002', price: -5, category: 'electronics', stock: 10 }
        ]
      }).expect(422);

      expect(res.body.success).to.be.false;
      expect(res.body.error).to.include('Validation failed');
      expect(res.body.details).to.be.an('array');
      expect(res.body.details.length).to.be.greaterThan(0);
      expect(res.body.details[0].errors).to.be.an('array');
    });
  });
});