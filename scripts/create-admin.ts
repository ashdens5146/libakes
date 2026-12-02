import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { join, resolve } from 'node:path';
import { BakeryService } from '../lib/server/service';
async function main() {
    const rl = createInterface({ input: stdin, output: stdout });
    try {
        const name = process.env.ADMIN_NAME || await rl.question('Admin name: ');
        const email = process.env.ADMIN_EMAIL || await rl.question('Admin email: ');
        let password = process.env.ADMIN_PASSWORD;
        if (!password) {
            if (!stdin.isTTY)
                throw new Error('Set ADMIN_PASSWORD when running without a terminal.');
            stdout.write('Password (at least 12 characters, hidden): ');
            rl.close();
            stdin.setRawMode(true);
            stdin.resume();
            password = await new Promise<string>((resolve, reject) => { let value = ''; const listen = (chunk: Buffer) => { for (const char of chunk.toString()) {
                if (char === '\u0003') {
                    stdin.off('data', listen);
                    stdin.setRawMode(false);
                    stdin.pause();
                    reject(new Error('Cancelled.'));
                    return;
                }
                if (char === '\r' || char === '\n') {
                    stdin.off('data', listen);
                    stdin.setRawMode(false);
                    stdin.pause();
                    stdout.write('\n');
                    resolve(value);
                    return;
                }
                if (char === '\u007f') {
                    value = value.slice(0, -1);
                }
                else
                    value += char;
            } }; stdin.on('data', listen); });
        }
        const db = new BakeryService(join(resolve(process.env.LIBAKES_DATA_DIR || 'data'), 'libakes.db'));
        try {
            const user = db.createUser({ name, email, password }, 'admin');
            console.log(`Admin created for ${user.email}. Sign in at /admin.`);
        }
        finally {
            db.close();
        }
    }
    finally {
        rl.close();
    }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
