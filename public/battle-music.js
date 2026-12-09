/* Música original sintetizada localmente, sin archivos ni servicios externos. */
(function (root) {
  root.createBattleMusic = function createBattleMusic(Audio) {
    const melody = [220, 277.18, 329.63, 277.18, 246.94, 293.66, 369.99, 293.66];
    let context, enabled = false, active = false, timer, step = 0, health = 100, remainingMs = 180000, volume = 0.5;
    function stop() { clearTimeout(timer); timer = undefined; }
    function delay() { return health <= 25 || remainingMs <= 30000 ? 230 : health <= 50 || remainingMs <= 60000 ? 300 : 380; }
    function playBeat() {
      timer = undefined;
      if (!enabled || !active || !context || context.state !== 'running') return;
      try {
        if (volume > 0) {
          const now = context.currentTime, oscillator = context.createOscillator(), gain = context.createGain();
          oscillator.type = 'triangle'; oscillator.frequency.setValueAtTime(melody[step % melody.length], now);
          gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.05 * volume), now + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          oscillator.connect(gain); gain.connect(context.destination); oscillator.start(now); oscillator.stop(now + 0.17);
          oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        }
        step++;
        timer = setTimeout(playBeat, delay());
      } catch { stop(); }
    }
    function sync() {
      if (!enabled || !active || !context || context.state !== 'running') { stop(); return; }
      if (timer === undefined) playBeat();
    }
    async function setEnabled(value) {
      if (!value) { enabled = false; stop(); return false; }
      if (!Audio) throw new Error('Audio no disponible');
      if (!context) {
        context = new Audio();
        context.onstatechange = sync;
      }
      await context.resume();
      if (context.state !== 'running') throw new Error('Audio bloqueado');
      enabled = true; sync(); return true;
    }
    function setActive(value) { active = value; if (!value) step = 0; sync(); }
    function setHealth(players) { health = players.length ? Math.min(...players.map(player => player.health)) : 100; }
    function setVolume(value) { if (Number.isFinite(value)) volume = Math.max(0, Math.min(1, value)); }
    function setRemaining(ms) { remainingMs = Math.max(0, ms); }
    return { setEnabled, setActive, setHealth, setRemaining, setVolume };
  };
})(globalThis);
