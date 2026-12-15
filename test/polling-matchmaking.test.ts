import { test } from 'node:test';
import assert from 'node:assert/strict';
import { io as connectClient, Socket } from 'socket.io-client';
import { createGameServer } from '../src/server';
import { questions } from '../src/questions';
const next = <T>(socket: Socket, event: string) => new Promise<T>(resolve => socket.once(event, resolve));
const emit = <T>(socket: Socket, event: string, value: unknown): Promise<T> => new Promise(resolve => socket.emit(event, value, resolve));
test('dos jugadores se emparejan y terminan una partida usando solo HTTP long-polling', {timeout: 10000}, async t => {
  const server = createGameServer({damage: 100, feedbackMs: 20, questionMs: 10000, matchMs: 30000});
  await new Promise<void>(resolve => server.httpServer.listen(0, '127.0.0.1', resolve));
  const address = server.httpServer.address(); assert(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  const sockets = [connectClient(url,{forceNew:true,transports:['polling']}), connectClient(url,{forceNew:true,transports:['polling']})];
  t.after(() => {sockets.forEach(s => s.disconnect()); server.io.close();});
  await Promise.all(sockets.map(s => new Promise<void>((resolve, reject) => {s.once('connect', resolve);s.once('connect_error', reject);}))); 
  for (const [i,s] of sockets.entries()) {
    assert.equal(s.io.engine.transport.name, 'polling');
    const result = await emit<{ok:boolean;id:string}>(s,'join',{name:`Jugador ${i+1}`,mode:'online'});
    assert.equal(result.ok,true);
  }
  const started = next<{players:Array<{name:string;id:string}>}>(sockets[0], 'match:started');
  const question = next<{text:string;token:string;options:string[]}>(sockets[0], 'quiz:question');
  assert.equal((await emit<{ok:boolean}>(sockets[0], 'character:select','atlas')).ok,true);
  assert.equal((await emit<{ok:boolean}>(sockets[1], 'character:select','valeria')).ok,true);
  const match=await started; assert.deepEqual(match.players.map(p=>p.name),['Jugador 1','Jugador 2']);
  const q=await question; const original=questions.find(item=>item.text===q.text); assert.ok(original);
  const finished0=next<{winnerId:string}>(sockets[0], 'match:finished');
  const finished1=next<{winnerId:string}>(sockets[1], 'match:finished');
  sockets[0].emit('quiz:answer',{token:q.token,index:q.options.indexOf(original.options[original.correctIndex])});
  const [a,b]=await Promise.all([finished0,finished1]); assert.equal(a.winnerId,match.players[0].id); assert.equal(b.winnerId,a.winnerId);
});
