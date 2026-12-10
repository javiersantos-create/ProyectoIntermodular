const socket = io({ autoConnect: false });
const form = document.querySelector('#join-form');
const accountPanel = document.querySelector('#account-panel');
const accountForm = document.querySelector('#account-form');
const accountUsername = document.querySelector('#account-username');
const accountPassword = document.querySelector('#account-password');
const accountCurrent = document.querySelector('#account-current');
const accountName = document.querySelector('#account-name');
const accountMessage = document.querySelector('#account-message');
const accountLogout = document.querySelector('#account-logout');
const historyList = document.querySelector('#history-list');
const historyMessage = document.querySelector('#history-message');
const historyRefresh = document.querySelector('#history-refresh');
const historySummary = document.querySelector('#history-summary');
const historyMode = document.querySelector('#history-mode');
const historyOutcome = document.querySelector('#history-outcome');
let historyRequest = 0;
const nameInput = document.querySelector('#name');
const message = document.querySelector('#message');
const list = document.querySelector('#players');
const count = document.querySelector('#count');
const button = form.querySelector('.entry-button');
const mode = document.querySelector('#mode');
const botLevel = document.querySelector('#bot-level');
const botLevelField = document.querySelector('#bot-level-field');
const botOffer = document.querySelector('#bot-offer');
const offerLevel = document.querySelector('#offer-level');
const acceptBot = document.querySelector('#accept-bot');
const lobbyControls = document.querySelector('#lobby-controls');
const leaveLobby = document.querySelector('#leave-lobby');
const privateCodeField = document.querySelector('#private-code-field');
const privateCodeInput = document.querySelector('#private-code');
const roomInfo = document.querySelector('#room-info');
const roomCodeText = document.querySelector('#room-code');
const roomInviteInput = document.querySelector('#room-invite-link');
const copyRoomCode = document.querySelector('#copy-room-code');
const copyRoomLink = document.querySelector('#copy-room-link');
const copyRoomMessage = document.querySelector('#copy-room-message');
let myId = null;
let joinGeneration = 0, joinPending = false, joinRecoveryMessage = '';
const quiz = document.querySelector('#quiz');
const title = document.querySelector('#question-title');
const category = document.querySelector('#category');
const timerText = document.querySelector('#timer');
const questionProgress = document.querySelector('#question-progress');
const answers = document.querySelector('#answers');
const resultText = document.querySelector('#result');
let interval;
let matchInterval;
let rematchInterval;
let rematchDeadline = 0, rematchGeneration = 0, rematchAccepted = false;
const combat = document.querySelector('#combat');
const healthBars = document.querySelector('#health-bars');
const matchTimer = document.querySelector('#match-timer');
const matchResult = document.querySelector('#match-result');
const matchSummary = document.querySelector('#match-summary');
const resultPlayers = document.querySelector('#result-players');
const showStats = document.querySelector('#show-stats');
const closeStats = document.querySelector('#summary-close');
showStats.addEventListener('click', () => { matchSummary.hidden = false; showStats.setAttribute('aria-expanded', 'true'); closeStats.focus(); });
closeStats.addEventListener('click', () => { matchSummary.hidden = true; showStats.setAttribute('aria-expanded', 'false'); showStats.focus(); });
const summaryPlayers = document.querySelector('#summary-players');
const rematch = document.querySelector('#rematch');
const rematchMessage = document.querySelector('#rematch-message');
const rematchTimer = document.querySelector('#rematch-timer');
const acceptRematch = document.querySelector('#rematch-accept');
const declineRematch = document.querySelector('#rematch-decline');
const characterSelect = document.querySelector('#character-select');
const characterList = document.querySelector('#characters');
const arena = document.querySelector('#arena');
const arenaFlair = document.querySelector('#arena-flair');
const combatImpact = document.querySelector('#combat-impact');
const fighters = document.querySelector('#fighters');
const combatEvent = document.querySelector('#combat-event');
const combatConnection = document.querySelector('#combat-connection');
const powerups = document.querySelector('#powerups');
const powerStatus = document.querySelector('#power-status');
const ultimateProgress = document.querySelector('#ultimate-progress');
const ultimateButton = document.querySelector('#ultimate-button');
const powerLabels = { shield: 'Escudo', lifesteal: 'Robo de vida', fog: 'Niebla' };
const powerDescriptions = { shield: 'Bloquea el siguiente golpe, incluso un especial.', lifesteal: 'El siguiente acierto recupera hasta 10 puntos de vida.', fog: 'Aplica niebla visual al escenario rival durante 2 segundos.' };
let privateState = null, gameActive = false, fogTimer, ultimateTimer, combatEffectTimer;
let characters = [];
let activeStageUrl = null;
const secretKey = 'trivia-fighter-session';
let resumeSecret = sessionStorage.getItem(secretKey);
let account = null;
let guestTrialAvailable = null;
let soundEnabled = false, audioContext = null;
const warmupUI = createWarmupUI(socket, {
  panel: document.querySelector('#warmup'), category: document.querySelector('#warmup-category'),
  question: document.querySelector('#warmup-question'), timer: document.querySelector('#warmup-timer'),
  answers: document.querySelector('#warmup-answers'), result: document.querySelector('#warmup-result'),
  next: document.querySelector('#warmup-next'),
});
const gameGuide = createGameGuide(document.querySelector('#game-guide'), document.querySelectorAll('.guide-open'), document.querySelector('#guide-close'));
const battleMusic = createBattleMusic(window.AudioContext || window.webkitAudioContext);
let musicEnabled = false;
function renderMusic(message = '') {
  document.querySelectorAll('.music-toggle').forEach(button => { const label = `${musicEnabled ? 'Silenciar' : 'Activar'} música`; button.setAttribute('aria-pressed', String(musicEnabled)); button.setAttribute('aria-label', label); button.title = label; button.textContent = '🎵'; });
  document.querySelectorAll('.music-status').forEach(status => { status.textContent = message; });
}
document.querySelectorAll('.music-toggle').forEach(button => button.addEventListener('click', async () => {
  const buttons = document.querySelectorAll('.music-toggle'); buttons.forEach(item => { item.disabled = true; });
  try { musicEnabled = await battleMusic.setEnabled(!musicEnabled); renderMusic(); }
  catch { musicEnabled = false; renderMusic('La música no está disponible en este navegador.'); }
  finally { buttons.forEach(item => { item.disabled = false; }); }
}));

