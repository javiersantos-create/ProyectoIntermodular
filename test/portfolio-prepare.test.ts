import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const { prepare } = require('../tools/prepare-portfolio.cjs');

test('la integración crea una copia con tarjeta, idiomas y enlace sin alterar los originales', t => {
  const root = mkdtempSync(path.join(tmpdir(), 'trivia-portfolio-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = path.join(root, 'original'), target = path.join(root, 'propuesta'); mkdirSync(source);
  const html = '<div class="projectes-grella"><div class="targeta-projecte" data-categoria="web">Original</div></div>';
  const js = 'const traduccions = { ca: {\n "p1.cat": "Web" }, es: {\n "p1.cat": "Web" }, en: {\n "p1.cat": "Web" } };';
  for (const [name, text] of Object.entries({ 'index.html': html, 'javier.js': js, 'javier.css': '.boto-principal {}' })) writeFileSync(path.join(source, name), text);
  prepare(source, target, 'https://juego.example/');
  assert.equal(readFileSync(path.join(source, 'index.html'), 'utf8'), html);
  const output = readFileSync(path.join(target, 'index.html'), 'utf8');
  assert.match(output, /Trivia Fighter/); assert.match(output, /href="https:\/\/juego\.example\/"/); assert.match(output, /Original/);
  assert.equal((readFileSync(path.join(target, 'javier.js'), 'utf8').match(/"p5\.play"/g) || []).length, 3);
  assert.throws(() => prepare(source, target, 'https://juego.example/'), /ya existe/);
  const invalid = path.join(root, 'invalid');
  assert.throws(() => prepare(source, invalid, 'http://juego.example/'), /HTTPS/); assert.equal(existsSync(invalid), false);
  assert.throws(() => prepare(target, path.join(root, 'duplicada'), 'https://juego.example/'), /ya parece incluir/);
  writeFileSync(path.join(source, 'javier.js'), 'const traduccions = { en: { \"p1.cat\": \"Web\" } };');
  const changed = path.join(root, 'estructura-distinta');
  assert.throws(() => prepare(source, changed, 'https://juego.example/'), /idioma/); assert.equal(existsSync(changed), false);
});
