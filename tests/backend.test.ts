import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BakeryService, validateImage } from '../lib/server/service.ts';
test('persistent bakery protects orders, calculates prices and separates payment', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'libakes-'));
    const service = new BakeryService(join(dir, 'test.db'));
    try {
        const admin = service.createUser({ name: 'Linet', email: 'linet@example.com', password: 'A-long-test-password!' }, 'admin');
        const spaced = service.createUser({ name: 'Whitespace', email: 'spaces@example.com', password: '  a password with spaces  ' });
        assert.equal(service.login(spaced.email, '  a password with spaces  ').user.id, spaced.id);
        const customer = service.createUser({ name: 'Customer', email: 'customer@example.com', password: 'A-long-test-password!' });
        const other = service.createUser({ name: 'Other', email: 'other@example.com', password: 'A-long-test-password!' });
        const product = service.listProducts(true)[0];
        assert.equal(product.variants[0].pricePaise, null);
        assert.throws(() => service.updateProduct(product.id, { name: 'Changed' }, customer), /admin/i);
        service.updateProduct(product.id, { variants: product.variants.map((v: any) => ({ ...v, pricePaise: 10000 })) }, admin);
        const input: any = { items: [{ variantId: product.variants[0].id, quantity: 2 }], name: 'Guest', email: 'guest@example.com', phone: '9876543210', address: 'A complete delivery address', deliveryMethod: 'pickup', deliveryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), paymentMethod: 'cash', idempotencyKey: 'test-key-12345', expectedTotalPaise: 20000 };
        assert.throws(() => service.createOrder({ ...input, email: '' }, null), /email/i);
        assert.throws(() => service.createOrder({ ...input, address: '' }, null), /address/i);
        assert.throws(() => service.createOrder({ ...input, deliveryDate: '2020-01-01' }, null), /date/i);
        assert.throws(() => service.createOrder({ ...input, deliveryDate: '2099-12-20' }, null), /date/i);
        const result = service.createOrder({ ...input, totalPaise: 1 }, null);
        assert.equal(result.order.totalPaise, 20000);
        assert.equal(result.order.paymentStatus, 'unpaid');
        assert.throws(() => service.getOrder(result.order.id, null), /not found/i);
        assert.equal(service.getOrder(result.order.id, null, result.guestToken).id, result.order.id);
        assert.equal(service.createOrder(input, null).order.id, result.order.id);
        assert.throws(() => service.createOrder({ ...input, items: [{ variantId: product.variants[0].id, quantity: 3 }] }, null), /idempotency/i);
        service.updateOrder(result.order.id, { status: 'baking' }, admin);
        assert.equal(service.getOrder(result.order.id, admin).paymentStatus, 'unpaid');
        service.updateOrder(result.order.id, { paymentStatus: 'paid' }, admin);
        assert.equal(service.getOrder(result.order.id, admin).status, 'baking');
        service.updateSettings({ upiId: 'linet@bank', deliveryFeePaise: 5000 }, admin);
        assert.throws(() => service.createOrder({ ...input, idempotencyKey: 'upi-without-reference', paymentMethod: 'upi', transactionId: '' }, null), /transaction/i);
        const upi = service.createOrder({ ...input, idempotencyKey: 'upi-test-key-123', expectedTotalPaise: 25000, paymentMethod: 'upi', transactionId: '123456789012', deliveryMethod: 'porter' }, null);
        assert.equal(upi.order.paymentStatus, 'unpaid');
        assert.equal(upi.order.totalPaise, 25000);
        const direct = service.createOrder({ ...input, idempotencyKey: 'direct-test-key-123', expectedTotalPaise: 25000, deliveryMethod: 'direct_drop' }, null);
        assert.equal(direct.order.deliveryFeePaise, 5000);
        service.updateProduct(product.id, { active: false }, admin);
        assert.throws(() => service.createOrder({ ...input, idempotencyKey: 'unavailable-key-123' }, null), /not available/i);
        service.updateProduct(product.id, { active: true }, admin);
        const own = service.createOrder({ ...input, idempotencyKey: 'customer-key-123' }, customer).order;
        assert.equal(service.getOrder(own.id, customer).id, own.id);
        assert.throws(() => service.getOrder(own.id, other), /not found/i);
        assert.throws(() => service.updateOrder(own.id, { paymentStatus: 'paid' }, customer), /admin/i);
        const session = service.login('customer@example.com', 'A-long-test-password!');
        assert.equal(service.getSession(session.token)?.id, customer.id);
        service.logout(session.token);
        assert.equal(service.getSession(session.token), null);
        assert.throws(() => service.login('customer@example.com', 'incorrect'), /email or password/i);
        service.close();
        const reopened = new BakeryService(join(dir, 'test.db'));
        assert.equal(reopened.getOrder(own.id, customer).totalPaise, 20000);
        reopened.close();
    }
    finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
