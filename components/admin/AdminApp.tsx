'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Check, ChefHat, ClipboardList, ImagePlus, LayoutDashboard, LogOut, Package, Search, Settings, ShoppingBag, X } from 'lucide-react';
import type { BakerySettings, Order, OrderStatus, Product, User } from '@/lib/types';
import styles from './admin.module.css';
import { displayDay } from './dates';
const money = (paise: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(paise / 100);
const statuses: OrderStatus[] = ['pending', 'accepted', 'baking', 'baked', 'out_for_delivery', 'delivered', 'cancelled'];
const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const day = displayDay;
async function api<T>(path: string, method = 'GET', data?: unknown): Promise<T> { const response = await fetch(path, { method, headers: data instanceof FormData ? {} : data ? { 'Content-Type': 'application/json' } : {}, body: data instanceof FormData ? data : data ? JSON.stringify(data) : undefined }); const value = await response.json(); if (!response.ok)
    throw new Error(value.error || 'Please try again.'); return value; }
type Tab = 'overview' | 'orders' | 'products' | 'settings';
export default function AdminApp() {
    const [user, setUser] = useState<User | null>(null);
    const [ready, setReady] = useState(false);
    const [tab, setTab] = useState<Tab>('overview');
    const [orders, setOrders] = useState<Order[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [settings, setSettings] = useState<BakerySettings | null>(null);
    const [selected, setSelected] = useState<Order | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('');
    const [payment, setPayment] = useState('');
    const [due, setDue] = useState('');
    const [busy, setBusy] = useState(false);
    const report = (error: unknown) => { setError(error instanceof Error ? error.message : 'Please try again.'); setNotice(''); };
    const refresh = useCallback(async () => { const [o, p, s] = await Promise.all([api<{
            orders: Order[];
        }>('/api/admin/orders'), api<{
            products: Product[];
        }>('/api/admin/products'), api<{
            settings: BakerySettings;
        }>('/api/admin/settings')]); setOrders(o.orders); setProducts(p.products); setSettings(s.settings); }, []);
    useEffect(() => { api<{
        user: User | null;
    }>('/api/auth/me').then(async (value) => { setUser(value.user); if (value.user?.role === 'admin')
        await refresh(); }).catch(report).finally(() => setReady(true)); }, [refresh]);
    async function login(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); setError(''); const form = new FormData(event.currentTarget); try {
        const value = await api<{
            user: User;
        }>('/api/auth/login', 'POST', { email: form.get('email'), password: form.get('password') });
        setUser(value.user);
        if (value.user.role === 'admin')
            await refresh();
    }
    catch (error) {
        report(error);
    }
    finally {
        setBusy(false);
    } }
    async function logout() { try {
        await api('/api/auth/logout', 'POST');
        setUser(null);
        setSelected(null);
    }
    catch (error) {
        report(error);
    } }
    async function updateOrder(order: Order, patch: Partial<Order>) { setBusy(true); setError(''); try {
        const result = await api<{
            order: Order;
        }>(`/api/admin/orders/${order.id}`, 'PATCH', patch);
        setSelected(result.order);
        setOrders(current => current.map(o => o.id === order.id ? result.order : o));
        setNotice('Order updated.');
    }
    catch (error) {
        report(error);
    }
    finally {
        setBusy(false);
    } }
    const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const active = orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
    const filtered = orders.filter(o => (!search || `${o.reference} ${o.name} ${o.email} ${o.phone}`.toLowerCase().includes(search.toLowerCase())) && (!status || o.status === status) && (!payment || o.paymentStatus === payment) && (!due || o.deliveryDate === due));
    if (!ready)
        return <main className={styles.loading}><ChefHat size={32}/><p>Opening the bakery…</p></main>;
    if (!user || user.role !== 'admin')
        return <main className={styles.loginPage}><Link href="/" className={styles.back}><ArrowLeft size={16}/> Back to the bakery</Link><section className={styles.loginCard}><span className={styles.eyebrow}>LINET’S LITTLE BAKERY</span><h1>The baker’s corner.</h1><p>Sign in to manage your products, orders and the day’s baking.</p>{user ? <><div className={styles.alert}>You’re signed in with a customer account. An admin account is needed here.</div><button className={styles.primary} onClick={logout}>Sign out</button></> : <form onSubmit={login}><label>Email address<input name="email" type="email" autoComplete="username" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label>{error ? <p role="alert" className={styles.error}>{error}</p> : null}<button className={styles.primary} disabled={busy}>{busy ? 'Signing in…' : 'Enter the bakery'} <ArrowRight size={17}/></button></form>}<p className={styles.help}>First time here? The bakery owner needs to create an admin account using the setup instructions.</p></section><div className={styles.loginArt}><ChefHat size={90} strokeWidth={1}/><h2>A little flour.<br />A lot of love.</h2><p>Behind every lovely order is a well-organised kitchen.</p></div></main>;
    return <div className={styles.app}><aside className={styles.sidebar}><Link href="/" className={styles.brand}>LiBakes<span>THE BAKER’S CORNER</span></Link><nav aria-label="Admin navigation">{([{ id: 'overview', name: 'Overview', icon: LayoutDashboard }, { id: 'orders', name: 'Orders', icon: ClipboardList }, { id: 'products', name: 'Products', icon: ShoppingBag }, { id: 'settings', name: 'Bakery settings', icon: Settings }] as const).map(item => <button key={item.id} className={tab === item.id ? styles.navActive : ''} onClick={() => { setTab(item.id); setSelected(null); setError(''); setNotice(''); }}><item.icon size={19}/>{item.name}{item.id === 'orders' && active.length > 0 ? <span className={styles.count}>{active.length}</span> : null}</button>)}</nav><div className={styles.sidebarBottom}><Link href="/" target="_blank">View storefront <ArrowRight size={15}/></Link><button onClick={logout}><LogOut size={16}/> Sign out</button><small>Signed in as {user.name}</small></div></aside>
 <main className={styles.main}><header className={styles.topbar}><span><span className={styles.liveDot}/> Bakery workspace</span><span>{new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' })}</span></header><div className={styles.content}>{error ? <div role="alert" className={styles.alert}>{error}<button aria-label="Dismiss error" onClick={() => setError('')}><X size={16}/></button></div> : null}{notice ? <div role="status" className={styles.success}><Check size={16}/>{notice}<button aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={16}/></button></div> : null}
 {tab === 'overview' ? <><div className={styles.pageHeading}><div><span className={styles.eyebrow}>A FRESH START</span><h1>Hello, {user.name.split(' ')[0]}.</h1><p>Here’s what’s happening in your kitchen.</p></div><button className={styles.secondary} onClick={() => refresh().catch(report)}>Refresh orders</button></div><div className={styles.stats}>{[{ name: 'New orders', value: orders.filter(o => o.status === 'pending').length, caption: 'Waiting for your acceptance' }, { name: 'In the kitchen', value: active.filter(o => o.status !== 'pending').length, caption: 'A little love in the making' }, { name: 'Due today', value: active.filter(o => o.deliveryDate === today).length, caption: 'Ready for their sweet moment' }, { name: 'Awaiting payment', value: orders.filter(o => o.paymentStatus === 'unpaid' && o.status !== 'cancelled').length, caption: 'Verify UPI or collect cash' }].map(stat => <div className={styles.stat} key={stat.name}><span>{stat.name}</span><strong>{stat.value}</strong><small>{stat.caption}</small></div>)}</div>{products.some(p => p.variants.every(v => v.pricePaise === null)) ? <div className={styles.setupNote}><ChefHat size={26}/><div><strong>Let’s get your menu ready.</strong><p>Add your prices in Products. Customers can browse now and order once a price is set.</p></div><button className={styles.secondary} onClick={() => setTab('products')}>Set up products <ArrowRight size={15}/></button></div> : null}<div className={styles.sectionHeading}><h2>Latest orders</h2><button className={styles.textButton} onClick={() => setTab('orders')}>View all orders <ArrowRight size={15}/></button></div><OrderList orders={orders.slice(0, 6)} onSelect={order => { setSelected(order); setTab('orders'); }}/>
 <div className={styles.footerNote}><ChefHat size={18}/> Good things take time. Your next beautiful bake starts here.</div></> : null}
 {tab === 'orders' ? selected ? <><button className={styles.textButton} onClick={() => setSelected(null)}><ArrowLeft size={16}/> All orders</button><div className={styles.pageHeading}><div><span className={styles.eyebrow}>ORDER DETAILS</span><h1>{selected.reference}</h1><p>Placed {day(selected.createdAt)}</p></div><span className={styles.badge} data-status={selected.status}>{label(selected.status)}</span></div><div className={styles.detailGrid}><section className={styles.card}><h2>Fresh from the menu</h2>{selected.items.map(item => <div className={styles.orderItem} key={item.variantId}><div><strong>{item.productName}</strong><p>{item.weightGrams === 1000 ? '1 kg' : `${item.weightGrams} g`} · Qty {item.quantity}</p></div><strong>{money(item.unitPricePaise * item.quantity)}</strong></div>)}<div className={styles.totalRow}><span>Subtotal</span><span>{money(selected.subtotalPaise)}</span></div><div className={styles.totalRow}><span>Delivery</span><span>{money(selected.deliveryFeePaise)}</span></div><div className={`${styles.totalRow} ${styles.grandTotal}`}><strong>Total</strong><strong>{money(selected.totalPaise)}</strong></div>{selected.notes ? <div className={styles.note}><small>ORDER NOTE</small><p>{selected.notes}</p></div> : null}</section><section className={styles.card}><h2>Customer & delivery</h2><dl className={styles.facts}><dt>Customer</dt><dd>{selected.name}</dd><dt>Email</dt><dd><a href={`mailto:${selected.email}`}>{selected.email}</a></dd><dt>Phone</dt><dd><a href={`tel:${selected.phone}`}>{selected.phone}</a></dd><dt>Address</dt><dd>{selected.address}</dd><dt>Requested date</dt><dd>{day(selected.deliveryDate)}</dd><dt>Delivery method</dt><dd>{label(selected.deliveryMethod)}</dd></dl></section><section className={styles.card}><h2>Move the order along</h2><p>Update the customer’s progress as you bake.</p><label>Order status<select value={selected.status} disabled={busy} onChange={event => updateOrder(selected, { status: event.target.value as OrderStatus })}>{statuses.map(s => <option value={s} key={s}>{label(s)}</option>)}</select></label><h3 className={styles.subheading}>Payment</h3><dl className={styles.facts}><dt>Method</dt><dd>{selected.paymentMethod.toUpperCase()}</dd><dt>UPI reference</dt><dd>{selected.transactionId || 'Not provided'}</dd></dl><label>Payment method<select disabled={busy} value={selected.paymentMethod} onChange={event => updateOrder(selected, { paymentMethod: event.target.value as 'upi' | 'cash' })}><option value="upi">UPI</option><option value="cash">Cash</option></select></label><label style={{ marginTop: 16 }}>Payment status<select disabled={busy} value={selected.paymentStatus} onChange={event => updateOrder(selected, { paymentStatus: event.target.value as 'paid' | 'unpaid' })}><option value="unpaid">Not paid</option><option value="paid">Paid</option></select></label><small className={styles.help}>Verify the transfer or collect cash before marking paid. Order progress does not change payment status.</small></section><section className={styles.card}><h2>Order timeline</h2><ol className={styles.timeline}>{[...selected.events].reverse().map(event => <li key={event.id}><span /><div><strong>{event.message}</strong><small>{new Date(event.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</small></div></li>)}</ol></section></div></> : <><div className={styles.pageHeading}><div><span className={styles.eyebrow}>FROM YOUR CUSTOMERS</span><h1>Every order, a little joy.</h1><p>Track what’s next, what’s baking and what’s ready to go.</p></div><button className={styles.secondary} onClick={() => refresh().catch(report)}>Refresh</button></div><div className={styles.filters}><label className={styles.search}><Search size={17}/><input placeholder="Search name, order or phone" value={search} onChange={e => setSearch(e.target.value)}/></label><select aria-label="Filter by order status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{statuses.map(s => <option key={s} value={s}>{label(s)}</option>)}</select><select aria-label="Filter by payment" value={payment} onChange={e => setPayment(e.target.value)}><option value="">All payments</option><option value="unpaid">Not paid</option><option value="paid">Paid</option></select><input aria-label="Filter by delivery date" type="date" value={due} onChange={e => setDue(e.target.value)}/>{status || payment || due || search ? <button className={styles.textButton} onClick={() => { setSearch(''); setStatus(''); setPayment(''); setDue(''); }}>Clear</button> : null}</div><OrderList orders={filtered} onSelect={setSelected}/></> : null}
 {tab === 'products' ? <><div className={styles.pageHeading}><div><span className={styles.eyebrow}>THE LITTLE MENU</span><h1>Made by you. Loved by all.</h1><p>Add photos, set your prices and decide what’s available.</p></div><button className={styles.primary} onClick={() => setProducts(current => [...current, { id: `new-${Date.now()}`, name: '', description: '', imageUrl: '/images/plum-cake.jpg', active: false, seasonal: false, variants: [250, 500, 1000].map(weightGrams => ({ id: '', weightGrams: weightGrams as 250 | 500 | 1000, pricePaise: null })) }])}>Add product <ShoppingBag size={16}/></button></div><div className={styles.products}>{products.map(product => <ProductEditor key={product.id} product={product} onError={report} onSaved={saved => { setProducts(current => current.map(p => p.id === product.id ? saved : p)); setNotice('Product saved.'); }}/>)}</div></> : null}
 {tab === 'settings' && settings ? <><div className={styles.pageHeading}><div><span className={styles.eyebrow}>MAKE YOURSELF AT HOME</span><h1>The bakery details.</h1><p>Keep payment and delivery information up to date.</p></div></div><SettingsForm settings={settings} onError={report} onSaved={saved => { setSettings(saved); setNotice('Bakery settings saved.'); }}/></> : null}
 </div></main></div>;
}
function OrderList({ orders, onSelect }: {
    orders: Order[];
    onSelect: (order: Order) => void;
}) { return orders.length ? <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Order / customer</th><th>Requested date</th><th>Status</th><th>Payment</th><th>Total</th><th><span className={styles.srOnly}>Open order</span></th></tr></thead><tbody>{orders.map(order => <tr key={order.id} onClick={() => onSelect(order)}><td><button className={styles.orderLink} onClick={e => { e.stopPropagation(); onSelect(order); }}>{order.reference}</button><small>{order.name}</small></td><td>{day(order.deliveryDate)}<small>{label(order.deliveryMethod)}</small></td><td><span className={styles.badge} data-status={order.status}>{label(order.status)}</span></td><td><span className={styles.payment} data-paid={order.paymentStatus === 'paid'}>{order.paymentStatus === 'paid' ? 'Paid' : 'Not paid'}</span><small>{order.paymentMethod.toUpperCase()}</small></td><td>{money(order.totalPaise)}</td><td><ArrowRight size={17}/></td></tr>)}</tbody></table></div> : <div className={styles.empty}><Package size={36} strokeWidth={1}/><h3>No orders here yet.</h3><p>Customer orders will appear here, ready for your next bake.</p></div>; }
function ProductEditor({ product, onSaved, onError }: {
    product: Product;
    onSaved: (product: Product) => void;
    onError: (error: unknown) => void;
}) {
    const [draft, setDraft] = useState(product);
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    async function save(event: React.FormEvent) { event.preventDefault(); setBusy(true); try {
        const isNew = product.id.startsWith('new-');
        const result = await api<{
            product: Product;
        }>(isNew ? '/api/admin/products' : `/api/admin/products/${product.id}`, isNew ? 'POST' : 'PATCH', draft);
        onSaved(result.product);
    }
    catch (error) {
        onError(error);
    }
    finally {
        setBusy(false);
    } }
    async function upload(file?: File) { if (!file)
        return; setUploading(true); try {
        const form = new FormData();
        form.set('file', file);
        const result = await api<{
            url: string;
        }>('/api/admin/uploads', 'POST', form);
        setDraft(current => ({ ...current, imageUrl: result.url }));
    }
    catch (error) {
        onError(error);
    }
    finally {
        setUploading(false);
    } }
    return <form className={styles.productCard} onSubmit={save}><div className={styles.productImage}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={draft.imageUrl} alt={draft.name || 'Product preview'}/><label className={styles.upload}><ImagePlus size={16}/>{uploading ? 'Uploading…' : 'Change photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={e => upload(e.target.files?.[0])}/></label></div><div className={styles.productBody}><label>Product name<input value={draft.name} required maxLength={100} onChange={e => setDraft({ ...draft, name: e.target.value })}/></label><label>Description<textarea value={draft.description} required maxLength={2000} rows={3} onChange={e => setDraft({ ...draft, description: e.target.value })}/></label><div className={styles.prices}>{draft.variants.map((variant, index) => <label key={variant.weightGrams}>{variant.weightGrams === 1000 ? '1 kg' : `${variant.weightGrams} g`} · ₹<input type="number" min="0.01" step="0.01" placeholder="Set price" value={variant.pricePaise === null ? '' : variant.pricePaise / 100} onChange={e => setDraft({ ...draft, variants: draft.variants.map((v, i) => i === index ? { ...v, pricePaise: e.target.value === '' ? null : Math.round(Number(e.target.value) * 100) } : v) })}/></label>)}</div><small className={styles.help}>Leave a price empty to stop orders for that weight.</small><div className={styles.checks}><label><input type="checkbox" checked={draft.active} onChange={e => setDraft({ ...draft, active: e.target.checked })}/> Visible on the menu</label><label><input type="checkbox" checked={draft.seasonal} onChange={e => setDraft({ ...draft, seasonal: e.target.checked })}/> Seasonal special</label></div><button className={styles.primary} disabled={busy || uploading}>{busy ? 'Saving…' : 'Save product'}<Check size={16}/></button></div></form>;
}
function SettingsForm({ settings, onSaved, onError }: {
    settings: BakerySettings;
    onSaved: (settings: BakerySettings) => void;
    onError: (error: unknown) => void;
}) { const [draft, setDraft] = useState(settings); const [busy, setBusy] = useState(false); async function save(event: React.FormEvent) { event.preventDefault(); setBusy(true); try {
    const result = await api<{
        settings: BakerySettings;
    }>('/api/admin/settings', 'PATCH', draft);
    onSaved(result.settings);
}
catch (error) {
    onError(error);
}
finally {
    setBusy(false);
} } return <form className={`${styles.card} ${styles.settingsCard}`} onSubmit={save}><h2>A warm welcome</h2><label>Bakery name<input required value={draft.bakeryName} onChange={e => setDraft({ ...draft, bakeryName: e.target.value })}/></label><label>Pickup address<textarea rows={3} value={draft.pickupAddress} onChange={e => setDraft({ ...draft, pickupAddress: e.target.value })} placeholder="The address customers collect their orders from"/></label><h2>Payment details</h2><p>Customers pay you directly. You verify payments and mark orders paid.</p><div className={styles.twoColumns}><label>UPI ID<input value={draft.upiId} placeholder="your-name@bank" onChange={e => setDraft({ ...draft, upiId: e.target.value })}/></label><label>UPI payee name<input value={draft.upiPayee} placeholder="Name shown in the UPI app" onChange={e => setDraft({ ...draft, upiPayee: e.target.value })}/></label></div><small className={styles.help}>UPI checkout becomes available once your UPI ID is saved. Cash is also available.</small><h2>Time & delivery</h2><div className={styles.twoColumns}><label>Advance notice (days)<input type="number" min="0" max="90" required value={draft.leadTimeDays} onChange={e => setDraft({ ...draft, leadTimeDays: Number(e.target.value) })}/></label><label>Delivery fee · ₹<input type="number" min="0" step="0.01" required value={draft.deliveryFeePaise / 100} onChange={e => setDraft({ ...draft, deliveryFeePaise: Math.round(Number(e.target.value) * 100) })}/></label></div><small className={styles.help}>The fee applies to Porter and direct drop. Pickup is free. Dates follow India time.</small><button className={styles.primary} disabled={busy}>{busy ? 'Saving…' : 'Save bakery details'}<Check size={16}/></button></form>; }
