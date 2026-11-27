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

socket.on('connect', () => { message.textContent = 'Conectado. Elige tu nombre para entrar.'; button.disabled = false; });
socket.on('disconnect', () => {
  clearInterval(interval); quiz.hidden = true;
  myId = null; list.replaceChildren(); count.textContent = '0 / 2'; form.hidden = false; button.disabled = true;
  message.textContent = 'Conexión perdida. Vuelve a entrar cuando se restablezca.';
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
    myId = result.id; form.hidden = true;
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
