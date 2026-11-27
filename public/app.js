const socket = io();
const form = document.querySelector('#join-form');
const nameInput = document.querySelector('#name');
const message = document.querySelector('#message');
const list = document.querySelector('#players');
const count = document.querySelector('#count');
const button = form.querySelector('button');
let myId = null;

socket.on('connect', () => { message.textContent = 'Conectado. Elige tu nombre para entrar.'; button.disabled = false; });
socket.on('disconnect', () => {
  myId = null; list.replaceChildren(); count.textContent = '0 / 2'; form.hidden = false; button.disabled = true;
  message.textContent = 'Conexión perdida. Vuelve a entrar cuando se restablezca.';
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
