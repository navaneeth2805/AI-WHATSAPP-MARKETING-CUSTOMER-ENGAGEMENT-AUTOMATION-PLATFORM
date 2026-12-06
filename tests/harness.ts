import { Readable } from 'node:stream';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
process.env.RELAY_TEST = '1';
process.env.RELAY_DATA = mkdtempSync(tmpdir() + '/relay-');
process.env.RELAY_MASTER_KEY = '0123456789abcdef'.repeat(3);
const { server } = await import('../server.ts');
export function client() {
    let cookie = '';
    return async (path: string, data?: any, headers: any = {}) => new Promise<any>((resolve, reject) => {
        const req: any = Readable.from(data === undefined ? [] : [Buffer.from(typeof data === 'string' ? data : JSON.stringify(data))]);
        Object.assign(req, { method: data === undefined ? 'GET' : 'POST', url: path, headers: { host: '127.0.0.1:4386', 'content-type': 'application/json', cookie, ...headers }, socket: { remoteAddress: 'test' } });
        let status = 200, h: any = {};
        const res = { setHeader(k: string, v: string) { h[k] = v; if (k === 'Set-Cookie')
                cookie = v.split(';')[0]; }, writeHead(n: number, o: any) { status = n; Object.assign(h, o); }, end(body: any) { resolve({ body, status, headers: h, json: () => JSON.parse(body) }); } };
        Promise.resolve(server.listeners('request')[0](req, res as any)).catch(reject);
    });
}
