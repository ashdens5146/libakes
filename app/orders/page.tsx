'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { Order } from '@/lib/types';
import { Storefront, useShop, request, Notice } from '@/components/storefront/shop';
import { money } from '@/components/storefront/cart';
import styles from '@/components/storefront/storefront.module.css';
const labels: Record<string, string> = { pending: 'Awaiting acceptance', accepted: 'Order accepted', baking: 'Baking', baked: 'Baking done', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
function Orders() {
    const { user, loading, error: shopError } = useShop();
    const [orders, setOrders] = useState<Order[]>([]);
    const [pending, setPending] = useState(true);
    const [error, setError] = useState('');
    const [trackingError, setTrackingError] = useState('');
    const loadError = error || shopError;
    const [link, setLink] = useState('');
    const router = useRouter();
    useEffect(() => {
        if (loading)
            return;
        if (!user) {
            setPending(false);
            return;
        }
        let active = true;
        request<{
            orders: Order[];
        }>('/api/orders').then((result) => {
            if (active)
                setOrders(result.orders);
        }).catch((err: Error) => {
            if (active)
                setError(err.message);
        }).finally(() => {
            if (active)
                setPending(false);
        });
        return () => { active = false; };
    }, [loading, user]);
    function track(event: FormEvent) {
        event.preventDefault();
        try {
            const url = new URL(link, window.location.origin);
            if (url.origin !== window.location.origin || !/^\/orders\/[^/]+$/.test(url.pathname))
                throw new Error('Please paste the private order link from your confirmation page.');
            router.push(url.pathname + url.search);
        }
        catch {
            setTrackingError('Please paste the private order link from your confirmation page.');
        }
    }
    return <div className={styles.page}><h1 className={styles.title}>Your orders</h1><p className={styles.pageIntro}>From our oven to your doorstep. Follow every sweet moment here.</p>{loadError ? <Notice error>{loadError}</Notice> : null}{loadError ? null : loading || pending ? <Notice>Finding your orders…</Notice> : user ? orders.length ? orders.map((order) => <article className={styles.orderCard} key={order.id}><div><h2><Link href={`/orders/${order.id}`} style={{ color: 'inherit' }}>{order.reference}</Link></h2><p className={styles.muted}>{order.items.map((item) => `${item.quantity} × ${item.productName}`).join(' · ')}</p><p className={styles.muted}>Requested for {new Date(`${order.deliveryDate}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div><div><p className={styles.status}>{labels[order.status] || order.status}</p><p>{money(order.totalPaise)}</p><Link className={styles.subtle} href={`/orders/${order.id}`}>View order</Link></div></article>) : <div className={styles.empty}><h2>Your first sweet moment awaits.</h2><p>Orders placed while signed in will appear here.</p><Link href="/#collection" className={styles.cta}>Explore the bakes</Link></div> : <div className={styles.columns}><div className={styles.empty} style={{ paddingTop: 0 }}><h2>Welcome back.</h2><p>Sign in to see orders placed with your account.</p><Link href="/account" className={styles.cta}>Sign in to my account</Link></div><div className={styles.panel}><h2>Ordered as a guest?</h2><p className={styles.muted}>Paste the private tracking link saved from your order confirmation.</p><form onSubmit={track}><label className={styles.field}>Private order link<input required type="text" value={link} onChange={(e) => { setLink(e.target.value); setTrackingError(''); }} placeholder="Paste your order link"/></label><button type="submit" className={styles.cta} style={{ marginTop: 18 }}>Track my order</button>{trackingError ? <Notice error>{trackingError}</Notice> : null}</form></div></div>}</div>;
}
export default function Page() { return <Storefront><Orders /></Storefront>; }
