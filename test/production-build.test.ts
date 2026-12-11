import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { io as connectClient, Socket } from 'socket.io-client';

test('la compilación del servidor arranca sin tsx y sirve la aplicación', { timeout: 30000 }, async (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'trivia-build-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = path.join(dir, 'dist');
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.build.json', '--outDir', output], { cwd: process.cwd(), timeout: 20000, stdio: 'pipe' });
  const child = spawn(process.execPath, [path.join(output, 'server.js')], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'production', NODE_PATH: path.join(process.cwd(), 'node_modules'), TRIVIA_DATA_DIR: path.join(dir, 'datos'), TRIVIA_HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  let outputText = '', errorText = '';
  child.stderr.setEncoding('utf8'); child.stderr.on('data', chunk => { errorText += chunk; });
  const port = await new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`El servidor no arrancó: ${errorText}`)), 10000);
    child.stdout.setEncoding('utf8'); child.stdout.on('data', chunk => {
      outputText += chunk;
      const match = outputText.match(/Trivia Fighter: http:\/\/localhost:(\d+)/);
      if (match) { clearTimeout(timer); resolve(Number(match[1])); }
    });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`El servidor salió con código ${code}: ${errorText}`)); });
  });
  const url = `http://127.0.0.1:${port}`;
  assert.equal((await fetch(url)).status, 200);
  const response = await fetch(`${url}/api/auth/me`);
  assert.equal(response.status, 200);
  assert.equal(((await response.json()) as { guestTrialAvailable: boolean }).guestTrialAvailable, true);
  const responseB = await fetch(`${url}/api/auth/me`);
  const cookies = [response, responseB].map(item => item.headers.get('set-cookie')!.split(';')[0]);
  const sockets: Socket[] = [];
  t.after(() => sockets.forEach(socket => socket.disconnect()));
  const connect = async (cookie: string) => {
    const socket = connectClient(url, { forceNew: true, reconnection: false, extraHeaders: { cookie } });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => { socket.once('connect', resolve); socket.once('connect_error', reject); });
    return socket;
  };
  const emit = <T>(socket: Socket, event: string, value: unknown) => new Promise<T>((resolve, reject) => {
    socket.timeout(3000).emit(event, value, (error: Error | null, result: T) => error ? reject(error) : resolve(result));
  });
  const first = await connect(cookies[0]), second = await connect(cookies[1]);
  const created = await emit<{ ok: boolean; id: string; roomCode: string }>(first, 'join', { name: 'Jugador Uno', mode: 'private-create' });
  assert.equal(created.ok, true);
  const joined = await emit<{ ok: boolean; id: string }>(second, 'join', { name: 'Jugador Dos', mode: 'private-join', code: created.roomCode });
  assert.equal(joined.ok, true); assert.notEqual(created.id, joined.id);
  const question = new Promise<{ text: string }>(resolve => first.once('quiz:question', resolve));
  assert.equal((await emit<{ ok: boolean }>(first, 'character:select', 'valeria')).ok, true);
  assert.equal((await emit<{ ok: boolean }>(second, 'character:select', 'atlas')).ok, true);
  assert.ok((await question).text);
  sockets.forEach(socket => socket.disconnect());
  child.kill('SIGTERM');
  await new Promise<void>(resolve => child.once('exit', () => resolve()));
  assert.equal(child.exitCode, 0);
});
