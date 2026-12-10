/* La portada deja intactos el acceso a la sala y la reconexión existente. */
(() => {
  const home = document.querySelector('#home-menu');
  const app = document.querySelector('#game-app');
  const account = document.querySelector('.account-settings');
  const signIn = document.querySelector('#sign-in-dialog');
  const providerMessage = document.querySelector('#provider-message');
  const joinForm = document.querySelector('#join-form');
  const characterSelect = document.querySelector('#character-select');
  const syncCharacters = () => document.body.classList.toggle('character-screen', !characterSelect.hidden && !app.hidden);
  let setupMode = false;
  const syncSetup = () => document.body.classList.toggle('setup-screen', setupMode && !joinForm.hidden);
  const showApp = (login) => {
    home.hidden = true;
    app.hidden = false;
    document.body.classList.remove('home-visible');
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
    setupMode = false;
    syncSetup();
    window.scrollTo(0, 0);
    if (focusButton) document.querySelector('#home-play').focus({ preventScroll: true });
  };
  document.querySelector('#home-play').addEventListener('click', () => showApp(false));
  document.querySelector('#home-account').addEventListener('click', () => {
    providerMessage.textContent = 'Google, Apple y correo estarán disponibles próximamente.';
    signIn.showModal();
  });
  document.querySelector('#sign-in-close').addEventListener('click', () => signIn.close());
  signIn.querySelectorAll('[data-provider]').forEach(button => button.addEventListener('click', () => {
    providerMessage.textContent = `${button.dataset.provider}: acceso aún no disponible.`;
  }));
  document.querySelector('#existing-account').addEventListener('click', () => { signIn.close(); showApp(true); });
  document.querySelector('#home-return').addEventListener('click', () => showHome(true));
  new MutationObserver(syncSetup).observe(joinForm, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(syncCharacters).observe(characterSelect, { attributes: true, attributeFilter: ['hidden'] });
  // Una sesión en recuperación debe seguir visible sin interrumpir el combate.
  if (!sessionStorage.getItem('trivia-fighter-session')) showHome();
})();