document.querySelectorAll('.music-volume').forEach(slider => slider.addEventListener('input', () => {
  const value = Math.max(0, Math.min(100, Number(slider.value)));
  if (!Number.isFinite(value)) return;
  battleMusic.setVolume(value / 100);
  document.querySelectorAll('.music-volume').forEach(control => { control.value = String(value); });
}));

function renderSound(message = '') {
  document.querySelectorAll('.sound-toggle').forEach(button => { const label = `${soundEnabled ? 'Silenciar' : 'Activar'} sonido`; button.setAttribute('aria-pressed', String(soundEnabled)); button.setAttribute('aria-label', label); button.title = label; button.textContent = soundEnabled ? '🔊' : '🔇'; });
  document.querySelectorAll('.sound-status').forEach(status => { status.textContent = message; });
}
document.querySelectorAll('.sound-toggle').forEach(button => button.addEventListener('click', async () => {
  const buttons = document.querySelectorAll('.sound-toggle'); buttons.forEach(item => { item.disabled = true; });
  try {
    if (soundEnabled) { soundEnabled = false; if (audioContext) await audioContext.suspend(); renderSound(); return; }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('Audio no disponible');
    audioContext = audioContext || new Audio();
    await audioContext.resume();
    if (audioContext.state !== 'running') throw new Error('Audio bloqueado');
    soundEnabled = true; renderSound();
  } catch { soundEnabled = false; renderSound('El sonido no está disponible en este navegador.'); }
  finally { buttons.forEach(item => { item.disabled = false; }); }
}));
function playTone(kind) {
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') return;
  try {
    const oscillator = audioContext.createOscillator(), gain = audioContext.createGain(), now = audioContext.currentTime;
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(kind === 'correct' ? 660 : kind === 'incorrect' ? 220 : kind === 'special' ? 440 : 330, now);
    oscillator.frequency.exponentialRampToValueAtTime(kind === 'correct' ? 880 : kind === 'incorrect' ? 160 : kind === 'special' ? 880 : 190, now + .12);
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.04, now + .01); gain.gain.exponentialRampToValueAtTime(.0001, now + .14);
    oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(now); oscillator.stop(now + .15);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  } catch { /* El combate sigue funcionando si el navegador bloquea audio. */ }
}

function showGuestTrial() {
  if (!account && guestTrialAvailable !== null) accountMessage.textContent = guestTrialAvailable ? 'Puedes iniciar una partida de prueba como invitado.' : 'Ya has iniciado tu partida de prueba. Inicia sesión o crea una cuenta para volver a jugar.';
}

