/* Efectos breves sintetizados para los resultados; no requieren archivos externos. */
function playResultJingle(context, result) {
  const patterns = { victory: [523.25, 659.25, 783.99], defeat: [392, 329.63, 261.63], draw: [440, 523.25, 440] };
  const notes = patterns[result];
  if (!context || context.state !== 'running' || !notes) return;
  try {
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * .13;
      const oscillator = context.createOscillator(), gain = context.createGain();
      oscillator.type = 'triangle';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(.035, start + .015);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .18);
      oscillator.connect(gain); gain.connect(context.destination);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
      oscillator.start(start); oscillator.stop(start + .19);
    });
  } catch { /* La partida no depende del sonido. */ }
}
if (typeof module !== 'undefined') module.exports = { playResultJingle };
