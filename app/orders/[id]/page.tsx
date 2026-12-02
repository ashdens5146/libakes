'use client';
import Link from 'next/link';
import { Suspense, useCallback, useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { Check, Copy, RefreshCw } from 'lucide-react';
import type { Order } from '@/lib/types';
import { Storefront, request, Notice } from '@/components/storefront/shop';
import { money, weight } from '@/components/storefront/cart';
import styles from '@/components/storefront/storefront.module.css';
const labels: Record<string, string> = { pending: 'Awaiting acceptance', accepted: 'Order accepted', baking: 'Baking', baked: 'Baking done', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
const deliveryLabels = { pickup: 'Pick up', porter: 'Porter', direct_drop: 'Direct drop' };
function Tracking() {
    const params = useParams<{
        id: string;
    }>();
    const query = useSearchParams();
    const token = query.get('token');
    const requestKey = `${params.id}:${token || ''}`;
    const sequence = useRef(0);
    const [loaded, setLoaded] = useState<{
        key: string;
        order: Order;
    } | null>(null);
    const order = loaded?.key === requestKey ? loaded.order : null;
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const load = useCallback(async () => {
        const current = ++sequence.current;
        setLoaded(null);
        setCopied(false);
        setLoading(true);
        setError('');
        try {
            const result = await request<{
                order: Order;
            }>(`/api/orders/${encodeURIComponent(params.id)}${token ? `?token=${encodeURIComponent(token)}` : ''}`);
            if (current === sequence.current)
                setLoaded({ key: requestKey, order: result.order });
        }
        catch (err) {
            if (current === sequence.current)
                setError(err instanceof Error ? err.message : 'Unable to load this order.');
        }
        finally {
            if (current === sequence.current)
                setLoading(false);
        }
    }, [params.id, token, requestKey]);
    useEffect(() => { void load(); return () => { sequence.current += 1; }; }, [load]);
    async function copy() {
        try {
            await navigator.clipboard.writeText(window.location.href);
            setCopied(true);
        }
        catch {
            setError('Please copy the link from your browser’s address bar to save this order.');
        }
    }
    if (!order && loading)
        return <div className={styles.page}><Notice>Opening your order…</Notice></div>;
    if (!order)
        return <div className={styles.page}><h1 className={styles.title}>Your order</h1><Notice error>{error || 'This order could not be found.'}</Notice><p className={styles.muted}>Sign in to the account used for this order, or open its complete private tracking link.</p><Link href="/account" className={styles.cta}>Sign in</Link></div>;
    return <div className={styles.page}><div className={styles.accountTop}><div><h1 className={styles.title}>A little happiness is on its way.</h1><p className={styles.pageIntro}>Order {order.reference} · Thank you, {order.name}.</p></div><button className={styles.subtle} type="button" disabled={loading} onClick={() => void load()}><RefreshCw size={15}/>{loading ? 'Refreshing…' : 'Refresh status'}</button></div>{error ? <Notice error>{error}</Notice> : null}{token ? <Notice>Save this private link to follow your order. Anyone with the link can see its details. <button type="button" className={styles.subtle} onClick={copy} style={{ marginLeft: 8 }}>{copied ? <Check size={14}/> : <Copy size={14}/>}{copied ? 'Link copied' : 'Copy order link'}</button></Notice> : null}<div className={styles.columns}><section><div className={styles.formSection}><h2>{labels[order.status] || order.status}</h2><p className={styles.muted}>{order.status === 'pending' ? 'Your order has reached Linet. She will review your requested date and accept it before baking begins.' : order.status === 'cancelled' ? 'This order has been cancelled. Please contact Linet if you need help.' : order.status === 'delivered' ? 'Your order is complete. We hope every bite brings a little joy.' : 'Linet is taking care of your order. Refresh this page for the latest update.'}</p><ul className={styles.timeline}>{order.events.map((event) => <li key={event.id}>{event.message}<time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} IST</time></li>)}</ul></div><dl className={styles.details}><div><dt>Requested date</dt><dd>{new Date(`${order.deliveryDate}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</dd></div><div><dt>Delivery method</dt><dd>{deliveryLabels[order.deliveryMethod]}</dd></div><div><dt>Contact</dt><dd>{order.name}<br />{order.phone}<br />{order.email}</dd></div><div><dt>Address</dt><dd>{order.address}</dd></div>{order.notes ? <div className={styles.full}><dt>Your note</dt><dd>{order.notes}</dd></div> : null}</dl><section className={styles.formSection}><h2>Payment</h2><p className={styles.muted}>Method: {order.paymentMethod === 'upi' ? 'UPI' : 'Cash'} · {order.paymentStatus === 'paid' ? 'Paid — confirmed by Linet' : order.paymentMethod === 'upi' ? 'Awaiting manual payment verification' : 'Not yet paid'}</p>{order.transactionId ? <p className={styles.muted}>Transaction ID: {order.transactionId}</p> : null}</section></section><aside className={styles.panel}><h2>Your bakes</h2>{order.items.map((item, index) => <div key={`${item.variantId}-${index}`} style={{ padding: '18px 0', borderBottom: '1px solid #e0d6cb' }}><div className={styles.totalRow} style={{ marginTop: 0 }}><strong style={{ fontWeight: 500 }}>{item.productName}</strong><span>{money(item.unitPricePaise * item.quantity)}</span></div><p className={styles.muted}>{weight(item.weightGrams)} · Quantity {item.quantity}</p></div>)}<div className={styles.totalRow}><span>Subtotal</span><span>{money(order.subtotalPaise)}</span></div><div className={styles.totalRow}><span>{order.deliveryMethod === 'pickup' ? 'Pickup' : 'Delivery'}</span><span>{money(order.deliveryFeePaise)}</span></div><div className={`${styles.totalRow} ${styles.grandTotal}`}><strong>Total</strong><strong>{money(order.totalPaise)}</strong></div><Link href="/#collection" className={styles.subtle}>Back to the bakes</Link></aside></div></div>;
}
export default function Page() { return <Storefront><Suspense fallback={<div className={styles.page}><Notice>Opening your order…</Notice></div>}><Tracking /></Suspense></Storefront>; }
