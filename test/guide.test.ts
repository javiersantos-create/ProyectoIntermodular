import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function setup(native = true) {
  const handlers = new Map<string, () => void>();
  const buttons = [0, 1, 2].map(i => ({ addEventListener(event: string, handler: () => void) { handlers.set(`${i}:${event}`, handler); } }));
  let opened = false;
  let cancel: (event: { preventDefault(): void }) => void = () => {};
  const dialog: any = {
    get open() { return opened; },
    hasAttribute: () => opened,
    setAttribute: () => { opened = true; },
    removeAttribute: () => { opened = false; },
    addEventListener(_event: string, handler: typeof cancel) { cancel = handler; },
  };
  if (native) {
    dialog.showModal = () => { opened = true; };
    dialog.close = () => { opened = false; };
  }
  const scope = vm.createContext({});
  vm.runInContext(readFileSync('public/guide.js', 'utf8'), scope);
  const guide = scope.createGameGuide(dialog, buttons.slice(0, 2), buttons[2]);
  return { handlers, guide, dialog, cancel: () => { let prevented = false; cancel({ preventDefault() { prevented = true; } }); return prevented; } };
}

test('la guía se abre desde ambos botones y se cierra con su botón o desde la aplicación', () => {
  const x = setup();
  x.handlers.get('0:click')!(); assert.equal(x.dialog.open, true); assert.equal(x.guide.isOpen(), true);
  x.handlers.get('0:click')!(); assert.equal(x.dialog.open, true);
  x.handlers.get('2:click')!(); assert.equal(x.dialog.open, false);
  x.handlers.get('1:click')!(); assert.equal(x.dialog.open, true);
  x.guide.close(); assert.equal(x.dialog.open, false); assert.equal(x.guide.isOpen(), false);
});

test('Escape cierra el diálogo y evita una segunda acción predeterminada', () => {
  const x = setup(); x.handlers.get('0:click')!();
  assert.equal(x.cancel(), true); assert.equal(x.dialog.open, false);
});

test('la guía también puede abrirse y cerrarse sin la API de diálogo modal', () => {
  const x = setup(false); x.handlers.get('1:click')!();
  assert.equal(x.dialog.open, true); x.guide.close(); assert.equal(x.dialog.open, false);
});
