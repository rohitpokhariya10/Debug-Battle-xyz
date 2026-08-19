# NOVA GOODS — Debug Battle 7

Full-stack e-commerce application with an Express/MongoDB API and a React/Vite storefront. The API contract is published as OpenAPI, documented with Scalar, and used to generate the frontend Axios client.

## Stack

- Backend: Node.js, Express, TypeScript, MongoDB/Mongoose
- Frontend: React, Vite, TypeScript, Redux Toolkit, Tailwind CSS
- API contract: OpenAPI 3.1, Scalar, `openapi-typescript-codegen`

## Setup

Install dependencies separately:

```bash
cd server && npm install
cd ../client && npm install
```

Create `server/.env` from `server/.env.example` and provide real values:

```env
PORT=5000
CLIENT_ORIGIN=http://localhost:3000
API_BASE_URL=http://localhost:5000
MONGO_URI=<mongodb-connection-string>
ACCESS_TOKEN_SECRET=<access-token-secret>
ACCESS_TOKEN_EXPIRES_IN=15m
REFRESH_TOKEN_SECRET=<refresh-token-secret>
REFRESH_TOKEN_EXPIRES_IN=30d
```

Optional client settings belong in `client/.env` (see `client/.env.example`). By default Vite runs on `http://localhost:3000` and proxies `/api` to `http://localhost:5000`.

Run the API and frontend in separate terminals:

```bash
cd server && npm run dev
cd client && npm run dev
```

Scalar docs: `http://localhost:5000/docs`  
OpenAPI JSON: `http://localhost:5000/openapi.json`

## OpenAPI client

Generate the contract and client from the server:

```bash
cd server && npm run generate
```

Generated models/services live in `client/src/api/generated`. Application API wrappers, hooks, and `client/src/setupApi.ts` stay outside that directory. `setupApi.ts` configures the generated client and owns the Axios bearer-token, refresh, retry, single-refresh queue, and logout-on-failed-refresh behavior, so generation never overwrites it.

## Features

- Product catalogue, filters, search, product details, and admin product management
- Register, login, token refresh, logout, and persisted profiles
- Authenticated cart with add, update, remove, and checkout
- Order placement and order history
- Scalar API reference and OpenAPI-generated type-safe client
