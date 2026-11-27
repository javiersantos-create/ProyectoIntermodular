import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { questions, Question } from './questions';

export function createGameServer(options: { questionMs?: number; feedbackMs?: number } = {}) {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const players = new Map<string, string>();
  const questionMs = options.questionMs ?? 6000;
  const feedbackMs = options.feedbackMs ?? 1500;
  const rounds = new Map<string, { token: string; question: Question; deadline: number; timer: ReturnType<typeof setTimeout> }>();
  const scheduled = new Map<string, ReturnType<typeof setTimeout>>();
  const positions = new Map<string, number>();
  let generation = 0;
  app.use(express.static(path.resolve(process.cwd(), 'public')));

  const publishPlayers = () => io.emit('players', Array.from(players, ([id, name]) => ({ id, name })));
  const clearQuiz = () => {
    generation++;
    for (const round of rounds.values()) clearTimeout(round.timer);
    for (const timer of scheduled.values()) clearTimeout(timer);
    rounds.clear(); scheduled.clear(); positions.clear();
    io.emit('quiz:waiting');
  };
  const sendQuestion = (id: string, session: number) => {
    if (generation !== session || players.size !== 2 || !players.has(id)) return;
    const index = positions.get(id) ?? 0;
    const question = questions[index % questions.length];
    positions.set(id, index + 1);
    const token = randomUUID();
    const deadline = performance.now() + questionMs;
    const timer = setTimeout(() => finishQuestion(id, token, null), questionMs);
    rounds.set(id, { token, question, deadline, timer });
    io.to(id).emit('quiz:question', { token, text: question.text, category: question.category, options: question.options, durationMs: questionMs });
  };
  const finishQuestion = (id: string, token: string, answer: unknown) => {
    const round = rounds.get(id);
    if (!round || round.token !== token) return;
    clearTimeout(round.timer);
    rounds.delete(id);
    const timedOut = answer === null || performance.now() >= round.deadline;
    const correct = !timedOut && answer === round.question.correctIndex;
    io.to(id).emit('quiz:result', { token, outcome: timedOut ? 'timeout' : correct ? 'correct' : 'incorrect', correctAnswer: round.question.options[round.question.correctIndex] });
    const session = generation;
    const timer = setTimeout(() => { scheduled.delete(id); sendQuestion(id, session); }, feedbackMs);
    scheduled.set(id, timer);
  };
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
      if (players.size === 2) {
        const ids = [...players.keys()];
        positions.set(ids[0], 0);
        positions.set(ids[1], 1);
        ids.forEach((id) => sendQuestion(id, generation));
      }
    });
    socket.on('quiz:answer', (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const { token, index } = data as { token?: unknown; index?: unknown };
      if (typeof token !== 'string' || !Number.isInteger(index) || (index as number) < 0 || (index as number) > 3) return;
      finishQuestion(socket.id, token, index);
    });
    socket.on('disconnect', () => {
      if (players.delete(socket.id)) { clearQuiz(); publishPlayers(); }
    });
  });
  return { httpServer, io };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  createGameServer().httpServer.listen(port, () => console.log(`Trivia Fighter: http://localhost:${port}`));
}
