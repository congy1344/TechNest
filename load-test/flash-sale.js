import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';
import exec from 'k6/execution';

const BASE_URL = (__ENV.BASE_URL || 'http://host.docker.internal:8081').replace(/\/$/, '');
const USERS = Number(__ENV.USERS || 500);
const QUOTA = Number(__ENV.QUOTA || 100);

if (!__ENV.ADMIN_EMAIL || !__ENV.ADMIN_PASSWORD) {
  throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required; export an existing ADMIN account before running k6.');
}
if (!Number.isSafeInteger(USERS) || !Number.isSafeInteger(QUOTA) || QUOTA < 1 || USERS < QUOTA) {
  throw new Error('USERS and QUOTA must be positive integers, with USERS >= QUOTA.');
}

const ordersCreated = new Counter('orders_created');
const ordersRejected = new Counter('orders_rejected');

http.setResponseCallback(http.expectedStatuses(200, 201, 409));

export const options = {
  setupTimeout: '10m',
  batchPerHost: 20,
  scenarios: {
    rush: {
      executor: 'per-vu-iterations',
      vus: USERS,
      iterations: 1,
      maxDuration: '2m',
    },
  },
  thresholds: {
    orders_created: ['count==' + QUOTA],
    http_req_failed: ['rate==0'],
    'http_req_duration{name:place_order}': ['p(95)<2000'],
    checks: ['rate==1'],
  },
};

function jsonParams(token, name) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return { headers, tags: { name } };
}

function responseJson(response, status, label) {
  if (!check(response, { [label]: (r) => r.status === status })) {
    throw new Error(`${label}: expected HTTP ${status}, got ${response.status}. Check backend logs and dev data.`);
  }
  return response.json();
}

function accessToken(body, label) {
  if (!body || typeof body.accessToken !== 'string' || !body.accessToken) {
    throw new Error(`${label}: response is missing accessToken.`);
  }
  return body.accessToken;
}

function uuidV4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}

export function setup() {
  const runId = Date.now();
  const login = responseJson(http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({
    email: __ENV.ADMIN_EMAIL,
    password: __ENV.ADMIN_PASSWORD,
  }), jsonParams(null, 'admin_login')), 200, 'admin login succeeds');
  const adminToken = accessToken(login, 'Admin login');

  // ProductPage.items contains cards; only ProductDetail.variants exposes stock.
  const products = responseJson(http.get(`${BASE_URL}/api/catalog/products?size=50`, {
    tags: { name: 'catalog_products' },
  }), 200, 'catalog listing succeeds');
  let variant;
  for (const product of products.items) {
    const detail = responseJson(http.get(`${BASE_URL}/api/catalog/products/${encodeURIComponent(product.slug)}`, {
      tags: { name: 'catalog_product_detail' },
    }), 200, 'product detail succeeds');
    variant = detail.variants.find((item) => item.stock >= QUOTA && item.price > 2000);
    if (variant) break;
  }
  if (!variant) {
    throw new Error(`No variant with stock >= ${QUOTA} and price > 2000 in the first catalog page (size is capped at 48).`);
  }

  const now = Date.now();
  const sale = responseJson(http.post(`${BASE_URL}/api/admin/flash-sales`, JSON.stringify({
    name: `k6-${runId}`,
    startsAt: new Date(now - 60 * 1000).toISOString(),
    endsAt: new Date(now + 30 * 60 * 1000).toISOString(),
    items: [{
      variantId: variant.id,
      salePrice: Math.floor(variant.price * 0.7),
      quota: QUOTA,
      perUserLimit: 1,
    }],
  }), jsonParams(adminToken, 'create_flash_sale')), 201, 'flash sale creation succeeds');
  const itemId = sale.items[0].id;
  console.log(`runId=${runId}, itemId=${itemId}, variantId=${variant.id}, initialStock=${variant.stock}, quota=${QUOTA}`);

  const tokens = [];
  const batchSize = 20;
  for (let start = 0; start < USERS; start += batchSize) {
    const requests = [];
    for (let n = start; n < Math.min(start + batchSize, USERS); n++) {
      requests.push({
        method: 'POST',
        url: `${BASE_URL}/api/auth/register`,
        body: JSON.stringify({
          email: `k6-${runId}-${n}@loadtest.local`,
          password: 'K6-loadtest-2026!',
          fullName: `K6 Buyer ${n}`,
        }),
        params: jsonParams(null, 'register_loadtest_user'),
      });
    }
    const responses = http.batch(requests);
    for (const response of responses) {
      tokens.push(accessToken(responseJson(response, 201, 'user registration succeeds'), 'Registration'));
    }
  }

  // Fetch the authoritative total once, before any buyer can consume a slot.
  const checkout = responseJson(http.get(`${BASE_URL}/api/checkout?flashSaleItemId=${itemId}&quantity=1`,
    jsonParams(tokens[0], 'flash_sale_checkout')), 200, 'flash sale checkout succeeds');
  if (!Number.isSafeInteger(checkout.total) || checkout.total < 0) {
    throw new Error('CheckoutSummary.total must be a non-negative integer amount in VND.');
  }
  return { itemId, tokens, expectedTotal: checkout.total };
}

export default function (data) {
  const response = http.post(`${BASE_URL}/api/orders`, JSON.stringify({
    clientRequestId: uuidV4(),
    paymentMethod: 'COD',
    shippingAddress: {
      recipientName: 'K6 Load Test',
      phone: '0912345678',
      province: 'Hà Nội',
      ward: 'Cầu Giấy',
      addressLine: '123 Đường Cầu Giấy',
    },
    note: null,
    expectedTotal: data.expectedTotal,
    flashSaleItemId: data.itemId,
    quantity: 1,
  }), jsonParams(data.tokens[exec.vu.idInTest - 1], 'place_order'));

  ordersCreated.add(response.status === 201 ? 1 : 0);
  ordersRejected.add(response.status === 409 ? 1 : 0);
  check(response, { 'order is created or rejected with conflict': (r) => r.status === 201 || r.status === 409 });
}

export function teardown(data) {
  const sales = responseJson(http.get(`${BASE_URL}/api/catalog/flash-sales`, {
    tags: { name: 'flash_sale_result' },
  }), 200, 'flash sale result listing succeeds');
  const item = sales.flatMap((sale) => sale.items).find((entry) => entry.id === data.itemId);
  console.log(`itemId=${data.itemId}, sold=${item ? item.sold : 'missing'}/quota=${item ? item.quota : QUOTA}`);
  check(item, {
    'flash sale sold equals QUOTA': (entry) => !!entry && entry.sold === QUOTA,
    'flash sale quota equals QUOTA': (entry) => !!entry && entry.quota === QUOTA,
  });
}
