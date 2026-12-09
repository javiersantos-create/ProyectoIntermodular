/* Un enlace solo preselecciona la sala: el servidor sigue validando el acceso. */
(function (root) {
  function normalize(code) {
    if (typeof code !== 'string') return null;
    const value = code.trim().toUpperCase();
    return /^[A-HJ-NP-Z2-9]{6}$/.test(value) ? value : null;
  }
  root.readRoomInvite = function readRoomInvite(search) {
    const values = new URLSearchParams(search).getAll('sala');
    return values.length === 1 ? normalize(values[0]) : null;
  };
  root.createRoomInviteLink = function createRoomInviteLink(address, code) {
    const normalized = normalize(code);
    if (!normalized) return null;
    const url = new URL(address);
    url.search = ''; url.hash = '';
    url.searchParams.set('sala', normalized);
    return url.toString();
  };
})(globalThis);
