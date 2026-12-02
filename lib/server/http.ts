import { join, resolve } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { AppError, BakeryService, validateImage } from './service';
// Runtime data belongs on persistent disk, outside Next's deployment trace.
const dataDir = resolve(/* turbopackIgnore: true */ process.env.LIBAKES_DATA_DIR || 'data');
const globalState = globalThis as typeof globalThis & {
    libakesService?: BakeryService;
};
export const service = globalState.libakesService ?? new BakeryService(join(dataDir, 'libakes.db'));
if (process.env.NODE_ENV !== 'production')
    globalState.libakesService = service;
const cookieName = 'libakes_session';
const cookie = (request: Request) => request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
const json = (value: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
export function assertOrigin(request: Request) {
 const origin = request.headers.get('origin');
 const requestUrl = new URL(request.url);
 const configured = process.env.APP_URL;
 const expected = configured ? new URL(configured).origin : requestUrl.origin;
 if (origin && origin === expected) return;
 // Next dev reconstructs 127.0.0.1 requests using localhost in request.url.
 // Permit only an exact browser Origin/Host match between local addresses,
 // on the same protocol and port. Deployment APP_URL always takes precedence.
 if (!configured && process.env.NODE_ENV !== 'production' && origin) {
  const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
  const host = request.headers.get('host');
  if (host && loopback.has(requestUrl.hostname)) {
   try {
    const incoming = new URL(`${requestUrl.protocol}//${host}`);
    if (incoming.host === host && loopback.has(incoming.hostname) && incoming.port === requestUrl.port && origin === incoming.origin) return;
   } catch { /* Malformed host headers are rejected below. */ }
  }
 }
 throw new AppError('This request must come from the bakery website.', 403);
}

const sessionCookie = (token: string, maxAge = 7 * 86400) => `${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
async function readLimited(request: Request, limit: number) {
    if (Number(request.headers.get('content-length')) > limit)
        throw new AppError('Request is too large.', 413);
    const reader = request.body?.getReader();
    if (!reader)
        return new Uint8Array();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
        const next = await reader.read();
        if (next.done)
            break;
        size += next.value.length;
        if (size > limit) {
            await reader.cancel();
            throw new AppError('Request is too large.', 413);
        }
        chunks.push(next.value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
    }
    return result;
}
async function body(request: Request) { const content = new TextDecoder().decode(await readLimited(request, 100000)); try {
    const value = JSON.parse(content);
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new Error('Invalid object');
    return value;
}
catch {
    throw new AppError('Invalid request data.');
} }
export async function handleApi(request: Request) {
    try {
        const url = new URL(request.url);
        const path = url.pathname.replace(/^\/api\//, '').split('/').filter(Boolean);
        const method = request.method;
        const actor = service.getSession(cookie(request));
        if (method !== 'GET' && method !== 'HEAD')
            assertOrigin(request);
        if (path[0] === 'auth') {
            if (path[1] === 'me' && method === 'GET')
                return json({ user: actor });
            if (path[1] === 'login' && method === 'POST') {
                const input = await body(request);
                const result = service.login(input.email, input.password);
                return json({ user: result.user }, 200, { 'Set-Cookie': sessionCookie(result.token) });
            }
            if (path[1] === 'register' && method === 'POST') {
                const input = await body(request);
                service.createUser(input);
                const result = service.login(input.email, input.password);
                return json({ user: result.user }, 201, { 'Set-Cookie': sessionCookie(result.token) });
            }
            if (path[1] === 'logout' && method === 'POST') {
                service.logout(cookie(request));
                return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
            }
        }
        if (path[0] === 'products' && method === 'GET')
            return json({ products: service.listProducts() });
        if (path[0] === 'settings' && method === 'GET')
            return json({ settings: service.getSettings() });
        if (path[0] === 'orders') {
            if (path[1] && method === 'GET')
                return json({ order: service.getOrder(path[1], actor, url.searchParams.get('token') ?? undefined) });
            if (!path[1] && method === 'GET')
                return json({ orders: service.listOrders(actor) });
            if (!path[1] && method === 'POST')
                return json(service.createOrder(await body(request), actor), 201);
        }
        if (path[0] === 'uploads' && path.length === 2 && method === 'GET') {
            const filename = path[1];
            if (!/^[a-f0-9-]+\.(jpg|png|webp)$/.test(filename))
                throw new AppError('Image not found.', 404);
            const file = join(dataDir, 'uploads', filename);
            if (!existsSync(file))
                throw new AppError('Image not found.', 404);
            const types: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
            return new Response(new Uint8Array(readFileSync(file)), { headers: { 'Content-Type': types[filename.split('.').pop()!], 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'public, max-age=31536000, immutable' } });
        }
        if (path[0] === 'admin') {
            service.requireAdmin(actor);
            if (path[1] === 'products') {
                if (method === 'GET')
                    return json({ products: service.listProducts(true) });
                if (method === 'POST' && !path[2]) {
                    const input = await body(request);
                    return json({ product: service.updateProduct(randomUUID(), input, actor) }, 201);
                }
                if (method === 'PATCH' && path[2])
                    return json({ product: service.updateProduct(path[2], await body(request), actor) });
            }
            if (path[1] === 'orders') {
                if (method === 'GET')
                    return path[2] ? json({ order: service.getOrder(path[2], actor) }) : json({ orders: service.listOrders(actor) });
                if (method === 'PATCH' && path[2])
                    return json({ order: service.updateOrder(path[2], await body(request), actor) });
            }
            if (path[1] === 'settings') {
                if (method === 'GET')
                    return json({ settings: service.getSettings() });
                if (method === 'PATCH')
                    return json({ settings: service.updateSettings(await body(request), actor) });
            }
            if (path[1] === 'uploads' && method === 'POST') {
                if (Number(request.headers.get('content-length')) > 6 * 1024 * 1024)
                    throw new AppError('Image must be under 5 MB.', 413);
                const bytesBody = await readLimited(request, 6 * 1024 * 1024);
                let form: FormData;
                try {
                    form = await new Response(bytesBody, { headers: { 'Content-Type': request.headers.get('content-type') || '' } }).formData();
                }
                catch {
                    throw new AppError('Choose an image file.');
                }
                const file = form.get('file');
                if (!(file instanceof File))
                    throw new AppError('Choose an image.');
                if (file.size > 5 * 1024 * 1024)
                    throw new AppError('Image must be under 5 MB.', 413);
                const bytes = Buffer.from(await file.arrayBuffer());
                const ext = validateImage(bytes, file.type);
                const filename = `${randomUUID()}.${ext}`;
                mkdirSync(join(dataDir, 'uploads'), { recursive: true });
                writeFileSync(join(dataDir, 'uploads', filename), bytes, { flag: 'wx' });
                return json({ url: `/api/uploads/${filename}` }, 201);
            }
        }
        throw new AppError('Not found.', 404);
    }
    catch (error) {
        if (error instanceof AppError)
            return json({ error: error.message }, error.status);
        console.error('Bakery request failed:', error);
        return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
}
