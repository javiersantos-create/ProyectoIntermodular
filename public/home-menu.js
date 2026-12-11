/* La portada deja intactos el acceso a la sala y la reconexión existente. */
(() => {
  const home = document.querySelector('#home-menu');
  const app = document.querySelector('#game-app');
  const account = document.querySelector('.account-settings');
  const signIn = document.querySelector('#sign-in-dialog');
  const providerMessage = document.querySelector('#provider-message');
  const emailDialog = document.querySelector('#email-dialog');
  const emailForm = document.querySelector('#email-auth-form');
  const emailStatus = document.querySelector('#email-status');
  const joinForm = document.querySelector('#join-form');
  const characterSelect = document.querySelector('#character-select');
  const lobbyControls = document.querySelector('#lobby-controls');
  const combat = document.querySelector('#combat');
  const syncWaiting = () => document.body.classList.toggle('waiting-screen', !app.hidden && joinForm.hidden && characterSelect.hidden && !lobbyControls.hidden && combat.hidden);
  const syncCharacters = () => document.body.classList.toggle('character-screen', !characterSelect.hidden && !app.hidden);
  let setupMode = false;
  const syncSetup = () => document.body.classList.toggle('setup-screen', setupMode && !joinForm.hidden);
  const showApp = (login) => {
    home.hidden = true;
    app.hidden = false;
    document.body.classList.remove('home-visible');
    document.body.classList.toggle('account-screen', login);
    setupMode = !login;
    syncSetup();
    if (login) {
      account.open = true;
      account.scrollIntoView({ block: 'start' });
      document.querySelector('#account-username').focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      joinForm.focus({ preventScroll: true });
    }
  };
  const showHome = (focusButton = false) => {
    app.hidden = true;
    home.hidden = false;
    document.body.classList.add('home-visible');
    document.body.classList.remove('account-screen');
    setupMode = false;
    syncSetup();
    window.scrollTo(0, 0);
    if (focusButton) document.querySelector('#home-play').focus({ preventScroll: true });
  };
  document.querySelector('#home-play').addEventListener('click', () => showApp(false));
  const googleButton = document.querySelector('#google-signin-button');
  const googleDialog = document.querySelector('#google-username-dialog');
  const googleStatus = document.querySelector('#google-username-status');
  const finishGoogle = async () => {
    if (!await loadAccount()) { providerMessage.textContent = 'No se pudo cargar la cuenta. Recarga la página.'; return; }
    socket.disconnect().connect();
    if (signIn.open) signIn.close();
    if (googleDialog.open) googleDialog.close();
    showApp(false);
  };
  async function prepareGoogle() {
    googleButton.textContent = '';
    try {
      const configResponse = await fetch('/api/auth/google/config', {cache: 'no-store'});
      if (!configResponse.ok) throw new Error();
      const config = await configResponse.json();
      if (!config.enabled) { googleButton.textContent = 'Google todavía no está configurado.'; return; }
      if (!window.google?.accounts?.id) await new Promise((resolve, reject) => {
        const script = document.createElement('script'); script.src = 'https://accounts.google.com/gsi/client'; script.onload = resolve; script.onerror = reject; document.head.append(script);
      });
      window.google.accounts.id.initialize({ client_id: config.clientId, nonce: config.nonce, callback: async ({credential}) => {
        try {
          const response = await fetch('/api/auth/google/credential', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({credential})});
          const result = await response.json();
          if (!response.ok) { providerMessage.textContent = result.error || 'No se pudo iniciar sesión.'; return; }
          if (result.needsUsername) { signIn.close(); googleStatus.textContent = ''; googleDialog.showModal(); document.querySelector('#google-username').focus(); return; }
          await finishGoogle();
        } catch { providerMessage.textContent = 'No se pudo conectar con el servidor.'; }
      }});
      window.google.accounts.id.renderButton(googleButton, {theme: 'outline', size: 'large', text: 'continue_with', locale: 'es'});
    } catch { googleButton.textContent = 'No se pudo cargar Google. Comprueba tu conexión.'; }
  }
  document.querySelector('#google-username-cancel').addEventListener('click', () => googleDialog.close());
  document.querySelector('#google-username-form').addEventListener('submit', async event => {
    event.preventDefault(); googleStatus.textContent = 'Creando cuenta…';
    try {
      const response = await fetch('/api/auth/google/register', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({username: document.querySelector('#google-username').value})});
      const result = await response.json();
      if (!response.ok) { googleStatus.textContent = result.error || 'No se pudo crear la cuenta.'; return; }
      await finishGoogle();
    } catch { googleStatus.textContent = 'No se pudo conectar con el servidor.'; }
  });
  document.querySelector('#home-account').addEventListener('click', () => {
    providerMessage.textContent = 'Elige cómo quieres acceder.';
    signIn.showModal();
    prepareGoogle();
  });
  document.querySelector('#sign-in-close').addEventListener('click', () => signIn.close());
  signIn.querySelectorAll('[data-provider]').forEach(button => button.addEventListener('click', () => {
    if (button.dataset.provider === 'Correo electrónico') { signIn.close(); emailStatus.textContent = ''; emailDialog.showModal(); return; }
    providerMessage.textContent = `${button.dataset.provider}: requiere configuración del proveedor.`;
  }));
  document.querySelector('#email-close').addEventListener('click', () => emailDialog.close());
  emailForm.addEventListener('submit', async event => {
    event.preventDefault();
    const action = event.submitter?.value;
    if (action !== 'register' && action !== 'login') return;
    const buttons = emailForm.querySelectorAll('button'); buttons.forEach(button => { button.disabled = true; });
    emailStatus.textContent = 'Comprobando…';
    try {
      const response = await fetch(`/api/auth/email/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: document.querySelector('#email-username').value, email: document.querySelector('#email-address').value, password: document.querySelector('#email-password').value }) });
      const result = await response.json();
      if (!response.ok) { emailStatus.textContent = result.error ?? 'No se pudo completar la operación.'; return; }
      document.querySelector('#email-password').value = '';
      if (!await loadAccount()) { emailStatus.textContent = 'No se pudo cargar la cuenta. Recarga la página.'; return; }
      socket.disconnect().connect();
      emailDialog.close();
      showApp(false);
    } catch { emailStatus.textContent = 'No se pudo conectar con el servidor.'; }
    finally { buttons.forEach(button => { button.disabled = false; }); }
  });
  document.querySelector('#existing-account').addEventListener('click', () => { signIn.close(); showApp(true); });
  document.querySelector('#home-return').addEventListener('click', () => showHome(true));
  document.querySelector('#account-return').addEventListener('click', () => showHome(true));
  new MutationObserver(syncSetup).observe(joinForm, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(syncCharacters).observe(characterSelect, { attributes: true, attributeFilter: ['hidden'] });
  const phaseObserver = new MutationObserver(syncWaiting);
  [app, joinForm, characterSelect, lobbyControls, combat].forEach(element => phaseObserver.observe(element, { attributes: true, attributeFilter: ['hidden'] }));
  // Una sesión en recuperación debe seguir visible sin interrumpir el combate.
  if (!sessionStorage.getItem('trivia-fighter-session')) showHome();
})();
