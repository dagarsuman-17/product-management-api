import { expect } from 'chai';
import { productModel } from '../src/models/product.js';

describe('productModel.create()', () => {
  it('returns a product with all required fields including a uuid id', () => {
    const p = productModel.create({
      name: 'Test Product',
      sku: 'TP-001',
      category: 'electronics',
      price: 99.99,
      stock: 10,
      status: 'active',
      description: 'A test product'
    });
    expect(p).to.have.property('id');
    expect(p.id).to.match(/^[0-9a-f-]{36}$/i);
    expect(p.name).to.equal('Test Product');
    expect(p.sku).to.equal('TP-001');
    expect(p.category).to.equal('electronics');
    expect(p.price).to.equal(99.99);
    expect(p.stock).to.equal(10);
    expect(p.status).to.equal('active');
    expect(p.description).to.equal('A test product');
  });

  it('sets status to "active" and archivedAt to null by default', () => {
    const p = productModel.create({ name: 'Default Test', sku: 'DT-001', price: 10 });
    expect(p.status).to.equal('active');
    expect(p.archivedAt).to.be.null;
  });

  it('throws if name is missing', () => {
    expect(() => productModel.create({ sku: 'X', price: 10 })).to.throw('name is required');
  });

  it('throws if sku is missing', () => {
    expect(() => productModel.create({ name: 'X', price: 10 })).to.throw('sku is required');
  });

  it('throws if price is zero or negative', () => {
    expect(() => productModel.create({ name: 'X', sku: 'P1', price: 0 })).to.throw('price must be a positive number');
    expect(() => productModel.create({ name: 'X', sku: 'P2', price: -5 })).to.throw('price must be a positive number');
  });

  it('throws if a product with the same sku already exists', () => {
    productModel.create({ name: 'First', sku: 'DUP-001', price: 10 });
    expect(() => productModel.create({ name: 'Second', sku: 'DUP-001', price: 20 })).to.throw('sku must be unique');
  });
});

describe('productModel.findAll()', () => {
  it('returns all non-archived products', () => {
    productModel.create({ name: 'P1', sku: 'FA-001', price: 10 });
    productModel.create({ name: 'P2', sku: 'FA-002', price: 20 });
    const all = productModel.findAll({});
    expect(all.length).to.be.at.least(2);
  });

  it('returns only products matching the category', () => {
    productModel.create({ name: 'Elec', sku: 'CAT-001', price: 10, category: 'electronics' });
    productModel.create({ name: 'Cloth', sku: 'CAT-002', price: 10, category: 'clothing' });
    const elec = productModel.findAll({ category: 'electronics' });
    expect(elec.every(p => p.category === 'electronics')).to.be.true;
    expect(elec.length).to.be.at.least(1);
  });

  it('returns products with price within the range (inclusive)', () => {
    productModel.create({ name: 'Low', sku: 'PR-001', price: 5 });
    productModel.create({ name: 'Mid', sku: 'PR-002', price: 50 });
    productModel.create({ name: 'High', sku: 'PR-003', price: 100 });
    const mid = productModel.findAll({ minPrice: 10, maxPrice: 60 });
    expect(mid.every(p => p.price >= 10 && p.price <= 60)).to.be.true;
    expect(mid.some(p => p.price === 50)).to.be.true;
  });

  it('returns only products with stock > 0 when inStock is "true"', () => {
    productModel.create({ name: 'InStock', sku: 'ST-001', price: 10, stock: 5 });
    productModel.create({ name: 'OutStock', sku: 'ST-002', price: 10, stock: 0 });
    const inStock = productModel.findAll({ inStock: true });
    expect(inStock.every(p => p.stock > 0)).to.be.true;
    expect(inStock.some(p => p.sku === 'ST-001')).to.be.true;
  });

  it('returns products whose name or description contains the search term', () => {
    productModel.create({ name: 'Wireless Mouse', sku: 'SE-001', price: 10, description: 'Bluetooth mouse' });
    productModel.create({ name: 'Keyboard', sku: 'SE-002', price: 10, description: 'Mechanical' });
    const results = productModel.findAll({ search: 'mouse' });
    expect(results.length).to.equal(1);
    expect(results[0].name).to.equal('Wireless Mouse');
  });
});

