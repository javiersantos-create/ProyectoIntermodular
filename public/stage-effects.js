/* La coincidencia del escenario solo controla la presentación, no el daño. */
(function (root) {
  root.isHomeStage = function isHomeStage(players, playerId, characters, stageUrl) {
    if (!stageUrl || !playerId || !Array.isArray(players) || !Array.isArray(characters)) return false;
    const player = players.find(item => item.id === playerId);
    const character = player && characters.find(item => item.id === player.characterId);
    return !!character && character.stageUrl === stageUrl;
  };
})(globalThis);