test('image validation rejects executable formats and mismatched image bytes', () => {
    assert.throws(() => validateImage(Buffer.from('<svg onload="alert(1)">'), 'image/svg+xml'), /image/i);
    assert.throws(() => validateImage(Buffer.from('not an image'), 'image/jpeg'), /image/i);
    assert.throws(() => validateImage(Buffer.alloc(6 * 1024 * 1024), 'image/png'), /5 MB/i);
    assert.equal(validateImage(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'image/png'), 'png');
});
test('UPI orders require configured payment details and cash checkout remains available', () => {
    const dir = mkdtempSync(join(tmpdir(), 'libakes-payment-'));
    const db = new BakeryService(join(dir, 'test.db'));
    try {
        const admin = db.createUser({ name: 'Linet', email: 'owner@example.com', password: 'Another-strong-password!' }, 'admin');
        const product = db.listProducts(true)[0];
        db.updateProduct(product.id, { variants: product.variants.map((v: any) => ({ ...v, pricePaise: 12345 })) }, admin);
        const input = { name: 'Guest', email: 'guest@example.com', phone: '9876543210', address: 'A complete address', deliveryMethod: 'pickup', deliveryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), paymentMethod: 'upi', transactionId: '123456', items: [{ variantId: product.variants[0].id, quantity: 1 }], idempotencyKey: 'upi-not-configured', expectedTotalPaise: 12345 };
        assert.throws(() => db.createOrder(input, null), /not configured/i);
        assert.equal(db.createOrder({ ...input, paymentMethod: 'cash' }, null).order.totalPaise, 12345);
        assert.throws(() => db.createUser({ name: 'Duplicate', email: 'owner@example.com', password: 'Another-strong-password!' }), /already exists/i);
    }
    finally {
        db.close();
        rmSync(dir, { recursive: true, force: true });
    }
});

test('checkout rejects changed prices or fees while preserving successful idempotent retries', () => {
    const directory = mkdtempSync(join(tmpdir(), 'libakes-quotes-'));
    const db = new BakeryService(join(directory, 'test.db'));
    try {
        const admin = db.createUser({ name: 'Linet', email: 'quotes@example.com', password: 'A-long-test-password!' }, 'admin');
        const product = db.listProducts(true)[0];
        const setPrice = (pricePaise: number) => db.updateProduct(product.id, { variants: product.variants.map((variant: any) => ({ ...variant, pricePaise })) }, admin);
        setPrice(10000);
        const input = { name: 'Guest', email: 'guest@example.com', phone: '9876543210', address: 'A complete address', deliveryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), deliveryMethod: 'pickup', paymentMethod: 'cash', items: [{ variantId: product.variants[0].id, quantity: 1 }], idempotencyKey: 'accepted-quote-key', expectedTotalPaise: 10000 };
        const original = db.createOrder(input, null);
        setPrice(20000);
        assert.equal(db.createOrder(input, null).order.id, original.order.id);
        assert.throws(() => db.createOrder({ ...input, expectedTotalPaise: 20000 }, null), /idempotency/i);
        assert.throws(() => db.createOrder({ ...input, idempotencyKey: 'stale-price-key' }, null), (error: any) => error.status === 409 && /prices or delivery fees changed/i.test(error.message));
        assert.equal(db.listOrders(admin).length, 1);
        db.updateSettings({ deliveryFeePaise: 5000 }, admin);
        assert.throws(() => db.createOrder({ ...input, idempotencyKey: 'stale-fee-key', deliveryMethod: 'porter', expectedTotalPaise: 20000 }, null), (error: any) => error.status === 409 && /already paid by UPI/i.test(error.message));
        for (const expectedTotalPaise of [undefined, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
            assert.throws(() => db.createOrder({ ...input, idempotencyKey: 'invalid-quote-key', expectedTotalPaise }, null), /expected total/i);
        }
        const current = { ...input, expectedTotalPaise: 20000, idempotencyKey: 'valid-current-quote' };
        assert.equal(db.createOrder(current, null).order.totalPaise, 20000);
    } finally {
        db.close();
        rmSync(directory, { recursive: true, force: true });
    }
});

test('phone validation requires 8–15 actual digits while accepting common punctuation', () => {
    const directory = mkdtempSync(join(tmpdir(), 'libakes-phone-'));
    const db = new BakeryService(join(directory, 'test.db'));
    try {
        const admin = db.createUser({ name: 'Linet', email: 'phone@example.com', password: 'A-long-test-password!' }, 'admin');
        const product = db.listProducts(true)[0];
        db.updateProduct(product.id, { variants: product.variants.map((variant: any) => ({ ...variant, pricePaise: 10000 })) }, admin);
        const input = { name: 'Guest', email: 'guest@example.com', phone: '()--()--', address: 'A complete address', deliveryDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), deliveryMethod: 'pickup', paymentMethod: 'cash', items: [{ variantId: product.variants[0].id, quantity: 1 }], idempotencyKey: 'phone-validation-key', expectedTotalPaise: 10000 };
        for (const phone of ['()--()--', '+() 1234567', '1234567890123456']) assert.throws(() => db.createOrder({ ...input, phone }, null), /phone/i);
        assert.equal(db.createOrder({ ...input, phone: '+91 (98765) 43210' }, null).order.phone, '+91 (98765) 43210');
    } finally {
        db.close();
        rmSync(directory, { recursive: true, force: true });
    }
});
