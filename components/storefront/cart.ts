export type CartItem = {
    variantId: string;
    quantity: number;
};
export function addCartItem(items: CartItem[], item: CartItem): CartItem[] {
    const exists = items.some((entry) => entry.variantId === item.variantId);
    return exists ? items.map((entry) => entry.variantId === item.variantId ? { ...entry, quantity: Math.min(99, entry.quantity + item.quantity) } : entry) : [...items, item];
}
export function readCart(raw: string | null): CartItem[] {
    try {
        const value: unknown = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(value))
            return [];
        return value.filter((item): item is CartItem => Boolean(item && typeof item.variantId === 'string' && Number.isInteger(item.quantity) && item.quantity > 0 && item.quantity <= 99)).map(({ variantId, quantity }) => ({ variantId, quantity }));
    }
    catch {
        return [];
    }
}
export function earliestDeliveryDate(days: number, now = new Date()): string {
    const india = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
    const date = new Date(`${india}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Math.max(0, days));
    return date.toISOString().slice(0, 10);
}
export function money(paise: number): string { return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: paise % 100 === 0 ? 0 : 2 }).format(paise / 100); }
export function weight(grams: number): string { return grams === 1000 ? '1 kg' : `${grams} g`; }
export function checkoutAttempt(fingerprint: string, previous: string | null, createKey: () => string): {
    fingerprint: string;
    key: string;
} {
    try {
        const value: unknown = previous ? JSON.parse(previous) : null;
        if (value && typeof value === 'object' && 'fingerprint' in value && value.fingerprint === fingerprint && 'key' in value && typeof value.key === 'string' && value.key.length >= 8 && value.key.length <= 100)
            return { fingerprint, key: value.key };
    }
    catch { /* An invalid stored attempt must not block checkout. */ }
    return { fingerprint, key: createKey() };
}
export function readCheckoutContact(form: FormData) {
    const value = (field: string) => {
        const entry = form.get(field);
        return typeof entry === 'string' ? entry : '';
    };
    return { name: value('name'), email: value('email'), phone: value('phone'), address: value('address'), deliveryDate: value('deliveryDate'), transactionId: value('transactionId'), notes: value('notes') };
}
