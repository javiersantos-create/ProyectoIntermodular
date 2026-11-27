# Trivia Fighter: prueba de sala

Prototipo local para comprobar la conexión de dos jugadores. Cada uno elige un nombre distinto y ve «(YO)» junto al suyo. Aún no hay combate ni reconexión de partida.

## Requisitos y ejecución

Instala Node.js y un gestor de paquetes compatible con npm. En esta carpeta, ejecuta `npm install` y después `npm run dev`. Abre `http://localhost:3000` en dos pestañas y entra con nombres diferentes. Para parar el servidor, pulsa Ctrl+C.

Para probar desde otro dispositivo en la misma red, usa la dirección local del ordenador y el puerto 3000; el cortafuegos debe permitir la conexión. No publiques este prototipo directamente en Internet.

`npm run check` revisa los tipos y `npm test` prueba la gestión básica de la sala. La sala es única, tiene capacidad para dos personas y se vacía al cerrar o perder la conexión; la reconexión de 10 segundos corresponde a la futura partida, no a esta prueba inicial.
