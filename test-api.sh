#!/bin/bash
BASE_URL="http://localhost:3000"

echo "=== Testing Product Management API ==="
echo ""

echo "1. GET /products (empty)"
curl -s "$BASE_URL/products" | jq .
echo ""

echo "2. POST /products (create)"
curl -s -X POST "$BASE_URL/products" -H "Content-Type: application/json" -d '{"name":"Test Product","sku":"TEST-001","description":"A test product","category":"electronics","price":99.99,"stock":10}' | jq .
echo ""

echo "3. GET /products (list all)"
curl -s "$BASE_URL/products" | jq .
echo ""

echo "4. GET /products/:id"
curl -s "$BASE_URL/products/$(curl -s "$BASE_URL/products" | jq -r '.data[0].id')" | jq .
echo ""

echo "5. PATCH /products/:id"
curl -s -X PATCH "$BASE_URL/products/$(curl -s "$BASE_URL/products" | jq -r '.data[0].id')" -H "Content-Type: application/json" -d '{"price":149.99,"stock":5}' | jq .
echo ""

echo "6. POST /products (duplicate SKU - should fail)"
curl -s -X POST "$BASE_URL/products" -H "Content-Type: application/json" -d '{"name":"Another","sku":"TEST-001"}' | jq .
echo ""

echo "7. POST /products (missing name - should fail)"
curl -s -X POST "$BASE_URL/products" -H "Content-Type: application/json" -d '{"sku":"TEST-002"}' | jq .
echo ""

echo "8. POST /products (negative price - should fail)"
curl -s -X POST "$BASE_URL/products" -H "Content-Type: application/json" -d '{"name":"Test","sku":"TEST-003","price":-10}' | jq .
echo ""

echo "9. POST /products (invalid category - should fail)"
curl -s -X POST "$BASE_URL/products" -H "Content-Type: application/json" -d '{"name":"Test","sku":"TEST-004","category":"invalid"}' | jq .
echo ""

echo "10. DELETE /products/:id"
curl -s -X DELETE "$BASE_URL/products/$(curl -s "$BASE_URL/products" | jq -r '.data[0].id')" | jq .
echo ""

echo "11. GET /products (after delete)"
curl -s "$BASE_URL/products" | jq .
echo ""

echo "=== All tests completed ==="
