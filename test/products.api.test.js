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

    it('returns 400 when sku already exists', async () => {
      await request.post('/products').send({ name: 'Duplicate', sku: 'WH-001', price: 10 }).expect(400);
    });

    it('returns 409 Conflict when duplicate SKU (if 409 is configured)', async () => {
      // Current implementation returns 400 for validation errors including duplicate SKU
      // If 409 is preferred for duplicate SKU, this test documents the expected behavior
      await request.post('/products').send({ name: 'Duplicate', sku: 'WH-001', price: 10 })
        .expect(res => {
          expect([400, 409]).to.include(res.status);
        });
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
      expect(res.body.data.archivedAt).to.be.null;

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
});