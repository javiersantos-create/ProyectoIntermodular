(() => {
  const button = document.querySelector('#install-open');
  const dialog = document.querySelector('#install-dialog');
  const close = document.querySelector('#install-close');
  if (!button || !dialog || !close) return;
  let pending = null;
  const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const update = () => { button.hidden = installed(); };
  update();
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); pending = event; });
  window.addEventListener('appinstalled', () => { pending = null; button.hidden = true; });
  button.addEventListener('click', async () => {
    if (pending) {
      const prompt = pending; pending = null;
      try { await prompt.prompt(); return; } catch { /* Mostrar instrucciones si el navegador no abre el diálogo. */ }
    }
    if (!dialog.open) dialog.showModal();
  });
  close.addEventListener('click', () => dialog.close());
})();
