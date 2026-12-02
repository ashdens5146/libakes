'use client';
import Link from 'next/link';
import { ShoppingBag, ArrowUpRight } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { BakerySettings, Product, User } from '@/lib/types';
import { addCartItem, readCart, type CartItem } from './cart';
import styles from './storefront.module.css';
type Shop = {
    products: Product[];
    settings: BakerySettings | null;
    user: User | null;
    setUser: (user: User | null) => void;
    loading: boolean;
    error: string;
    cart: CartItem[];
    add: (item: CartItem) => void;
    update: (id: string, quantity: number) => void;
    clear: () => void;
};
const ShopContext = createContext<Shop | null>(null);
export async function request<T>(path: string, options?: RequestInit): Promise<T> {
    const response = await fetch(path, { ...options, headers: { 'Content-Type': 'application/json', ...options?.headers } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
        throw new Error(data.error || 'Something went wrong. Please try again.');
    return data as T;
}
export function useShop() {
    const shop = useContext(ShopContext);
    if (!shop)
        throw new Error('Storefront context missing');
    return shop;
}
export function Storefront({ children }: {
    children: ReactNode;
}) {
    const [products, setProducts] = useState<Product[]>([]);
    const [settings, setSettings] = useState<BakerySettings | null>(null);
    const bakeryName = settings?.bakeryName || 'LiBakes';
    const [user, setUser] = useState<User | null>(null);
    const [cart, setCart] = useState<CartItem[]>([]);
    const [ready, setReady] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    useEffect(() => {
        try {
            setCart(readCart(localStorage.getItem('libakes-cart')));
        }
        catch { /* Storage may be disabled. */ }
        setReady(true);
        let active = true;
        Promise.all([request<{
                products: Product[];
            }>('/api/products'), request<{
                settings: BakerySettings;
            }>('/api/settings'), request<{
                user: User | null;
            }>('/api/auth/me')]).then(([catalog, config, auth]) => {
            if (active) {
                setProducts(catalog.products);
                setSettings(config.settings);
                setUser(auth.user);
            }
        }).catch((err: Error) => {
            if (active)
                setError(err.message);
        }).finally(() => {
            if (active)
                setLoading(false);
        });
        return () => { active = false; };
    }, []);
    useEffect(() => {
        if (ready) {
            try {
                localStorage.setItem('libakes-cart', JSON.stringify(cart));
            }
            catch { /* Checkout remains usable without storage. */ }
        }
    }, [cart, ready]);
    const value: Shop = { products, settings, user, setUser, loading, error, cart, add: (item) => setCart((old) => addCartItem(old, item)), update: (id, quantity) => setCart((old) => quantity <= 0 ? old.filter((item) => item.variantId !== id) : old.map((item) => item.variantId === id ? { ...item, quantity: Math.min(quantity, 99) } : item)), clear: () => setCart([]) };
    return <ShopContext.Provider value={value}><div className={styles.site}><header className={styles.header}><Link href="/" className={styles.logo} title={bakeryName}>{bakeryName}<span>by Linet</span></Link><nav aria-label="Main navigation" className={styles.nav}><Link href="/#collection">Our bakes</Link><Link href="/orders">My orders</Link><Link href="/checkout" className={styles.cartLink}><ShoppingBag size={17} aria-hidden="true"/><span>Bag ({cart.reduce((sum, item) => sum + item.quantity, 0)})</span></Link></nav></header><main>{children}</main><footer className={styles.footer}><div><Link href="/" className={styles.footerLogo}>{bakeryName}</Link><p>A little homemade happiness.<br />Baked by Linet, shared with love.</p></div><div><Link href="/#collection">Explore the collection <ArrowUpRight size={15}/></Link><Link href="/orders">Your orders <ArrowUpRight size={15}/></Link><Link href="/account">{user ? 'My account' : 'Sign in'}</Link><span>Homemade with care. Shared with love.</span><small className={styles.photoNote}>Product photos are illustrative. Linet uploads actual photos as available.</small></div></footer></div></ShopContext.Provider>;
}
export function Notice({ children, error = false }: {
    children: ReactNode;
    error?: boolean;
}) { return <p role={error ? 'alert' : 'status'} className={error ? styles.error : styles.notice}>{children}</p>; }
