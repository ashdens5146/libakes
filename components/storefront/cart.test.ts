import assert from 'node:assert/strict';
import test from 'node:test';
import { addCartItem, readCart, earliestDeliveryDate, checkoutAttempt, readCheckoutContact } from './cart';
test('adding the same variant combines quantities', () => {
    const first = addCartItem([], { variantId: 'cake-250', quantity: 1 });
    assert.deepEqual(addCartItem(first, { variantId: 'cake-250', quantity: 2 }), [{ variantId: 'cake-250', quantity: 3 }]);
});
test('corrupt or malicious persisted cart is discarded', () => {
    assert.deepEqual(readCart('not json'), []);
    assert.deepEqual(readCart('[{"productId":"cake","variantId":"a","quantity":-1}]'), []);
});
test('delivery date follows India calendar and lead time across month end', () => {
    assert.equal(earliestDeliveryDate(2, new Date('2026-12-31T20:00:00Z')), '2027-01-03');
});
test('unchanged checkout reuses the persisted attempt after reload', () => {
    const previous = JSON.stringify({ fingerprint: 'same-order', key: 'original-key' });
    assert.deepEqual(checkoutAttempt('same-order', previous, () => 'new-key'), { fingerprint: 'same-order', key: 'original-key' });
});
test('changed checkout or corrupt persisted attempt gets a new key', () => {
    assert.deepEqual(checkoutAttempt('new-order', JSON.stringify({ fingerprint: 'old-order', key: 'old-key' }), () => 'new-key'), { fingerprint: 'new-order', key: 'new-key' });
    assert.deepEqual(checkoutAttempt('new-order', '{broken', () => 'safe-key'), { fingerprint: 'new-order', key: 'safe-key' });
});
test('checkout reads the visible native date and autofilled contact fields', () => {
    const visible = { name: 'Linet Example', email: 'linet@example.com', phone: '9876543210', address: '12 Baker Street, Bengaluru 560001', deliveryDate: '2026-12-10', transactionId: '123456789012', notes: 'Please ring the bell.' };
    const form = new FormData();
    for (const [field, value] of Object.entries(visible))
        form.set(field, value);
    assert.deepEqual(readCheckoutContact(form), visible);
});
