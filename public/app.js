const socket = io();
const form = document.querySelector('#join-form');
const nameInput = document.querySelector('#name');
const message = document.querySelector('#message');
const list = document.querySelector('#players');
const count = document.querySelector('#count');
const button = form.querySelector('button');
let myId = null;
const quiz = document.querySelector('#quiz');
const title = document.querySelector('#question-title');
const category = document.querySelector('#category');
const timerText = document.querySelector('#timer');
const answers = document.querySelector('#answers');
const resultText = document.querySelector('#result');
let interval;
let matchInterval;
const combat = document.querySelector('#combat');
const healthBars = document.querySelector('#health-bars');
const matchTimer = document.querySelector('#match-timer');
const matchResult = document.querySelector('#match-result');
const rematch = document.querySelector('#rematch');
const rematchMessage = document.querySelector('#rematch-message');
const acceptRematch = document.querySelector('#rematch-accept');
const declineRematch = document.querySelector('#rematch-decline');
const secretKey = 'trivia-fighter-session';
let resumeSecret = sessionStorage.getItem(secretKey);

function resetSession(text) {
  clearInterval(interval); clearInterval(matchInterval);
  resumeSecret = null; sessionStorage.removeItem(secretKey); myId = null;
  quiz.hidden = true; combat.hidden = true; rematch.hidden = true;
  list.replaceChildren(); count.textContent = '0 / 2'; form.hidden = false;
  button.disabled = !socket.connected; message.textContent = text; matchResult.textContent = '';
}

function showHealth(players) {
  healthBars.replaceChildren();
  players.forEach((player) => {
    const row = document.createElement('div'); row.className = 'health-row';
    const label = document.createElement('label');
    label.textContent = `${player.name}${player.id === myId ? ' (YO)' : ''}: ${player.health} / 100`;
    const bar = document.createElement('progress'); bar.max = 100; bar.value = player.health;
    bar.setAttribute('aria-label', `Vida de ${player.name}`);
    row.append(label, bar); healthBars.appendChild(row);
  });
}
socket.on('match:started', (match) => {
  combat.hidden = false; rematch.hidden = true; acceptRematch.disabled = false; matchResult.textContent = ''; showHealth(match.players);
  clearInterval(matchInterval);
  const end = performance.now() + match.durationMs;
  const update = () => {
    const seconds = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    matchTimer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  update(); matchInterval = setInterval(update, 250);
});
socket.on('match:resumed', (match) => {
  combat.hidden = false; showHealth(match.players); message.textContent = '¡Los dos jugadores han vuelto!';
  clearInterval(matchInterval);
  const end = performance.now() + match.durationMs;
  const update = () => { const seconds = Math.max(0, Math.ceil((end - performance.now()) / 1000)); matchTimer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; };
  update(); matchInterval = setInterval(update, 250);
});
socket.on('match:paused', (state) => { clearInterval(interval); quiz.hidden = true; message.textContent = state.message; });
socket.on('match:health', (state) => showHealth(state.players));
socket.on('match:finished', (match) => {
  clearInterval(matchInterval); clearInterval(interval); quiz.hidden = true;
  showHealth(match.players);
  const winner = match.players.find((player) => player.id === match.winnerId);
  const reason = match.reason === 'ko' ? '¡K.O.! ' : match.reason === 'abandon' ? 'Abandono. ' : 'Tiempo agotado. ';
  matchResult.textContent = winner ? `${reason}Ganador: ${winner.name}${winner.id === myId ? ' (YO)' : ''}.` : `${reason}¡Empate!`;
  rematch.hidden = false; acceptRematch.disabled = false;
  rematchMessage.textContent = `¿Quieres revancha? Hay ${Math.ceil(match.rematchMs / 1000)} segundos para que ambos acepten.`;
});
socket.on('rematch:status', (state) => {
  rematchMessage.textContent = state.accepted.includes(myId) ? 'Has aceptado. Esperando al rival…' : 'El rival ha pedido revancha. ¿Aceptas?';
});
socket.on('session:closed', (state) => resetSession(state.reason));
acceptRematch.addEventListener('click', () => { acceptRematch.disabled = true; socket.emit('rematch:accept', (result) => { if (!result.ok) acceptRematch.disabled = false; }); });
declineRematch.addEventListener('click', () => socket.emit('rematch:decline'));

socket.on('connect', () => {
  if (!resumeSecret) { message.textContent = 'Conectado. Elige tu nombre para entrar.'; button.disabled = false; return; }
  message.textContent = 'Intentando recuperar tu partida…'; button.disabled = true;
  socket.timeout(5000).emit('session:resume', resumeSecret, (error, result) => {
    if (error || !result.ok) { resetSession('No se pudo recuperar la partida. Vuelve a entrar.'); return; }
    myId = result.id; form.hidden = true; button.disabled = false;
  });
});
socket.on('disconnect', () => {
  clearInterval(interval); quiz.hidden = true; button.disabled = true;
  message.textContent = 'Conexión perdida. Intentando volver a la partida…';
});
socket.on('quiz:waiting', () => { clearInterval(interval); quiz.hidden = true; });
socket.on('quiz:question', (question) => {
  clearInterval(interval); quiz.hidden = false;
  title.textContent = question.text; category.textContent = question.category; resultText.textContent = '';
  answers.replaceChildren();
  const end = performance.now() + question.durationMs;
  const update = () => { timerText.textContent = `Tiempo: ${Math.max(0, Math.ceil((end - performance.now()) / 1000))} s`; };
  update(); interval = setInterval(update, 100);
  question.options.forEach((text, index) => {
    const option = document.createElement('button'); option.type = 'button'; option.textContent = text;
    option.addEventListener('click', () => {
      answers.querySelectorAll('button').forEach((button) => { button.disabled = true; });
      socket.emit('quiz:answer', { token: question.token, index });
    });
    answers.appendChild(option);
  });
});
socket.on('quiz:result', (result) => {
  clearInterval(interval); timerText.textContent = '';
  answers.querySelectorAll('button').forEach((button) => { button.disabled = true; });
  resultText.textContent = result.outcome === 'correct' ? '¡Correcto!' : `${result.outcome === 'timeout' ? 'Tiempo agotado.' : 'Incorrecto.'} Respuesta: ${result.correctAnswer}.`;
});
form.addEventListener('submit', (event) => {
  event.preventDefault(); button.disabled = true;
  socket.timeout(5000).emit('join', nameInput.value, (error, result) => {
    button.disabled = false;
    if (error) { message.textContent = 'El servidor no ha respondido. Inténtalo de nuevo.'; return; }
    if (!result.ok) { message.textContent = result.error; return; }
    myId = result.id; resumeSecret = result.secret; sessionStorage.setItem(secretKey, resumeSecret); form.hidden = true;
  });
});
socket.on('players', (players) => {
  list.replaceChildren(); count.textContent = `${players.length} / 2`;
  players.forEach((player) => {
    const item = document.createElement('li');
    item.textContent = player.name + (player.id === myId ? ' (YO)' : '');
    list.appendChild(item);
  });
  if (myId) message.textContent = players.length === 2 ? '¡Los dos jugadores están conectados!' : 'Esperando a otro jugador…';
});
