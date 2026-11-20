import { expect } from 'chai';
import { productModel } from '../src/models/product.js';

describe('productModel', () => {
  describe('create()', () => {
    it('creates a product with all fields', () => {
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
      expect(p.name).to.equal('Test Product');
      expect(p.sku).to.equal('TP-001');
      expect(p.category).to.equal('electronics');
      expect(p.price).to.equal(99.99);
      expect(p.stock).to.equal(10);
      expect(p.status).to.equal('active');
      expect(p.description).to.equal('A test product');
      expect(p.archivedAt).to.be.null;
    });

    it('throws on missing required fields', () => {
      expect(() => productModel.create({ sku: 'X', price: 10 })).to.throw('name is required');
      expect(() => productModel.create({ name: 'X', price: 10 })).to.throw('sku is required');
      // Note: model validation doesn't require price (route validator does)
      expect(() => productModel.create({ name: 'X', sku: 'X', price: -10 })).to.throw('price must be a positive number');
    });

    it('throws on duplicate SKU', () => {
      productModel.create({ name: 'A', sku: 'DUP-001', price: 10 });
      expect(() => productModel.create({ name: 'B', sku: 'DUP-001', price: 10 })).to.throw('sku must be unique');
    });
  });

  describe('findAll()', () => {
    it('returns all non-archived products', () => {
      const p1 = productModel.create({ name: 'P1', sku: 'F1-001', price: 10, category: 'electronics' });
      const p2 = productModel.create({ name: 'P2', sku: 'F1-002', price: 20, category: 'clothing' });
      const all = productModel.findAll({});
      expect(all.length).to.be.at.least(2);
    });

    it('filters by category', () => {
      productModel.create({ name: 'Elec', sku: 'CAT-001', price: 10, category: 'electronics' });
      productModel.create({ name: 'Cloth', sku: 'CAT-002', price: 10, category: 'clothing' });
      const elec = productModel.findAll({ category: 'electronics' });
      expect(elec.every(p => p.category === 'electronics')).to.be.true;
    });

    it('filters by minPrice and maxPrice', () => {
      productModel.create({ name: 'Low', sku: 'PR-001', price: 5 });
      productModel.create({ name: 'Mid', sku: 'PR-002', price: 50 });
      productModel.create({ name: 'High', sku: 'PR-003', price: 100 });
      const mid = productModel.findAll({ minPrice: 10, maxPrice: 60 });
      expect(mid.every(p => p.price >= 10 && p.price <= 60)).to.be.true;
    });

    it('filters by inStock', () => {
      productModel.create({ name: 'InStock', sku: 'ST-001', price: 10, stock: 5 });
      productModel.create({ name: 'OutStock', sku: 'ST-002', price: 10, stock: 0 });
      const inStock = productModel.findAll({ inStock: true });
      expect(inStock.every(p => p.stock > 0)).to.be.true;
    });

    it('searches by name and description', () => {
      productModel.create({ name: 'Wireless Mouse', sku: 'SE-001', price: 10, description: 'Bluetooth mouse' });
      productModel.create({ name: 'Keyboard', sku: 'SE-002', price: 10, description: 'Mechanical' });
      const results = productModel.findAll({ search: 'mouse' });
      expect(results.length).to.equal(1);
      expect(results[0].name).to.equal('Wireless Mouse');
    });
  });

  describe('findById()', () => {
    it('returns product by id', () => {
      const p = productModel.create({ name: 'FindMe', sku: 'FID-001', price: 10 });
      const found = productModel.findById(p.id);
      expect(found).to.deep.include({ name: 'FindMe', sku: 'FID-001' });
    });

    it('returns null for non-existent id', () => {
      expect(productModel.findById('non-existent')).to.be.null;
    });

    it('returns null for archived product', () => {
      const p = productModel.create({ name: 'ArchiveMe', sku: 'AM-001', price: 10 });
      productModel.delete(p.id);
      expect(productModel.findById(p.id)).to.be.null;
    });
  });

  describe('update()', () => {
    it('updates product fields', () => {
      const p = productModel.create({ name: 'Original', sku: 'UP-001', price: 10 });
      const updated = productModel.update(p.id, { name: 'Updated', price: 20 });
      expect(updated.name).to.equal('Updated');
      expect(updated.price).to.equal(20);
      expect(updated.sku).to.equal('UP-001'); // unchanged
    });

    it('returns null for non-existent id', () => {
      expect(productModel.update('non-existent', { name: 'X' })).to.be.null;
    });

    it('returns null for archived product', () => {
      const p = productModel.create({ name: 'ArchiveMe', sku: 'UP-002', price: 10 });
      productModel.delete(p.id);
      expect(productModel.update(p.id, { name: 'X' })).to.be.null;
    });
  });

  describe('delete() - soft archive', () => {
    it('archives product (sets archivedAt)', () => {
      const p = productModel.create({ name: 'ToDelete', sku: 'DEL-001', price: 10 });
      const result = productModel.delete(p.id);
      expect(result).to.be.true;
      expect(productModel.findAll({}).find(x => x.id === p.id)).to.be.undefined;
      expect(productModel.findById(p.id)).to.be.null;
    });

    it('returns false for non-existent id', () => {
      expect(productModel.delete('non-existent')).to.be.false;
    });

    it('returns false for already archived product', () => {
      const p = productModel.create({ name: 'ToDelete', sku: 'DEL-002', price: 10 });
      productModel.delete(p.id);
      expect(productModel.delete(p.id)).to.be.false;
    });
  });

  describe('restore()', () => {
    it('restores archived product', () => {
      const p = productModel.create({ name: 'ToRestore', sku: 'RES-001', price: 10 });
      productModel.delete(p.id);
      const restored = productModel.restore(p.id);
      expect(restored).to.not.be.null;
      expect(restored.archivedAt).to.be.null;
      expect(productModel.findById(p.id)).to.deep.include({ name: 'ToRestore' });
    });

    it('returns null for non-existent id', () => {
      expect(productModel.restore('non-existent')).to.be.null;
    });

    it('returns null for non-archived product', () => {
      const p = productModel.create({ name: 'Active', sku: 'RES-002', price: 10 });
      expect(productModel.restore(p.id)).to.be.null;
    });
  });
});