import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('HTTP guest checkout, roles, payment updates and upload work end to end', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'libakes-http-'));
  process.env.LIBAKES_DATA_DIR = directory;
  const { handleApi, service } = await import('../lib/server/http');
  const origin = 'http://localhost:3000';
  async function call(path: string, method = 'GET', data?: unknown, cookie = '') {
    const response = await handleApi(new Request(`${origin}/api/${path}`, {
      method, headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
    }));
    return { status: response.status, body: await response.json(), cookie: response.headers.get('set-cookie')?.split(';')[0] || '' };
  }
  try {
    const catalog = await call('products');
    assert.equal(catalog.status, 200);
    assert.equal(catalog.body.products.length, 2);
    assert.equal((await call('admin/orders')).status, 403);
    const customer = await call('auth/register', 'POST', { name: 'Customer', email: 'customer@example.com', password: 'customer-password-123', role: 'admin' });
    assert.equal(customer.status, 201);
    assert.equal(customer.body.user.role, 'customer');
    assert.match(customer.cookie, /^libakes_session=/);
    assert.equal((await call('admin/settings', 'PATCH', { upiId: 'evil@bank' }, customer.cookie)).status, 403);
    service.createUser({ name: 'Linet', email: 'admin@example.com', password: 'admin-password-123' }, 'admin');
    const admin = await call('auth/login', 'POST', { email: 'admin@example.com', password: 'admin-password-123' });
    assert.equal(admin.status, 200);
    const product = catalog.body.products[0];
    const updated = await call(`admin/products/${product.id}`, 'PATCH', { variants: product.variants.map((v: object) => ({ ...v, pricePaise: 12500 })) }, admin.cookie);
    assert.equal(updated.status, 200);
    assert.equal((await call('admin/settings', 'PATCH', { upiId: 'bakery@bank', upiPayee: 'Linet', deliveryFeePaise: 4000 }, admin.cookie)).status, 200);
    const future = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const input = { name: 'Guest Buyer', email: 'guest@example.com', phone: '9876543210', address: 'Apartment 4, Sample Street, Bengaluru 560001', deliveryDate: future, deliveryMethod: 'porter', paymentMethod: 'upi', transactionId: '123456789012', items: [{ variantId: product.variants[0].id, quantity: 2 }], idempotencyKey: crypto.randomUUID(), expectedTotalPaise: 29000, totalPaise: 1 };
    const placed = await call('orders', 'POST', input);
    assert.equal(placed.status, 201);
    assert.equal(placed.body.order.totalPaise, 29000);
    assert.equal(placed.body.order.paymentStatus, 'unpaid');
    assert.ok(placed.body.guestToken);
    const id = placed.body.order.id;
    assert.equal((await call(`orders/${id}`)).status, 404);
    assert.equal((await call(`orders/${id}`, 'GET', undefined, customer.cookie)).status, 404);
    assert.equal((await call(`orders/${id}?token=${placed.body.guestToken}`)).status, 200);
    assert.equal((await call('orders', 'POST', input)).body.order.id, id);
    const progress = await call(`admin/orders/${id}`, 'PATCH', { status: 'baking' }, admin.cookie);
    assert.equal(progress.body.order.paymentStatus, 'unpaid');
    const paid = await call(`admin/orders/${id}`, 'PATCH', { paymentStatus: 'paid' }, admin.cookie);
    assert.equal(paid.body.order.status, 'baking');
    const list = await call('admin/orders', 'GET', undefined, admin.cookie);
    assert.equal(list.body.orders.length, 1);
    const crossSite = await handleApi(new Request(`${origin}/api/orders`, { method: 'POST', headers: { Origin: 'https://another.example', 'Content-Type': 'application/json' }, body: JSON.stringify(input) }));
    assert.equal(crossSite.status, 403);
    const form = new FormData();
    form.set('file', new File([readFileSync(join(process.cwd(), 'public/images/plum-cake.jpg'))], 'cake.jpg', { type: 'image/jpeg' }));
    const upload = await handleApi(new Request(`${origin}/api/admin/uploads`, { method: 'POST', headers: { Origin: origin, Cookie: admin.cookie }, body: form }));
    assert.equal(upload.status, 201);
    const { url } = await upload.json();
    const image = await handleApi(new Request(`${origin}${url}`));
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/jpeg');
    assert.ok((await image.arrayBuffer()).byteLength > 100);
    await call('auth/logout', 'POST', undefined, admin.cookie);
    assert.equal((await call('admin/orders', 'GET', undefined, admin.cookie)).status, 403);
  } finally {
    service.close();
    rmSync(directory, { recursive: true, force: true });
    delete process.env.LIBAKES_DATA_DIR;
  }
});
