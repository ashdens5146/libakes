import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export class AppError extends Error {
    constructor(message: string, public status = 400) { super(message); }
}
export type Actor = {
    id: string;
    name: string;
    email: string;
    role: 'admin' | 'customer';
};
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const now = () => new Date().toISOString();
const text = (value: unknown, name: string, min = 1, max = 500) => { if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max)
    throw new AppError(`${name} is required (${min}–${max} characters).`); return value.trim(); };
const email = (value: unknown) => { const result = text(value, 'Email', 3, 254).toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result))
    throw new AppError('Enter a valid email.'); return result; };
const integer = (value: unknown, name: string, min: number, max: number) => { if (!Number.isSafeInteger(value) || Number(value) < min || Number(value) > max)
    throw new AppError(`Invalid ${name}.`); return Number(value); };
const defaultSettings = { bakeryName: 'LiBakes', upiId: '', upiPayee: '', pickupAddress: '', leadTimeDays: 1, deliveryFeePaise: 0 };
export class BakeryService {
    db: DatabaseSync;
    constructor(path: string) {
        mkdirSync(dirname(path), { recursive: true });
        this.db = new DatabaseSync(path);
        this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,user_id TEXT,guest_hash TEXT NOT NULL,idempotency TEXT UNIQUE NOT NULL,input_hash TEXT NOT NULL,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS internal(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS login_attempts(email TEXT PRIMARY KEY,count INTEGER NOT NULL,last_at INTEGER NOT NULL);
 `);
        this.db.prepare('INSERT OR IGNORE INTO settings VALUES(1,?)').run(JSON.stringify(defaultSettings));
        if (!(this.db.prepare('SELECT id FROM products LIMIT 1').get())) {
            for (const [slug, name, description, seasonal] of [['plum-cake', 'Rum Plum Cake', 'A December tradition, baked by Linet with rum-soaked fruits and warm spices.', true], ['brownies', 'Chocolate Brownies', 'Rich, fudgy chocolate brownies, made in small batches.', false]] as const) {
                const product = { id: slug, name, slug, description, imageUrl: `/images/${slug}.jpg`, active: true, seasonal, variants: [250, 500, 1000].map(weightGrams => ({ id: `${slug}-${weightGrams}`, weightGrams, pricePaise: null, isAvailable: true })) };
                this.db.prepare('INSERT INTO products VALUES(?,?)').run(slug, JSON.stringify(product));
            }
        }
    }
    close() { this.db.close(); }
    requireAdmin(actor: Actor | null) { if (!actor || actor.role !== 'admin')
        throw new AppError('Admin access required.', 403); }
    createUser(input: any, role: 'admin' | 'customer' = 'customer'): Actor { const normalized = email(input.email); const name = text(input.name, 'Name', 2, 100); if (typeof input.password !== 'string' || input.password.length < 12 || input.password.length > 256)
        throw new AppError('Password must be 12–256 characters.'); const password = input.password; const salt = randomBytes(16).toString('hex'); const encoded = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`; const id = randomUUID(); try {
        this.db.prepare('INSERT INTO users VALUES(?,?,?,?,?)').run(id, normalized, name, encoded, role);
    }
    catch {
        throw new AppError('An account with this email already exists.', 409);
    } return { id, name, email: normalized, role }; }
    login(address: unknown, password: unknown) { const normalized = email(address); const attempt = this.db.prepare('SELECT * FROM login_attempts WHERE email=?').get(normalized) as any; if (attempt && attempt.count >= 8 && Date.now() - attempt.last_at < 15 * 60 * 1000)
        throw new AppError('Too many attempts. Please try again in 15 minutes.', 429); const row = this.db.prepare('SELECT * FROM users WHERE email=?').get(normalized) as any; let valid = false; if (row && typeof password === 'string' && password.length <= 256) {
        const [salt, stored] = row.password.split(':');
        valid = timingSafeEqual(Buffer.from(stored, 'hex'), scryptSync(password, salt, 64));
    }
    else {
        scryptSync('invalid', 'invalid', 64);
    } if (!valid) {
        this.db.prepare('INSERT INTO login_attempts VALUES(?,1,?) ON CONFLICT(email) DO UPDATE SET count=CASE WHEN last_at < ? THEN 1 ELSE count+1 END,last_at=excluded.last_at').run(normalized, Date.now(), Date.now() - 15 * 60 * 1000);
        throw new AppError('Incorrect email or password.', 401);
    } this.db.prepare('DELETE FROM login_attempts WHERE email=?').run(normalized); const token = randomBytes(32).toString('hex'); this.db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash(token), row.id, Date.now() + 7 * 86400000); return { user: { id: row.id, name: row.name, email: row.email, role: row.role } as Actor, token }; }
    getSession(token?: string): Actor | null { if (!token)
        return null; const row = this.db.prepare('SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?').get(hash(token), Date.now()); return row ? row as Actor : null; }
    logout(token?: string) { if (token)
        this.db.prepare('DELETE FROM sessions WHERE token=?').run(hash(token)); }
    listProducts(admin = false): any[] { const all = this.db.prepare('SELECT data FROM products').all().map((r: any) => JSON.parse(r.data)); return admin ? all : all.filter(p => p.active); }
    updateProduct(id: string, input: any, actor: Actor | null) { this.requireAdmin(actor); const existing = this.db.prepare('SELECT data FROM products WHERE id=?').get(id) as any; const old = existing ? JSON.parse(existing.data) : { id, slug: id, variants: [250, 500, 1000].map(weightGrams => ({ id: `${id}-${weightGrams}`, weightGrams, pricePaise: null, isAvailable: true })), imageUrl: '/images/plum-cake.jpg', active: false, seasonal: false }; const merged = { ...old, ...input, id, slug: old.slug }; merged.name = text(merged.name, 'Product name', 2, 100); merged.description = text(merged.description, 'Description', 1, 2000); if (typeof merged.active !== 'boolean' || typeof merged.seasonal !== 'boolean')
        throw new AppError('Invalid product availability.'); if (typeof merged.imageUrl !== 'string' || !/^\/(images|api\/uploads)\/[a-zA-Z0-9._-]+$/.test(merged.imageUrl))
        throw new AppError('Choose an uploaded product image.'); if (!Array.isArray(merged.variants) || merged.variants.length !== 3)
        throw new AppError('Provide all three weights.'); merged.variants = [250, 500, 1000].map(weight => { const v = merged.variants.find((entry: any) => entry.weightGrams === weight); if (!v)
        throw new AppError('Provide 250g, 500g and 1kg variants.'); return { id: `${id}-${weight}`, weightGrams: weight, pricePaise: v.pricePaise === null ? null : integer(v.pricePaise, 'price', 1, 100000000), isAvailable: v.isAvailable !== false }; }); this.db.prepare('INSERT INTO products VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(id, JSON.stringify(merged)); return merged; }
    getSettings() { return JSON.parse((this.db.prepare('SELECT data FROM settings WHERE id=1').get() as any).data); }
    updateSettings(input: any, actor: Actor | null) { this.requireAdmin(actor); const old = this.getSettings(); const result = { ...old }; for (const key of ['bakeryName', 'upiId', 'upiPayee', 'pickupAddress'])
        if (key in input) {
            if (typeof input[key] !== 'string' || input[key].length > 500)
                throw new AppError(`Invalid ${key}.`);
            result[key] = input[key].trim();
        } if (result.upiId && !/^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(result.upiId))
        throw new AppError('Enter a valid UPI ID.'); if ('leadTimeDays' in input)
        result.leadTimeDays = integer(input.leadTimeDays, 'lead time', 0, 90); if ('deliveryFeePaise' in input)
        result.deliveryFeePaise = integer(input.deliveryFeePaise, 'delivery fee', 0, 10000000); this.db.prepare('UPDATE settings SET data=? WHERE id=1').run(JSON.stringify(result)); return result; }
    createOrder(input: any, actor: Actor | null): {
        order: any;
        guestToken?: string;
    } {
        const name = text(input.name, 'Name', 2, 100);
        const address = text(input.address, 'Address', 5, 1000);
        const contactEmail = email(input.email);
        const phone = text(input.phone, 'Phone', 8, 20);
        const phoneDigits = phone.replace(/\D/g, '');
        if (!/^[+\d\s()-]{8,20}$/.test(phone) || phoneDigits.length < 8 || phoneDigits.length > 15)
            throw new AppError('Enter a valid phone number.');
        if (!['pickup', 'porter', 'direct_drop'].includes(input.deliveryMethod))
            throw new AppError('Choose a delivery method.');
        if (!['upi', 'cash'].includes(input.paymentMethod))
            throw new AppError('Choose UPI or cash.');
        const settings = this.getSettings();
        const deliveryDate = text(input.deliveryDate, 'Requested date', 10, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate) || Number.isNaN(Date.parse(deliveryDate)) || new Date(deliveryDate).toISOString().slice(0, 10) !== deliveryDate)
            throw new AppError('Enter a valid requested date.');
        const indiaToday = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
        const earliest = new Date(Date.parse(indiaToday) + settings.leadTimeDays * 86400000).toISOString().slice(0, 10);
        const latest = new Date(Date.parse(indiaToday) + 366 * 86400000).toISOString().slice(0, 10);
        if (deliveryDate > latest)
            throw new AppError('Choose a delivery date within the next year.');
        if (deliveryDate < earliest)
            throw new AppError(`Choose a delivery date on or after ${earliest}.`);
        const transactionId = typeof input.transactionId === 'string' ? input.transactionId.trim() : '';
        if (transactionId.length > 100)
            throw new AppError('Transaction reference is too long.');
        if (input.paymentMethod === 'upi' && !settings.upiId)
            throw new AppError('UPI details are not configured. Please choose cash.');
        if (input.paymentMethod === 'upi' && transactionId.length < 4)
            throw new AppError('Enter your UPI transaction reference (at least 4 characters).');
        const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
        if (notes.length > 1000)
            throw new AppError('Notes are too long.');
        if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 50)
            throw new AppError('Add at least one product.');
        const key = text(input.idempotencyKey, 'Idempotency key', 8, 100);
        const expectedTotalPaise = integer(input.expectedTotalPaise, 'expected total', 1, Number.MAX_SAFE_INTEGER);
        const inputHash = hash(JSON.stringify({ name, address, contactEmail, phone, deliveryMethod: input.deliveryMethod, paymentMethod: input.paymentMethod, deliveryDate, transactionId, notes, expectedTotalPaise, items: input.items, userId: actor?.id ?? null }));
        const previous = this.db.prepare('SELECT * FROM orders WHERE idempotency=?').get(key) as any;
        if (previous) {
            if (previous.input_hash !== inputHash)
                throw new AppError('Idempotency key was already used for a different order.', 409);
            const order = JSON.parse(previous.data);
            const guestToken = hash(`${key}:${previous.id}:${process.env.GUEST_TOKEN_SECRET || this.secret()}`);
            return { order, ...(!actor ? { guestToken } : {}) };
        }
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const products = this.listProducts();
            const seen = new Set();
            const items = input.items.map((entry: any) => { if (!entry || typeof entry.variantId !== 'string')
                throw new AppError('Invalid order item.'); if (seen.has(entry.variantId))
                throw new AppError('Combine duplicate products in your basket.'); seen.add(entry.variantId); const product = products.find(p => p.variants.some((v: any) => v.id === entry.variantId)); const variant = product?.variants.find((v: any) => v.id === entry.variantId); if (!variant || !variant.isAvailable || variant.pricePaise === null)
                throw new AppError('A product is not available. Please refresh your basket.'); const quantity = integer(entry.quantity, 'quantity', 1, 100); return { productId: product.id, variantId: variant.id, productName: product.name, imageUrl: product.imageUrl, weightGrams: variant.weightGrams, quantity, unitPricePaise: variant.pricePaise, lineTotalPaise: quantity * variant.pricePaise }; });
            const subtotalPaise = items.reduce((s: number, i: any) => s + i.lineTotalPaise, 0);
            const deliveryFeePaise = input.deliveryMethod === 'pickup' ? 0 : settings.deliveryFeePaise;
            if (subtotalPaise + deliveryFeePaise !== expectedTotalPaise) {
                throw new AppError('Prices or delivery fees changed. Refresh your bag before placing the order. If you already paid by UPI, contact Linet before paying again.', 409);
            }
            const id = randomUUID();
            const guestToken = hash(`${key}:${id}:${process.env.GUEST_TOKEN_SECRET || this.secret()}`);
            const order = { id, reference: `LB-${new Date().getUTCFullYear()}-${randomBytes(4).toString('hex').toUpperCase()}`, userId: actor?.id ?? null, name, email: contactEmail, phone, address, deliveryDate, deliveryMethod: input.deliveryMethod, paymentMethod: input.paymentMethod, paymentStatus: 'unpaid', transactionId, status: 'pending', notes, items, subtotalPaise, deliveryFeePaise, totalPaise: subtotalPaise + deliveryFeePaise, createdAt: now(), updatedAt: now(), events: [{ id: randomUUID(), createdAt: now(), message: 'Order placed' }] };
            this.db.prepare('INSERT INTO orders VALUES(?,?,?,?,?,?)').run(id, actor?.id ?? null, hash(guestToken), key, inputHash, JSON.stringify(order));
            this.db.exec('COMMIT');
            return { order, ...(!actor ? { guestToken } : {}) };
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    private secret() { this.db.prepare('INSERT OR IGNORE INTO internal VALUES(?,?)').run('guest-secret', randomBytes(32).toString('hex')); return (this.db.prepare('SELECT value FROM internal WHERE key=?').get('guest-secret') as any).value; }
    getOrder(id: string, actor: Actor | null, token?: string) { const row = this.db.prepare('SELECT * FROM orders WHERE id=?').get(id) as any; if (!row || !(actor?.role === 'admin' || (actor && row.user_id === actor.id) || (token && timingSafeEqual(Buffer.from(hash(token)), Buffer.from(row.guest_hash)))))
        throw new AppError('Order not found.', 404); return JSON.parse(row.data); }
    listOrders(actor: Actor | null) { if (!actor)
        throw new AppError('Sign in to view your orders.', 401); const rows = actor.role === 'admin' ? this.db.prepare('SELECT data FROM orders ORDER BY rowid DESC').all() : this.db.prepare('SELECT data FROM orders WHERE user_id=? ORDER BY rowid DESC').all(actor.id); return rows.map((r: any) => JSON.parse(r.data)); }
    updateOrder(id: string, input: any, actor: Actor | null) { this.requireAdmin(actor); const order = this.getOrder(id, actor); const events = []; if ('status' in input) {
        if (!['pending', 'accepted', 'baking', 'baked', 'out_for_delivery', 'delivered', 'cancelled'].includes(input.status))
            throw new AppError('Invalid order status.');
        if (order.status !== input.status)
            events.push(`Order ${input.status.replaceAll('_', ' ')}`);
        order.status = input.status;
    } if ('paymentStatus' in input) {
        if (!['paid', 'unpaid'].includes(input.paymentStatus))
            throw new AppError('Invalid payment status.');
        if (order.paymentStatus !== input.paymentStatus)
            events.push(`Payment marked ${input.paymentStatus}`);
        order.paymentStatus = input.paymentStatus;
    } if ('paymentMethod' in input) {
        if (!['upi', 'cash'].includes(input.paymentMethod))
            throw new AppError('Invalid payment method.');
        order.paymentMethod = input.paymentMethod;
    } if ('transactionId' in input)
        order.transactionId = typeof input.transactionId === 'string' ? input.transactionId.slice(0, 100) : ''; order.updatedAt = now(); for (const message of events)
        order.events.push({ id: randomUUID(), createdAt: now(), message }); this.db.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(order), id); return order; }
}
export function validateImage(data: Buffer, type: string): string { if (data.length > 5 * 1024 * 1024)
    throw new AppError('Image must be under 5 MB.'); if (type === 'image/png' && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'png'; if (type === 'image/jpeg' && data[0] === 255 && data[1] === 216 && data[2] === 255)
    return 'jpg'; if (type === 'image/webp' && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP')
    return 'webp'; throw new AppError('Upload a valid JPEG, PNG or WebP image.'); }