describe('productModel.findById()', () => {
  it('returns the correct product', () => {
    const p = productModel.create({ name: 'FindMe', sku: 'FID-001', price: 10 });
    const found = productModel.findById(p.id);
    expect(found).to.exist;
    expect(found.id).to.equal(p.id);
    expect(found.name).to.equal('FindMe');
  });

  it('returns null for unknown id', () => {
    expect(productModel.findById('non-existent-id')).to.be.null;
  });

  it('returns null for an archived product id', () => {
    const p = productModel.create({ name: 'ArchiveMe', sku: 'AM-001', price: 10 });
    productModel.delete(p.id);
    expect(productModel.findById(p.id)).to.be.null;
  });
});

describe('productModel.findBySku()', () => {
  it('returns the correct product', () => {
    const p = productModel.create({ name: 'SkuFind', sku: 'FSKU-001', price: 10 });
    const found = productModel.findBySku('FSKU-001');
    expect(found).to.exist;
    expect(found.sku).to.equal('FSKU-001');
    expect(found.name).to.equal('SkuFind');
  });

  it('returns null for unknown sku', () => {
    expect(productModel.findBySku('UNKNOWN-SKU')).to.be.null;
  });
});

describe('productModel.update()', () => {
  it('updates only the provided fields', () => {
    const p = productModel.create({ name: 'Original', sku: 'UP-001', price: 10, stock: 5 });
    const updated = productModel.update(p.id, { name: 'Updated', price: 20 });
    expect(updated.name).to.equal('Updated');
    expect(updated.price).to.equal(20);
    expect(updated.sku).to.equal('UP-001');
    expect(updated.stock).to.equal(5);
  });

  it('does not allow overwriting id or createdAt', () => {
    const p = productModel.create({ name: 'Test', sku: 'UP-002', price: 10 });
    const originalId = p.id;
    const originalCreatedAt = p.createdAt;
    const updated = productModel.update(p.id, { id: 'new-id', createdAt: '2020-01-01', name: 'Updated' });
    expect(updated.id).to.equal(originalId);
    expect(updated.createdAt).to.equal(originalCreatedAt);
  });

  it('strips unknown fields from patch', () => {
    const p = productModel.create({ name: 'Test', sku: 'UP-003', price: 10 });
    const updated = productModel.update(p.id, { name: 'Updated', unknownField: 'stripped', another: 123 });
    expect(updated.name).to.equal('Updated');
    expect(updated).to.not.have.property('unknownField');
    expect(updated).to.not.have.property('another');
  });

  it('returns null when updating an archived product', () => {
    const p = productModel.create({ name: 'ArchiveMe', sku: 'UP-004', price: 10 });
    productModel.delete(p.id);
    expect(productModel.update(p.id, { name: 'Updated' })).to.be.null;
  });
});

describe('productModel.delete()', () => {
  it('sets archivedAt (soft archive, record is kept)', () => {
    const p = productModel.create({ name: 'ToDelete', sku: 'DEL-001', price: 10 });
    const result = productModel.delete(p.id);
    expect(result).to.be.true;
  });

  it('archived product excluded from findAll()', () => {
    const p = productModel.create({ name: 'ToDelete2', sku: 'DEL-002', price: 10 });
    productModel.delete(p.id);
    const all = productModel.findAll({});
    expect(all.some(x => x.id === p.id)).to.be.false;
  });
});

describe('productModel.restore()', () => {
  it('clears archivedAt', () => {
    const p = productModel.create({ name: 'ToRestore', sku: 'RES-001', price: 10 });
    productModel.delete(p.id);
    const restored = productModel.restore(p.id);
    expect(restored).to.exist;
    expect(restored.archivedAt).to.be.null;
  });

  it('restored product reappears in findAll()', () => {
    const p = productModel.create({ name: 'ToRestore2', sku: 'RES-002', price: 10 });
    productModel.delete(p.id);
    productModel.restore(p.id);
    const all = productModel.findAll({});
    expect(all.some(x => x.id === p.id)).to.be.true;
  });
});