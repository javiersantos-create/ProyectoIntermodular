/* La portada deja intactos el acceso a la sala y la reconexión existente. */
(() => {
  const home = document.querySelector('#home-menu');
  const app = document.querySelector('#game-app');
  const account = document.querySelector('.account-settings');
  const signIn = document.querySelector('#sign-in-dialog');
  const providerMessage = document.querySelector('#provider-message');
  const showApp = (login) => {
    home.hidden = true;
    app.hidden = false;
    document.body.classList.remove('home-visible');
    if (login) {
      account.open = true;
      account.scrollIntoView({ block: 'start' });
      document.querySelector('#account-username').focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
      document.querySelector('#name').focus({ preventScroll: true });
    }
  };
  const showHome = (focusButton = false) => {
    app.hidden = true;
    home.hidden = false;
    document.body.classList.add('home-visible');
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
  // Una sesión en recuperación debe seguir visible sin interrumpir el combate.
  if (!sessionStorage.getItem('trivia-fighter-session')) showHome();
})();
