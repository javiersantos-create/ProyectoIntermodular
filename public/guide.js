/* El diálogo es informativo y nunca pausa el reloj del servidor. */
(function (root) {
  root.createGameGuide = function createGameGuide(dialog, openButtons, closeButton) {
    const isOpen = () => dialog.open === true || dialog.hasAttribute('open');
    function open() {
      if (isOpen()) return;
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    function close() {
      if (!isOpen()) return;
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    openButtons.forEach(button => button.addEventListener('click', open));
    closeButton.addEventListener('click', close);
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    return { close, isOpen };
  };
})(globalThis);
