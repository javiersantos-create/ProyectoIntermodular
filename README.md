# Trivia Fighter: prueba de sala

Prototipo local para comprobar la conexión de dos jugadores. Cada uno elige un nombre distinto y ve «(YO)» junto al suyo. Aún no hay combate ni reconexión de partida.

Cuando entran dos personas, cada una recibe preguntas independientes de un pequeño banco provisional. Tienen seis segundos para responder; el servidor verifica la respuesta, muestra el resultado y envía otra pregunta. Al desconectarse alguien, las preguntas se detienen hasta que haya dos jugadores de nuevo. Los niveles y la reconexión se incorporarán más adelante.

Combate provisional: 100 puntos de vida por jugador, 10 de daño por respuesta correcta y máximo tres minutos. El servidor decide el resultado por K.O. o por vida restante; la misma vida produce un empate. Si alguien se desconecta, el combate se interrumpe y no cuenta como victoria: la reconexión de 10 segundos está pendiente de implementación. Al terminar, hay que volver a entrar para iniciar otra partida; todavía no hay botón de revancha.

## Requisitos y ejecución

Instala Node.js y un gestor de paquetes compatible con npm. En esta carpeta, ejecuta `npm install` y después `npm run dev`. Abre `http://localhost:3000` en dos pestañas y entra con nombres diferentes. Para parar el servidor, pulsa Ctrl+C.

Para probar desde otro dispositivo en la misma red, usa la dirección local del ordenador y el puerto 3000; el cortafuegos debe permitir la conexión. No publiques este prototipo directamente en Internet.

`npm run check` revisa los tipos y `npm test` prueba la gestión básica de la sala. La sala es única, tiene capacidad para dos personas y se vacía al cerrar o perder la conexión; la reconexión de 10 segundos corresponde a la futura partida, no a esta prueba inicial.
