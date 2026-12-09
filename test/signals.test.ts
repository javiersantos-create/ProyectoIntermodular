import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { io as client } from 'socket.io-client';

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  test(`el proceso cierra con ${signal} durante una partida y conserva las cuentas`, { timeout: 10000 }, async (t) => {
    const dataDir = mkdtempSync(path.join(tmpdir(), 'trivia-signal-'));
    const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
      cwd: process.cwd(), env: { ...process.env, PORT: '0', TRIVIA_DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); rmSync(dataDir, { recursive: true, force: true }); });
    let output = '', errors = '';
    child.stderr.on('data', chunk => { errors += String(chunk); });
    const port = await new Promise<number>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('El servidor no inició a tiempo')), 5000);
      child.once('error', error => { clearTimeout(timeout); reject(error); });
      child.once('exit', () => { clearTimeout(timeout); reject(new Error('El servidor terminó antes de iniciar')); });
      child.stdout.on('data', chunk => {
        output += String(chunk);
        const match = output.match(/Trivia Fighter: http:\/\/localhost:(\d+)/);
        if (match) { clearTimeout(timeout); resolve(Number(match[1])); }
      });
    });
    const url = `http://127.0.0.1:${port}`;
    const response = await fetch(`${url}/api/auth/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'testsenal', password: 'contraseña segura 123' }) });
    assert.equal(response.status, 201);
    const cookie = response.headers.get('set-cookie')!.split(';')[0];
    const socket = client(url, { forceNew: true, reconnection: false, extraHeaders: { cookie } });
    t.after(() => socket.disconnect());
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    const joined = await new Promise<{ok: boolean}>(resolve => socket.emit('join', { name: 'test', mode: 'bot' }, resolve)); assert.equal(joined.ok, true);
    const started = new Promise<void>(resolve => socket.once('match:started', () => resolve()));
    const selected = await new Promise<{ok: boolean}>(resolve => socket.emit('character:select', 'valeria', resolve)); assert.equal(selected.ok, true); await started;
    const disconnected = new Promise<void>(resolve => socket.once('disconnect', () => resolve()));
    const exited = new Promise<{code: number | null; signal: NodeJS.Signals | null}>(resolve => child.once('exit', (code, endedBy) => resolve({ code, signal: endedBy })));
    assert.equal(child.kill(signal), true);
    assert.deepEqual(await exited, { code: 0, signal: null });
    await disconnected;
    assert.match(output, /Servidor cerrado\./);
    assert.doesNotMatch(errors, /No se pudo guardar|No se pudo cerrar/);
    const db = new DatabaseSync(path.join(dataDir, 'accounts.sqlite'));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get()?.n, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM match_history').get()?.n, 0);
    db.close();
  });
}
