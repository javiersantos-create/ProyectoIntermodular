import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const scope = vm.createContext({ URL, URLSearchParams });
vm.runInContext(readFileSync('public/room-invite.js', 'utf8'), scope);

test('la invitación admite un único código válido y no acepta caracteres ambiguos', () => {
  assert.equal(scope.readRoomInvite('?sala=abc234'), 'ABC234');
  assert.equal(scope.readRoomInvite('?sala=ABC234&sala=DEF234'), null);
  assert.equal(scope.readRoomInvite('?sala=ABO234'), null);
  assert.equal(scope.readRoomInvite('?sala=ABC123'), null);
  assert.equal(scope.readRoomInvite('?sala=%3Cscript%3E'), null);
  assert.equal(scope.readRoomInvite(''), null);
});

test('el enlace conserva el servidor y ruta, pero solo incluye el código de sala', () => {
  assert.equal(scope.createRoomInviteLink('https://juego.example/app?otro=privado#fragmento', 'abc234'), 'https://juego.example/app?sala=ABC234');
  assert.equal(scope.createRoomInviteLink('https://juego.example/', 'OOPS12'), null);
});
