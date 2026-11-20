import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as productModel from '../models/product.js';
describe('productModel.delete()', () => {
test('permanently removes the product', () => {
const p = productModel.create({
name: 'Test Product', sku: 'TP-001',
category: 'other', price: 9.99, stock: 10
});
productModel.delete(p.id);
const all = productModel.findAll({});
assert.strictEqual(all.length, 0); // FAILS: archive keeps the record
});
});