import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';

export function createGameServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const players = new Map<string, string>();
  app.use(express.static(path.resolve(process.cwd(), 'public')));

  const publishPlayers = () => io.emit('players', Array.from(players, ([id, name]) => ({ id, name })));
  io.on('connection', (socket) => {
    socket.on('join', (rawName: unknown, ack: unknown) => {
      if (typeof ack !== 'function') return;
      if (players.has(socket.id)) return ack({ ok: false, error: 'Ya estás en la sala.' });
      if (typeof rawName !== 'string') return ack({ ok: false, error: 'Escribe un nombre válido.' });
      const name = rawName.trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > 20 || /[\u0000-\u001f\u007f]/.test(name))
        return ack({ ok: false, error: 'El nombre debe tener entre 2 y 20 caracteres.' });
      if (players.size >= 2) return ack({ ok: false, error: 'La sala está completa.' });
      if ([...players.values()].some((existing) => existing.toLocaleLowerCase('es') === name.toLocaleLowerCase('es')))
        return ack({ ok: false, error: 'Ese nombre ya está en uso.' });
      players.set(socket.id, name);
      ack({ ok: true, id: socket.id });
      publishPlayers();
    });
    socket.on('disconnect', () => {
      if (players.delete(socket.id)) publishPlayers();
    });
  });
  return { httpServer, io };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createGameServer().httpServer.listen(port, () => console.log(`Trivia Fighter: http://localhost:${port}`));
}