function showAccount(user) {
  historyRequest++;
  account = user; accountForm.hidden = !!user; accountCurrent.hidden = !user;
  accountName.textContent = user ? `Sesión iniciada: @${user.username}` : '';
  nameInput.readOnly = !!user; nameInput.value = user ? `@${user.username}` : '';
  historyList.replaceChildren(); historyMessage.textContent = ''; historySummary.textContent = '';
  if (user) void loadHistory(user);
}
async function loadHistory(user) {
  const request = ++historyRequest;
  historyMessage.textContent = 'Cargando historial…';
  historyList.replaceChildren();
  try {
    const filter = new URLSearchParams({ mode: historyMode.value, outcome: historyOutcome.value });
    const response = await fetch(`/api/auth/history?${filter}`, { cache: 'no-store' });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (account?.id !== user.id || request !== historyRequest) return;
    historyList.replaceChildren();
    const summary = data.summary;
    const answered = summary.correct + summary.incorrect + summary.timeout;
    const accuracy = answered ? `${Math.round(summary.correct * 100 / answered)} %` : 'Sin respuestas';
    historySummary.textContent = `Últimas ${summary.total} partidas guardadas: ${summary.wins} victorias · ${summary.losses} derrotas · ${summary.draws} empates · ${summary.cancelled} sin resultado. Precisión: ${accuracy} · Mejor racha: ${summary.bestStreak}.`;
    const outcomes = { win: 'Victoria', loss: 'Derrota', draw: 'Empate', cancelled: 'Sin resultado' };
    const reasons = { ko: 'K.O.', time: 'Tiempo', abandon: 'Abandono' };
    data.matches.forEach(match => {
      const item = document.createElement('li');
      const date = new Date(match.playedAt).toLocaleString('es-ES');
      item.textContent = `${date} · ${outcomes[match.outcome] ?? 'Resultado desconocido'} · ${match.mode === 'bot' ? 'Contra IA' : 'Contra jugador'} · ${reasons[match.reason] ?? ''} · Aciertos: ${match.correct} · Fallos: ${match.incorrect} · Tiempo agotado: ${match.timeout} · Mejor racha: ${match.bestStreak} · Daño: ${match.damageDealt}`;
      historyList.appendChild(item);
    });
    historyMessage.textContent = data.matches.length ? 'Se muestran hasta 20 partidas que coinciden con los filtros.' : 'No hay partidas que coincidan con los filtros.';
  } catch { if (account?.id === user.id && request === historyRequest) historyMessage.textContent = 'No se pudo cargar el historial. Inténtalo de nuevo.'; }
}
historyRefresh.addEventListener('click', () => { if (account) void loadHistory(account); });
for (const filter of [historyMode, historyOutcome]) filter.addEventListener('change', () => { if (account) void loadHistory(account); });
async function loadAccount() {
  try { const response = await fetch('/api/auth/me', { cache: 'no-store' }); if (!response.ok) throw new Error(); const state = await response.json(); guestTrialAvailable = state.guestTrialAvailable; showAccount(state.user); showGuestTrial(); return true; }
  catch { accountMessage.textContent = 'No se pudo comprobar la sesión. Recarga la página.'; return false; }
}
accountForm.querySelectorAll('button').forEach(button => { button.disabled = true; });
const accountReady = loadAccount();
accountReady.then(ready => { if (ready) accountForm.querySelectorAll('button').forEach(button => { button.disabled = false; }); });
accountForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const action = event.submitter?.value;
  if (action !== 'register' && action !== 'login') return;
  button.disabled = true;
  const buttons = accountForm.querySelectorAll('button'); buttons.forEach(button => { button.disabled = true; });
  try {
    const response = await fetch(`/api/auth/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: accountUsername.value, password: accountPassword.value }) });
    const result = await response.json();
    if (!response.ok) { accountMessage.textContent = result.error ?? 'No se pudo completar la operación.'; return; }
    accountPassword.value = ''; accountMessage.textContent = 'Sesión iniciada.'; showAccount(result.user);
    socket.disconnect().connect();
  } catch { accountMessage.textContent = 'No se pudo conectar con el servidor.'; }
  finally { buttons.forEach(button => { button.disabled = false; }); if (socket.connected) button.disabled = false; }
});
accountLogout.addEventListener('click', async () => {
  accountLogout.disabled = true; button.disabled = true;
  try {
    const response = await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) throw new Error();
    if (!await loadAccount()) throw new Error();
    socket.disconnect().connect();
  } catch { accountMessage.textContent = 'No se pudo cerrar la sesión.'; }
  finally { accountLogout.disabled = false; if (socket.connected) button.disabled = false; }
});

function resetSession(text) {
  joinGeneration++; joinPending = false; joinRecoveryMessage = '';
  rematchGeneration++; rematchDeadline = 0; rematchAccepted = false;
  battleMusic.setActive(false);
  gameGuide.close();
  warmupUI.hide();
  document.body.classList.remove('in-combat', 'result-screen', 'result-victory', 'result-defeat', 'result-draw');
  clearInterval(interval); clearInterval(matchInterval); clearInterval(rematchInterval); rematchTimer.textContent = '';
  resumeSecret = null; sessionStorage.removeItem(secretKey); myId = null;
  quiz.hidden = true; combat.hidden = true; rematch.hidden = true; botOffer.hidden = true; lobbyControls.hidden = true; roomInfo.hidden = true; roomCodeText.textContent = ''; roomInviteInput.value = ''; copyRoomMessage.textContent = '';
  characterSelect.hidden = true; combatEvent.textContent = ''; combatConnection.hidden = true; combatConnection.textContent = ''; matchSummary.hidden = true; summaryPlayers.replaceChildren();
  gameActive = false; privateState = null; clearTimeout(fogTimer); clearTimeout(ultimateTimer); clearTimeout(combatEffectTimer); arena.classList.remove('fogged', 'ultimate-hit', 'home-ultimate', 'home-finale', 'impact-shake');
  combatImpact.hidden = true; combatImpact.textContent = '';
  activeStageUrl = null; document.body.style.backgroundImage = ''; arenaFlair.hidden = true; arenaFlair.textContent = '';
  list.replaceChildren(); count.textContent = '0 / 2'; form.hidden = false; accountPanel.hidden = false;
  button.disabled = !socket.connected; message.textContent = text; matchResult.textContent = '';
}
function showRoomCode(code) {
  roomInfo.hidden = !code; roomCodeText.textContent = code ?? '';
  roomInviteInput.value = code && window.location ? createRoomInviteLink(window.location.href, code) ?? '' : '';
  copyRoomMessage.textContent = '';
}
copyRoomCode.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(roomCodeText.textContent); copyRoomMessage.textContent = 'Código copiado.'; }
  catch { copyRoomMessage.textContent = 'Selecciona y copia el código que aparece arriba.'; }
});
copyRoomLink.addEventListener('click', async () => {
  const link = roomInviteInput.value;
  if (!link) { copyRoomMessage.textContent = 'No hay un código de sala disponible.'; return; }
  try { await navigator.clipboard.writeText(link); copyRoomMessage.textContent = 'Enlace copiado. Compártelo con tu rival.'; }
  catch { copyRoomMessage.textContent = 'No se pudo copiar automáticamente. Selecciona el enlace o comparte el código.'; }
});
function renderPowers() {
  powerups.replaceChildren();
  if (!privateState) { ultimateButton.disabled = true; return; }
  if (!privateState.inventory.length) powerups.textContent = 'No quedan comodines.';
  privateState.inventory.forEach((kind) => {
    const choice = document.createElement('button'); choice.type = 'button';
    choice.textContent = powerLabels[kind]; choice.title = powerDescriptions[kind]; choice.setAttribute('aria-label', `${powerLabels[kind]}: ${powerDescriptions[kind]}`); choice.disabled = !gameActive;
    choice.addEventListener('click', () => {
      choice.disabled = true;
      socket.timeout(5000).emit('powerup:use', kind, (error, result) => {
        if (error || !result?.ok) { renderPowers(); powerStatus.textContent = error ? 'No se pudo usar el comodín.' : result?.error || 'No se pudo usar el comodín.'; }
      });
    });
    powerups.appendChild(choice);
  });
  const active = [];
  if (privateState.shield) active.push('Escudo preparado');
  if (privateState.lifesteal) active.push('Robo de vida preparado');
  powerStatus.textContent = active.join(' · ');
  const categories = privateState.completed.length;
  ultimateProgress.textContent = privateState.ultimateUsed ? 'Especial utilizado.' : `Especial: ${categories}/7 · ${privateState.specialtyCorrect}/2`;
  ultimateProgress.title = categories < 7 ? 'Los aciertos de especialidad cuentan después de completar las siete categorías.' : `Especialidad: ${privateState.specialty}.`;
  ultimateButton.disabled = !gameActive || !privateState.ultimateReady;
  ultimateButton.textContent = privateState.ultimateReady && !privateState.ultimateUsed ? '¡Especial listo!' : 'Lanzar especial';
}
socket.on('game:private', (state) => {
  privateState = state; renderPowers();
  clearTimeout(fogTimer); arena.classList.toggle('fogged', state.fogRemainingMs > 0);
  if (state.fogRemainingMs > 0) fogTimer = setTimeout(() => arena.classList.remove('fogged'), state.fogRemainingMs);
});
socket.on('game:effect', (effect) => {
  const player = effect.playerId === myId ? 'Has' : 'El rival ha';
  combatEvent.textContent = `${player} usado ${powerLabels[effect.kind]}.`;
});
ultimateButton.addEventListener('click', () => {
  ultimateButton.disabled = true;
  socket.timeout(5000).emit('ultimate:use', (error, result) => {
    if (error || !result?.ok) { renderPowers(); powerStatus.textContent = error ? 'No se pudo lanzar el especial.' : result?.error || 'No se pudo lanzar el especial.'; }
  });
});

function showHealth(players) {
  battleMusic.setHealth(players);
  healthBars.replaceChildren();
  players.forEach((player) => {
    const critical = player.health <= 25;
    const row = document.createElement('div'); row.className = critical ? 'health-row critical' : 'health-row';
    const label = document.createElement('label');
    const heart = document.createElement('span'); heart.className = 'health-heart'; heart.setAttribute('aria-hidden', 'true'); heart.textContent = '♥';
    const description = document.createElement('span'); description.textContent = ` Vida de ${player.name}${player.id === myId ? ' (YO)' : ''}: ${player.health} / 100 · Racha: ${player.streak}${critical ? ' · ¡Vida crítica!' : ''}`;
    label.append(heart, description);
    const bar = document.createElement('progress'); bar.max = 100; bar.value = player.health;
    bar.setAttribute('aria-label', `Vida de ${player.name}${critical ? ': vida crítica' : ''}`);
    row.append(label, bar); healthBars.appendChild(row);
  });
}
function showArena(match) {
  clearTimeout(ultimateTimer); clearTimeout(combatEffectTimer);
  combatImpact.hidden = true; combatImpact.textContent = '';
  arena.classList.remove('ultimate-hit', 'home-ultimate', 'home-finale', 'impact-shake');
  arenaFlair.hidden = true; arenaFlair.textContent = '';
  activeStageUrl = match.stageUrl || null;
  arena.style.backgroundImage = activeStageUrl ? `url("${activeStageUrl}")` : '';
  document.body.style.backgroundImage = arena.style.backgroundImage;
  fighters.replaceChildren();
  match.players.forEach((player) => {
    const character = characters.find((item) => item.id === player.characterId);
    if (!character) return;
    const figure = document.createElement('div'); figure.className = 'fighter'; figure.dataset.playerId = player.id;
    const img = document.createElement('img'); img.src = character.imageUrl; img.alt = character.name;
    const label = document.createElement('span'); label.textContent = `${character.name} · ${player.name}${player.id === myId ? ' (YO)' : ''}`;
    figure.append(img, label); fighters.appendChild(figure);
  });
}
async function loadCharacters() {
  try {
    const response = await fetch('/api/characters'); if (!response.ok) throw new Error('No se pudieron cargar los personajes.');
    characters = await response.json(); characterList.replaceChildren();
    characters.forEach((character) => {
      const choice = document.createElement('button'); choice.type = 'button';
      const img = document.createElement('img'); img.src = character.imageUrl; img.alt = '';
      const label = document.createElement('span'); label.textContent = character.name;
      const category = document.createElement('small'); category.textContent = character.category;
      choice.append(img, label, category);
      choice.addEventListener('click', () => {
        const selectingPlayer = myId;
        characterList.querySelectorAll('button').forEach((button) => { button.disabled = true; });
        socket.timeout(5000).emit('character:select', character.id, (error, result) => {
          if (!selectingPlayer || myId !== selectingPlayer || gameActive || !combat.hidden || !socket.connected) return;
          if (error || !result.ok) { message.textContent = error ? 'No se pudo elegir. Inténtalo otra vez.' : result.error; characterList.querySelectorAll('button').forEach((button) => { button.disabled = false; }); return; }
          characterSelect.hidden = true; message.textContent = `Has elegido a ${character.name}. Esperando al rival…`;
          warmupUI.show();
        });
      });
      characterList.appendChild(choice);
    });
    return true;
  } catch { message.textContent = 'No se pudieron cargar los personajes. Recarga la página.'; return false; }
}
const charactersReady = loadCharacters();
socket.on('match:started', (match) => {
  gameGuide.close();
  warmupUI.hide();
  clearInterval(rematchInterval); rematchTimer.textContent = '';
  combatConnection.hidden = true; combatConnection.textContent = '';
  document.body.classList.remove('result-screen', 'result-victory', 'result-defeat', 'result-draw');
  document.body.classList.add('in-combat');
  botOffer.hidden = true; lobbyControls.hidden = true;
  battleMusic.setRemaining(match.durationMs); battleMusic.setActive(true);
  gameActive = true; privateState = null; renderPowers(); clearTimeout(fogTimer); arena.classList.remove('fogged');
  characterSelect.hidden = true; combat.hidden = false; rematch.hidden = true; matchSummary.hidden = true; summaryPlayers.replaceChildren(); acceptRematch.hidden = false; acceptRematch.disabled = false; matchResult.textContent = ''; combatEvent.textContent = ''; message.textContent = '¡Combate en marcha!'; showHealth(match.players); showArena(match);
  clearInterval(matchInterval);
  const end = performance.now() + match.durationMs;
  const update = () => {
    const remaining = Math.max(0, end - performance.now()); battleMusic.setRemaining(remaining);
    const seconds = Math.ceil(remaining / 1000);
    matchTimer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };
  update(); matchInterval = setInterval(update, 250);
});
socket.on('match:resumed', (match) => {
  gameGuide.close();
  warmupUI.hide();
  combatConnection.hidden = true; combatConnection.textContent = '';
  document.body.classList.add('in-combat');
  battleMusic.setRemaining(match.durationMs); battleMusic.setActive(true);
  gameActive = true; renderPowers();
  characterSelect.hidden = true; combat.hidden = false; showHealth(match.players); showArena(match); message.textContent = '¡Los dos jugadores han vuelto!';
  clearInterval(matchInterval);
  const end = performance.now() + match.durationMs;
  const update = () => { const remaining = Math.max(0, end - performance.now()); battleMusic.setRemaining(remaining); const seconds = Math.ceil(remaining / 1000); matchTimer.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; };
  update(); matchInterval = setInterval(update, 250);
});
socket.on('match:paused', (state) => { battleMusic.setActive(false); gameGuide.close(); gameActive = false; renderPowers(); clearInterval(interval); quiz.hidden = true; message.textContent = state.message; combatConnection.textContent = `${state.message} El tiempo de combate sigue contando.`; combatConnection.hidden = false; });
socket.on('match:offer-bot', () => { if (myId && !gameActive) botOffer.hidden = false; });
socket.on('match:offer-cancelled', () => { botOffer.hidden = true; acceptBot.disabled = false; });
acceptBot.addEventListener('click', () => {
  acceptBot.disabled = true;
  socket.timeout(5000).emit('bot:offer:accept', offerLevel.value, (error, result) => {
    if (error || !result?.ok) { message.textContent = error ? 'No se pudo iniciar la partida contra IA.' : result.error; acceptBot.disabled = false; }
  });
});
leaveLobby.addEventListener('click', () => {
  leaveLobby.disabled = true;
  socket.timeout(5000).emit('lobby:leave', (error, result) => {
    leaveLobby.disabled = false;
    if (error || !result?.ok) { message.textContent = error ? 'No se pudo salir de la sala.' : result.error; return; }
    resetSession('Has salido de la sala.');
  });
});
socket.on('match:health', (state) => {
  showHealth(state.players);
  const homeSpecial = state.ultimate && isHomeStage(state.players, state.attackerId, characters, activeStageUrl);
  if (state.damage > 0 || state.blocked) playTone(state.ultimate ? 'special' : 'hit');
  if (state.damage > 0 || state.blocked) {
    clearTimeout(combatEffectTimer);
    const figures = [...fighters.querySelectorAll('.fighter')];
    figures.forEach(figure => figure.classList.remove('fighter-attacking', 'fighter-hit', 'fighter-blocking'));
    arena.classList.remove('impact-shake'); combatImpact.hidden = true;
    const attackerIndex = state.players.findIndex(player => player.id === state.attackerId);
    if (attackerIndex === 0 || attackerIndex === 1) {
      combatImpact.className = `combat-impact ${attackerIndex === 0 ? 'impact-right' : 'impact-left'}${state.blocked ? ' impact-blocked' : ''}${state.ultimate ? ' impact-special' : ''}`;
      combatImpact.textContent = state.blocked ? '¡BLOQUEO!' : `−${state.damage}`;
      void arena.offsetWidth;
      combatImpact.hidden = false; arena.classList.add('impact-shake');
    }
    figures.find(figure => figure.dataset.playerId === state.attackerId)?.classList.add('fighter-attacking');
    figures.find(figure => figure.dataset.playerId !== state.attackerId)?.classList.add(state.blocked ? 'fighter-blocking' : 'fighter-hit');
    combatEffectTimer = setTimeout(() => {
      figures.forEach(figure => figure.classList.remove('fighter-attacking', 'fighter-hit', 'fighter-blocking'));
      combatImpact.hidden = true; arena.classList.remove('impact-shake');
    }, 850);
  }
  if (state.ultimate) {
    clearTimeout(ultimateTimer); arena.classList.remove('ultimate-hit', 'home-ultimate');
    arenaFlair.hidden = true; arenaFlair.textContent = '';
    void arena.offsetWidth; arena.classList.add('ultimate-hit');
    if (homeSpecial) { arena.classList.add('home-ultimate'); arenaFlair.textContent = '¡Especial en su escenario!'; arenaFlair.hidden = false; }
    ultimateTimer = setTimeout(() => { arena.classList.remove('ultimate-hit', 'home-ultimate'); arenaFlair.hidden = true; arenaFlair.textContent = ''; }, homeSpecial ? 950 : 650);
  }
  const attacker = state.players.find((player) => player.id === state.attackerId);
  if (attacker && (state.damage > 0 || state.blocked)) combatEvent.textContent = `${attacker.name}: ${homeSpecial ? '¡Especial en su escenario! ' : state.ultimate ? '¡Ataque especial! ' : state.specialist ? '¡Especialidad! ' : ''}${state.blocked ? '¡Bloqueado por escudo!' : `${state.damage} de daño`}${state.healing ? ` y +${state.healing} de vida` : ''}.`;
});
socket.on('match:finished', (match) => {
  rematchGeneration++; rematchDeadline = 0; rematchAccepted = false;
  battleMusic.setActive(false);
  gameGuide.close();
  combatConnection.hidden = true; combatConnection.textContent = '';
  document.body.classList.remove('in-combat');
  document.body.classList.add('result-screen'); document.body.style.backgroundImage = '';
  gameActive = false; renderPowers(); clearTimeout(fogTimer); arena.classList.remove('fogged');
  clearInterval(matchInterval); clearInterval(interval); quiz.hidden = true;
  showHealth(match.players);
  const winner = match.players.find((player) => player.id === match.winnerId);
  document.body.classList.remove('result-victory', 'result-defeat', 'result-draw');
  document.body.classList.add(!winner ? 'result-draw' : winner.id === myId ? 'result-victory' : 'result-defeat');
  if (soundEnabled) playResultJingle(audioContext, !winner ? 'draw' : winner.id === myId ? 'victory' : 'defeat');
  resultPlayers.replaceChildren();
  const orderedPlayers = [...match.players].sort((a, b) => Number(b.id === myId) - Number(a.id === myId));
  orderedPlayers.forEach((player) => { const badge = document.createElement('span'); badge.className = 'result-player'; badge.textContent = `${player.name}${player.id === myId ? ' (YO)' : ''}`; resultPlayers.appendChild(badge); });
  const reason = match.reason === 'ko' ? '¡K.O.! ' : match.reason === 'abandon' ? 'Abandono. ' : 'Tiempo agotado. ';
  matchResult.textContent = winner ? `${reason}Ganador: ${winner.name}${winner.id === myId ? ' (YO)' : ''}.` : `${reason}¡Empate!`;
  if (winner && isHomeStage(match.players, winner.id, characters, activeStageUrl)) { arena.classList.add('home-finale'); matchResult.textContent += ' ¡Victoria en su escenario!'; }
  if (account && match.historySaved === false) matchResult.textContent += ' No se ha podido guardar el historial.';
  if (account && match.historySaved !== false) void loadHistory(account);
  summaryPlayers.replaceChildren();
  for (const player of match.players) {
    const stats = match.stats.find((entry) => entry.id === player.id);
    if (!stats) continue;
    const card = document.createElement('article'); card.className = 'summary-card';
    const name = document.createElement('h3'); name.textContent = `${player.name}${player.id === myId ? ' (YO)' : ''}`;
    const details = document.createElement('p');
    const total = stats.correct + stats.incorrect + stats.timeout;
    const accuracy = total ? `${Math.round(stats.correct * 100 / total)} %` : 'Sin respuestas';
    details.textContent = `Aciertos: ${stats.correct} · Fallos: ${stats.incorrect} · Tiempo agotado: ${stats.timeout} · Precisión: ${accuracy} · Mejor racha: ${stats.bestStreak} · Daño causado: ${stats.damageDealt}`;
    card.append(name, details); summaryPlayers.appendChild(card);
  }
  matchSummary.hidden = true; showStats.setAttribute('aria-expanded', 'false');
  rematch.hidden = false; acceptRematch.disabled = false;
  if (match.rematchAllowed === false) {
    if (!account) { guestTrialAvailable = false; showGuestTrial(); }
    acceptRematch.hidden = true;
    rematchMessage.textContent = 'La partida de prueba ha terminado. Para jugar otra, el invitado debe iniciar sesión o crear una cuenta.';
    rematchTimer.textContent = ''; clearInterval(rematchInterval); return;
  }
  rematchMessage.textContent = `¿Quieres revancha? Hay ${Math.ceil(match.rematchMs / 1000)} segundos para que ambos acepten.`;
  clearInterval(rematchInterval);
  rematchDeadline = performance.now() + match.rematchMs;
  const updateRematch = () => {
    const remaining = Math.max(0, Math.ceil((rematchDeadline - performance.now()) / 1000));
    rematchTimer.textContent = `Tiempo restante aproximado: ${remaining} s`;
    if (remaining === 0) { clearInterval(rematchInterval); acceptRematch.disabled = true; }
  };
  updateRematch(); rematchInterval = setInterval(updateRematch, 250);
});
socket.on('rematch:status', (state) => {
  rematchAccepted = state.accepted.includes(myId);
  if (rematchAccepted) acceptRematch.disabled = true;
  rematchMessage.textContent = rematchAccepted ? 'Has aceptado. Esperando al rival…' : 'El rival ha pedido revancha. ¿Aceptas?';
});
socket.on('session:closed', (state) => resetSession(state.reason));
acceptRematch.addEventListener('click', () => {
  if (rematch.hidden || rematchAccepted || !rematchDeadline || performance.now() >= rematchDeadline) return;
  const generation = rematchGeneration;
  acceptRematch.disabled = true;
  socket.timeout(3000).emit('rematch:accept', (error, result) => {
    if (generation !== rematchGeneration || rematch.hidden || rematchAccepted || performance.now() >= rematchDeadline) return;
    if (error || !result?.ok) {
      acceptRematch.disabled = false;
      rematchMessage.textContent = error ? 'No se pudo confirmar la revancha. Inténtalo de nuevo.' : result?.error || 'No se pudo aceptar la revancha. Inténtalo de nuevo.';
    }
  });
});
declineRematch.addEventListener('click', () => socket.emit('rematch:decline'));

socket.on('connect', async () => {
  const generation = joinGeneration;
  button.disabled = true;
  if (!await charactersReady || !await accountReady || generation !== joinGeneration || !socket.connected) return;
  if (!resumeSecret) { message.textContent = joinRecoveryMessage || 'Conectado. Elige tu nombre para entrar.'; joinRecoveryMessage = ''; button.disabled = false; return; }
  message.textContent = 'Intentando recuperar tu partida…'; button.disabled = true;
  socket.timeout(5000).emit('session:resume', resumeSecret, (error, result) => {
    if (error || !result.ok) { resetSession('No se pudo recuperar la partida. Vuelve a entrar.'); return; }
    myId = result.id; showRoomCode(result.roomCode); form.hidden = true; accountPanel.hidden = true; button.disabled = false;
  });
});
socket.on('disconnect', () => {
  joinGeneration++;
  if (joinPending) { joinPending = false; joinRecoveryMessage = 'Se interrumpió la entrada. Cuando vuelva la conexión, inténtalo de nuevo.'; }
  battleMusic.setActive(false);
  gameGuide.close();
  warmupUI.hide();
  gameActive = false; renderPowers();
  clearInterval(interval); quiz.hidden = true; button.disabled = true;
  message.textContent = 'Conexión perdida. Intentando volver a la partida…';
  if (!combat.hidden) { combatConnection.textContent = 'Conexión perdida. Intentando volver a la partida… El tiempo sigue contando.'; combatConnection.hidden = false; }
});
socket.on('quiz:waiting', () => { clearInterval(interval); quiz.hidden = true; });
socket.on('quiz:question', (question) => {
  clearInterval(interval); quiz.hidden = false;
  title.textContent = question.text; category.textContent = `${question.category} · Nivel ${question.difficulty}/5`; resultText.textContent = '';
  answers.replaceChildren();
  const end = performance.now() + question.durationMs;
  const update = () => {
    const remaining = Math.max(0, end - performance.now());
    timerText.textContent = `Tiempo: ${Math.ceil(remaining / 1000)} s`;
    questionProgress.value = Math.min(100, 100 * remaining / question.durationMs);
    questionProgress.classList.toggle('urgent', remaining <= 3000);
    if (remaining === 0) {
      clearInterval(interval);
      answers.querySelectorAll('button').forEach(button => { button.disabled = true; });
      resultText.textContent = 'Tiempo agotado. Esperando resultado…';
    }
  };
  question.options.forEach((text, index) => {
    const option = document.createElement('button'); option.type = 'button'; option.textContent = `${index + 1}. ${text}`; option.dataset.answer = text;
    option.addEventListener('click', () => {
      if (performance.now() >= end) { update(); return; }
      clearInterval(interval);
      resultText.textContent = 'Comprobando respuesta…';
      option.classList.add('answer-selected');
      answers.querySelectorAll('button').forEach((button) => { button.disabled = true; });
      socket.emit('quiz:answer', { token: question.token, index });
    });
    answers.appendChild(option);
  });
  update();
  if (performance.now() < end) interval = setInterval(update, 100);
});
document.addEventListener('keydown', (event) => {
  if (!gameActive || quiz.hidden || gameGuide.isOpen() || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
  if (event.target instanceof HTMLElement && (event.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(event.target.tagName))) return;
  if (!/^[1-4]$/.test(event.key)) return;
  const option = answers.querySelectorAll('button')[Number(event.key) - 1];
  if (option && !option.disabled) { event.preventDefault(); option.click(); }
});
socket.on('quiz:result', (result) => {
  playTone(result.outcome === 'correct' ? 'correct' : 'incorrect');
  clearInterval(interval); timerText.textContent = ''; questionProgress.value = 0; questionProgress.classList.remove('urgent');
  answers.querySelectorAll('button').forEach((button) => {
    button.disabled = true;
    if (button.dataset.answer === result.correctAnswer) { button.classList.add('answer-correct'); button.setAttribute('aria-label', `${button.textContent}. Respuesta correcta`); }
    else if (button.classList.contains('answer-selected')) { button.classList.add('answer-incorrect'); button.setAttribute('aria-label', `${button.textContent}. Respuesta incorrecta`); }
  });
  resultText.textContent = result.outcome === 'correct' ? '¡Correcto!' : `${result.outcome === 'timeout' ? 'Tiempo agotado.' : 'Incorrecto.'} Respuesta: ${result.correctAnswer}.`;
});
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!socket.connected || joinPending) return;
  const generation = ++joinGeneration;
  joinPending = true; button.disabled = true;
  socket.timeout(5000).emit('join', { name: nameInput.value, mode: mode.value, botLevel: botLevel.value, code: privateCodeInput.value }, (error, result) => {
    if (generation !== joinGeneration || !joinPending) return;
    joinPending = false;
    if (error) {
      joinRecoveryMessage = 'No se pudo confirmar la entrada. Cuando vuelva la conexión, inténtalo de nuevo.';
      button.disabled = true; socket.disconnect().connect(); return;
    }
    button.disabled = false;
    if (!result?.ok) { message.textContent = result?.error || 'No se pudo entrar en la sala.'; return; }
    myId = result.id; resumeSecret = result.secret; sessionStorage.setItem(secretKey, resumeSecret); showRoomCode(result.roomCode); form.hidden = true; accountPanel.hidden = true; lobbyControls.hidden = false;
    characterList.querySelectorAll('button').forEach((button) => { button.disabled = false; });
    characterSelect.hidden = false; message.textContent = '';
  });
});
function updateModeFields() { botLevelField.hidden = mode.value !== 'bot'; privateCodeField.hidden = mode.value !== 'private-join'; privateCodeInput.required = mode.value === 'private-join'; }
mode.addEventListener('change', updateModeFields);
const invitedCode = window.location ? readRoomInvite(window.location.search) : null;
if (invitedCode) { mode.value = 'private-join'; privateCodeInput.value = invitedCode; updateModeFields(); }
socket.on('players', (players) => {
  list.replaceChildren(); count.textContent = `${players.length} / 2`;
  players.forEach((player) => {
    const item = document.createElement('li');
    const character = characters.find((item) => item.id === player.characterId);
    item.textContent = player.name + (player.id === myId ? ' (YO)' : '') + (player.isBot ? ' (IA)' : '') + (character ? ` · ${character.name}` : ' · Eligiendo personaje');
    list.appendChild(item);
  });
  if (myId && characterSelect.hidden && combat.hidden) message.textContent = players.length === 2 ? 'Esperando la elección del rival…' : 'Esperando a otro jugador…';
});
accountReady.then(ready => { if (ready) socket.connect(); });
