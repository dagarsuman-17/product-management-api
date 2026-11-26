---
name: generate-curl-examples
description: Generate curl command examples for all API endpoints from the OpenAPI spec
tools: [Read, Write, Edit]
---

# Generate cURL Examples Agent

Reads `docs/openapi.yaml` and generates realistic curl command examples for every endpoint, outputting a Markdown code block ready for README.md.

## Instructions

1. **Read the OpenAPI spec** at `docs/openapi.yaml`
2. **Generate curl commands** for all endpoints with:
   - Proper HTTP method and URL (`http://localhost:3000`)
   - Headers (`Content-Type: application/json`, `Accept: application/json`)
   - Realistic request bodies matching the Product schema
   - Query parameters where applicable
3. **Output as a single Markdown code block** with clear section headers
4. **Include all endpoints**:
   - GET /products (with all query filters)
   - POST /products (create single)
   - POST /products/bulk (create multiple)
   - PATCH /products/bulk-status (bulk status update)
   - GET /products/{id} (get by ID)
   - PATCH /products/{id} (partial update)
   - DELETE /products/{id} (soft archive)
   - DELETE /products/{id}/restore (restore)

## Product Schema Reference

Use these fields in request bodies:
- `name` (string, required): Product name
- `sku` (string, required): Unique stock keeping unit
- `description` (string, optional): Product description
- `category` (enum): electronics | clothing | food | books | other
- `price` (number, required): Positive, max 2 decimal places
- `stock` (integer, optional): Non-negative, default 0
- `status` (enum, optional): active | inactive | discontinued, default active

## Output Format

```markdown
# Product Management API — cURL Examples

[All examples with realistic data]
```