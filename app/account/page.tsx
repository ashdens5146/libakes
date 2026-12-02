'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@/lib/types';
import { Storefront, useShop, request, Notice } from '@/components/storefront/shop';
import styles from '@/components/storefront/storefront.module.css';
function Account() {
    const { user, setUser, loading, error: loadError } = useShop();
    const [mode, setMode] = useState<'login' | 'register'>('login');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [next, setNext] = useState('/orders');
    const router = useRouter();
    useEffect(() => { const params = new URLSearchParams(window.location.search); if (params.get('next') === 'checkout')
        setNext('/checkout'); if (params.get('mode') === 'register')
        setMode('register'); }, []);
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setBusy(true);
        setError('');
        const form = new FormData(event.currentTarget);
        try {
            const result = await request<{
                user: User;
            }>(`/api/auth/${mode}`, { method: 'POST', body: JSON.stringify({ email: form.get('email'), password: form.get('password'), ...(mode === 'register' ? { name: form.get('name') } : {}) }) });
            setUser(result.user);
            router.push(next);
        }
        catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
            setBusy(false);
        }
    }
    async function logout() { setBusy(true); setError(''); try {
        await request('/api/auth/logout', { method: 'POST' });
        setUser(null);
    }
    catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to sign out.');
    }
    finally {
        setBusy(false);
    } }
    if (loading)
        return <div className={styles.page}><Notice>Opening your account…</Notice></div>;
    return <div className={styles.page}><div className={styles.auth}>{user ? <><h1 className={styles.title}>Hello, {user.name}.</h1><p className={styles.pageIntro}>A little space for your sweet moments.</p><div className={styles.panel}><p className={styles.muted}>Signed in as {user.email}</p><Link href="/orders" className={styles.cta}>View my orders</Link>{user.role === 'admin' ? <p><Link href="/admin" className={styles.subtle}>Open bakery admin</Link></p> : null}<div><button type="button" className={styles.subtle} disabled={busy} onClick={logout}>{busy ? 'Signing out…' : 'Sign out'}</button></div></div></> : <><h1 className={styles.title}>{mode === 'login' ? 'Welcome back.' : 'Make yourself at home.'}</h1><p className={styles.pageIntro}>{mode === 'login' ? 'Sign in to see your orders and come back for more.' : 'Create an account to keep all your orders together.'}</p><form onSubmit={submit}><fieldset disabled={busy} style={{ border: 0, padding: 0, margin: 0 }}><div className={styles.fields}>{mode === 'register' ? <label className={styles.field}>Full name<input required name="name" autoComplete="name" maxLength={100} minLength={2}/></label> : null}<label className={styles.field}>Email address<input required name="email" type="email" autoComplete="email" maxLength={254}/></label><label className={styles.field}>Password<input required name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={mode === 'register' ? 12 : 1} maxLength={256}/>{mode === 'register' ? <span className={styles.muted}>Use at least 12 characters.</span> : null}</label></div>{error || loadError ? <Notice error>{error || loadError}</Notice> : null}<button className={styles.cta} type="submit" disabled={busy}>{busy ? 'One moment…' : mode === 'login' ? 'Sign in' : 'Create account'}</button></fieldset></form><div className={styles.authLinks}><button type="button" className={styles.subtle} onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>{mode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}</button></div><p className={styles.muted}>You can also <Link href="/checkout">order as a guest</Link>.</p></>}{user && error ? <Notice error>{error}</Notice> : null}</div></div>;
}
export default function Page() { return <Storefront><Account /></Storefront>; }
