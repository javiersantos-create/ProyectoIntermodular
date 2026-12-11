#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const translations = [
  ['Joc web multijugador', 'Un joc de preguntes i combats en temps real per a dos jugadors o contra la IA.', 'Jugar a Trivia Fighter'],
  ['Juego web multijugador', 'Un juego de preguntas y combates en tiempo real para dos jugadores o contra la IA.', 'Jugar a Trivia Fighter'],
  ['Multiplayer web game', 'A real-time trivia fighting game for two players or against AI.', 'Play Trivia Fighter'],
];
function prepare(source, destination, gameUrl) {
  if (!path.isAbsolute(source) || !path.isAbsolute(destination)) throw new Error('Las carpetas de origen y destino deben ser rutas absolutas.');
  if (fs.existsSync(destination)) throw new Error('La carpeta de destino ya existe; elige una nueva para no sobrescribir archivos.');
  const url = new URL(gameUrl);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('La dirección del juego debe ser HTTPS y no debe contener credenciales.');
  const files = Object.fromEntries(['index.html', 'javier.js', 'javier.css'].map(name => [name, fs.readFileSync(path.join(source, name), 'utf8')]));
  if (files['index.html'].includes('Trivia Fighter') || files['javier.js'].includes('"p5.play"') || files['javier.css'].includes('.trivia-card-action')) throw new Error('La página ya parece incluir la tarjeta; no se ha generado otra.');
  const grid = files['index.html'].indexOf('<div class="projectes-grella">');
  const marker = '<div class="targeta-projecte" data-categoria="web">';
  const cardIndex = grid < 0 ? -1 : files['index.html'].indexOf(marker, grid);
  if (cardIndex < 0 || !files['javier.css'].includes('.boto-principal')) throw new Error('La estructura de la web ha cambiado; revisa la integración manualmente.');
  const escapedUrl = url.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const card = `<div class="targeta-projecte" data-categoria="web">\n                <div class="projecte-capcalera-banner"><i class="fa-solid fa-gamepad projecte-icona-capcalera" aria-hidden="true"></i></div>\n                <div class="projecte-cos">\n                    <div class="projecte-cat" data-i18n="p5.cat">Joc web multijugador</div>\n                    <h3 class="projecte-titol">Trivia Fighter</h3>\n                    <p class="projecte-desc" data-i18n="p5.desc">Un joc de preguntes i combats en temps real per a dos jugadors o contra la IA.</p>\n                    <div class="projecte-tecnologies"><span class="insignia-tecnica">TypeScript</span><span class="insignia-tecnica">Socket.IO</span><span class="insignia-tecnica">SQLite</span></div>\n                    <a class="boto boto-principal trivia-card-action" href="${escapedUrl}" target="_blank" rel="noopener noreferrer" data-i18n="p5.play">Jugar a Trivia Fighter</a>\n                </div>\n            </div>\n\n            `;
  files['index.html'] = files['index.html'].slice(0, cardIndex) + card + files['index.html'].slice(cardIndex);
  const positions = ['ca', 'es', 'en'].map(language => files['javier.js'].search(new RegExp(`\\b${language}\\s*:\\s*\\{`)));
  const markers = [...files['javier.js'].matchAll(/"p1\.cat"\s*:/g)].map(match => match.index);
  if (positions.some(position => position < 0) || markers.length !== 3 || !(positions[0] < markers[0] && markers[0] < positions[1] && positions[1] < markers[1] && markers[1] < positions[2] && positions[2] < markers[2])) throw new Error('Las secciones de idioma han cambiado; revisa la integración manualmente.');
  let count = 0;
  files['javier.js'] = files['javier.js'].replace(/^(\s*)"p1\.cat":/gm, (match, spaces) => {
    if (count >= translations.length) throw new Error('Hay más idiomas de los esperados; revisa la integración.');
    const [category, description, play] = translations[count++];
    return `${spaces}"p5.cat": ${JSON.stringify(category)},\n${spaces}"p5.desc": ${JSON.stringify(description)},\n${spaces}"p5.play": ${JSON.stringify(play)},\n${spaces}"p1.cat":`;
  });
  if (count !== translations.length || !/\bca\s*:\s*\{/.test(files['javier.js']) || !/\bes\s*:\s*\{/.test(files['javier.js']) || !/\ben\s*:\s*\{/.test(files['javier.js'])) throw new Error('No se han encontrado las tres secciones de traducción esperadas.');
  new vm.Script(files['javier.js'], { filename: 'javier.js' });
  files['javier.css'] += '\n.trivia-card-action { margin-top: 1rem; text-decoration: none; text-align: center; }\n';
  fs.mkdirSync(destination, { mode: 0o700 });
  try { for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(destination, name), content, { flag: 'wx' }); }
  catch (error) { fs.rmSync(destination, { recursive: true, force: true }); throw error; }
  return Object.keys(files);
}
if (require.main === module) {
  const [source, destination, url, ...extra] = process.argv.slice(2);
  if (!source || !destination || !url || extra.length) { console.error('Uso: node tools/prepare-portfolio.cjs /origen /carpeta-nueva https://direccion-del-juego'); process.exitCode = 1; }
  else try { console.log(`Archivos preparados: ${prepare(source, destination, url).join(', ')}. La web publicada no se ha modificado.`); }
  catch (error) { console.error(`No se preparó la copia: ${error.message}`); process.exitCode = 1; }
}
module.exports = { prepare };
