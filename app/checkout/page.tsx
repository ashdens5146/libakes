'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import type { CreateOrderInput, DeliveryMethod, Order, PaymentMethod } from '@/lib/types';
import { Storefront, useShop, Notice, request } from '@/components/storefront/shop';
import { earliestDeliveryDate, money, weight, checkoutAttempt, readCheckoutContact } from '@/components/storefront/cart';
import styles from '@/components/storefront/storefront.module.css';
function Checkout() {
    const shop = useShop();
    const router = useRouter();
    const [delivery, setDelivery] = useState<DeliveryMethod>('pickup');
    const [payment, setPayment] = useState<PaymentMethod>('cash');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const attempt = useRef<{
        fingerprint: string;
        key: string;
    } | null>(null);
    const [contact, setContact] = useState({ name: '', email: '', phone: '', address: '', deliveryDate: '', transactionId: '', notes: '' });
    useEffect(() => {
        if (shop.user)
            setContact((old) => ({ ...old, name: old.name || shop.user!.name, email: old.email || shop.user!.email }));
    }, [shop.user]);
    const rows = shop.cart.map((item) => { const product = shop.products.find((p) => p.variants.some((v) => v.id === item.variantId)); return { ...item, product, variant: product?.variants.find((v) => v.id === item.variantId) }; });
    const unavailable = rows.some((row) => !row.product?.active || row.variant?.pricePaise == null || row.variant?.isAvailable === false);
    const subtotal = rows.reduce((sum, row) => sum + (row.variant?.pricePaise ?? 0) * row.quantity, 0);
    const fee = delivery === 'pickup' ? 0 : shop.settings?.deliveryFeePaise ?? 0;
    const minimum = earliestDeliveryDate(shop.settings?.leadTimeDays ?? 1);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (busy || unavailable || !shop.settings)
            return;
        if (!event.currentTarget.reportValidity())
            return;
        // Read before disabling fields: native dates and browser autofill may not emit React change events.
        const submittedContact = readCheckoutContact(new FormData(event.currentTarget));
        setContact(submittedContact);
        setBusy(true);
        setError('');
        try {
            const input = { ...submittedContact, expectedTotalPaise: subtotal + fee, deliveryMethod: delivery, paymentMethod: payment, transactionId: payment === 'upi' ? submittedContact.transactionId.trim() : '', items: shop.cart };
            const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify({ userId: shop.user?.id ?? null, input })));
            const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
            let previous = attempt.current ? JSON.stringify(attempt.current) : null;
            try {
                previous = sessionStorage.getItem('libakes-checkout-attempt') || previous;
            }
            catch { /* Keep the in-memory attempt when storage is unavailable. */ }
            attempt.current = checkoutAttempt(fingerprint, previous, () => crypto.randomUUID());
            try {
                sessionStorage.setItem('libakes-checkout-attempt', JSON.stringify(attempt.current));
            }
            catch { /* Checkout can continue without persistent storage. */ }
            const body: CreateOrderInput = { ...input, idempotencyKey: attempt.current.key };
            const result = await request<{
                order: Order;
                guestToken?: string;
            }>('/api/orders', { method: 'POST', body: JSON.stringify(body) });
            try {
                sessionStorage.removeItem('libakes-checkout-attempt');
            }
            catch { /* The completed attempt no longer needs to be saved. */ }
            attempt.current = null;
            shop.clear();
            router.push(`/orders/${encodeURIComponent(result.order.id)}${result.guestToken ? `?token=${encodeURIComponent(result.guestToken)}` : ''}`);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to place your order. Please try again.');
            setBusy(false);
        }
    }
    function change(field: keyof typeof contact, value: string) { setContact((old) => ({ ...old, [field]: value })); }
    if (shop.loading)
        return <div className={styles.page}><Notice>Opening your bag…</Notice></div>;
    if (shop.error)
        return <div className={styles.page}><Notice error>{shop.error}</Notice></div>;
    if (!shop.cart.length && busy)
        return <div className={styles.page}><Notice>Your order is placed. Opening your confirmation…</Notice></div>;
    if (!shop.cart.length)
        return <div className={styles.page}><h1 className={styles.title}>Your bag</h1><div className={styles.empty}><h2>A little room for something sweet.</h2><p>Your bag is empty. Explore Linet’s bakes and choose a little happiness to take home.</p><Link href="/#collection" className={styles.cta}>Explore the bakes <ArrowRight size={18}/></Link></div></div>;
    return <div className={styles.page}><h1 className={styles.title}>Your bag, your sweet moment.</h1><p className={styles.pageIntro}>A few details, and we’ll get your order to Linet.</p><div className={styles.columns}><form onSubmit={submit}><fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}><section><h2 style={{ fontFamily: 'Georgia, serif', fontWeight: 400, fontSize: 26 }}>Your details</h2>{shop.user ? <p className={styles.muted}>Ordering as {shop.user.email}.</p> : <p className={styles.muted}>Continue as a guest, or <Link href="/account?next=checkout">sign in</Link> to keep your orders together.</p>}<div className={styles.fields}><label className={styles.field}>Full name<input required name="name" autoComplete="name" value={contact.name} maxLength={100} minLength={2} onChange={(e) => change('name', e.target.value)}/></label><label className={styles.field}>Email address<input required type="email" name="email" autoComplete="email" value={contact.email} maxLength={254} onChange={(e) => change('email', e.target.value)}/></label><label className={`${styles.field} ${styles.full}`}>Phone number<input required type="tel" name="phone" autoComplete="tel" value={contact.phone} minLength={8} maxLength={20} onChange={(e) => change('phone', e.target.value)} placeholder="A number Linet can reach you on"/></label><label className={`${styles.field} ${styles.full}`}>Address<textarea required name="address" autoComplete="street-address" value={contact.address} minLength={5} maxLength={1000} onChange={(e) => change('address', e.target.value)} placeholder="House / flat, street, area, city and PIN code"/></label></div></section><section className={styles.formSection}><h2>Getting your bakes</h2><fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className={styles.muted} style={{ marginBottom: 12 }}>Delivery method</legend><div className={styles.choices}>{([['pickup', 'Pick up'], ['porter', 'Porter'], ['direct_drop', 'Direct drop']] as const).map(([value, label]) => <label className={styles.choice} key={value}><input type="radio" name="deliveryMethod" value={value} checked={delivery === value} onChange={() => { setDelivery(value); }}/>{label}</label>)}</div></fieldset>{delivery === 'pickup' ? <p className={styles.muted}>{shop.settings?.pickupAddress ? `Pickup location: ${shop.settings.pickupAddress}` : 'Linet will confirm the pickup location when your order is accepted.'}</p> : <p className={styles.muted}>Delivery fee: {money(fee)}. Linet will confirm the delivery arrangements.</p>}<label className={styles.field}>Requested {delivery === 'pickup' ? 'pickup' : 'delivery'} date<input required type="date" name="deliveryDate" min={minimum} max={earliestDeliveryDate(366)} value={contact.deliveryDate} onChange={(e) => change('deliveryDate', e.target.value)} onInput={(e) => change('deliveryDate', e.currentTarget.value)}/></label><p className={styles.muted}>Please allow {shop.settings?.leadTimeDays ?? 1} day(s) to prepare your bakes. Your date is confirmed when Linet accepts the order.</p></section><section className={styles.formSection}><h2>Payment</h2><div className={styles.choices}><label className={styles.choice}><input type="radio" name="paymentMethod" checked={payment === 'cash'} onChange={() => { setPayment('cash'); }}/>Cash</label><label className={styles.choice}><input type="radio" name="paymentMethod" checked={payment === 'upi'} disabled={!shop.settings?.upiId} onChange={() => { setPayment('upi'); }}/>UPI</label></div>{payment === 'upi' && shop.settings?.upiId ? <><div className={styles.paymentBox}><p>Pay <strong>{money(subtotal + fee)}</strong> to {shop.settings.upiPayee || shop.settings.bakeryName || 'LiBakes'}.</p><p>UPI ID: <strong>{shop.settings.upiId}</strong></p><p><a href={`upi://pay?pa=${encodeURIComponent(shop.settings.upiId)}&pn=${encodeURIComponent(shop.settings.upiPayee || shop.settings.bakeryName || 'LiBakes')}&am=${((subtotal + fee) / 100).toFixed(2)}&cu=INR`}>Open your UPI app</a></p><p>After paying, enter your transaction reference below. Linet will check and confirm the payment.</p></div><label className={styles.field}>UPI transaction ID / UTR<input required name="transactionId" value={contact.transactionId} minLength={4} maxLength={100} onChange={(e) => change('transactionId', e.target.value)}/></label></> : <p className={styles.muted}>{!shop.settings?.upiId ? 'UPI is not available yet. You can place your order with cash payment.' : 'Pay in cash when you receive your order.'}</p>}</section><section className={styles.formSection}><label className={styles.field}>A note for Linet (optional)<textarea name="notes" value={contact.notes} maxLength={1000} onChange={(e) => change('notes', e.target.value)} placeholder="Anything you’d like us to know?"/></label></section>{error ? <Notice error>{error}</Notice> : null}{unavailable ? <Notice error>One or more bakes in your bag are no longer available or priced. Remove them to continue.</Notice> : null}<button type="submit" className={styles.cta} style={{ marginTop: 25, width: '100%' }} disabled={busy || unavailable || !shop.settings}>{busy ? 'Placing your order…' : 'Place my order'}<ArrowRight size={18}/></button><p className={styles.muted}>Orders and UPI payments are reviewed personally by Linet.</p></fieldset></form><aside className={styles.panel}><h2>Your bakes</h2>{rows.map((row) => <div className={styles.cartItem} key={row.variantId}>{row.product ? <img src={row.product.imageUrl} alt=""/> : <div />}<div><h3>{row.product?.name || 'Unavailable bake'}</h3><p>{row.variant ? weight(row.variant.weightGrams) : 'No longer available'}</p><div className={styles.quantity}><button type="button" disabled={busy} aria-label={`Remove one ${row.product?.name || 'item'}`} onClick={() => { shop.update(row.variantId, row.quantity - 1); }}><Minus size={12}/></button><span aria-label="Quantity">{row.quantity}</span><button type="button" disabled={busy || row.quantity >= 99} aria-label={`Add one ${row.product?.name || 'item'}`} onClick={() => { shop.update(row.variantId, row.quantity + 1); }}><Plus size={12}/></button></div><button disabled={busy} type="button" className={styles.remove} onClick={() => { shop.update(row.variantId, 0); }}>Remove</button></div><strong>{row.variant?.pricePaise != null ? money(row.variant.pricePaise * row.quantity) : 'Unpriced'}</strong></div>)}<div className={styles.totalRow}><span>Subtotal</span><span>{money(subtotal)}</span></div><div className={styles.totalRow}><span>{delivery === 'pickup' ? 'Pickup' : 'Delivery'}</span><span>{money(fee)}</span></div><div className={`${styles.totalRow} ${styles.grandTotal}`}><strong>Total</strong><strong>{money(subtotal + fee)}</strong></div><Link className={styles.subtle} href="/#collection">Continue exploring <ArrowRight size={15}/></Link></aside></div></div>;
}
export default function Page() { return <Storefront><Checkout /></Storefront>; }
