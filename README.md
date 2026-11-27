# Trivia Fighter: prueba de sala

Prototipo local de combate de preguntas para dos jugadores. Cada uno elige un nombre distinto y ve «(YO)» junto al suyo.

Cuando entran dos personas, cada una recibe preguntas independientes de un pequeño banco provisional. Tienen diez segundos para responder; el servidor verifica la respuesta, muestra el resultado y envía otra pregunta. Los niveles se incorporarán más adelante.

Combate provisional: 100 puntos de vida por jugador, 10 de daño por respuesta correcta y máximo tres minutos. El servidor decide el resultado por K.O. o por vida restante; la misma vida produce un empate. Si alguien pierde la conexión durante el combate tiene 10 segundos para volver desde la misma pestaña. Mientras tanto se detienen las preguntas, pero el reloj sigue avanzando. Al regresar ambos reciben preguntas nuevas; si no regresa dentro de plazo, el rival conectado gana por abandono. Si termina antes el reloj general, se decide por vida. Si ambos se desconectan, la sesión se cierra sin ganador conectado.

Antes del combate, cada persona elige uno de los ocho personajes disponibles; ambos pueden escoger el mismo. La partida comienza cuando ambos han elegido y se selecciona al azar uno de sus escenarios. Una respuesta correcta de la especialidad causa 12 puntos de daño en lugar de 10. Cada tres aciertos consecutivos se recuperan hasta cinco puntos de vida, con un máximo de 100; un fallo o el tiempo agotado rompe la racha. Las imágenes son ilustraciones estáticas provisionales y las preguntas aún no tienen dificultad adaptativa.

Al finalizar, ambos jugadores tienen 15 segundos para aceptar una revancha; con las dos aceptaciones empieza una partida nueva, y si alguien rechaza o se agota el plazo se vuelve al menú. El identificador y la credencial temporal de reconexión no son una cuenta de usuario y se conservan solo en la pestaña. Reiniciar el servidor invalida las sesiones.

## Requisitos y ejecución

Instala Node.js y un gestor de paquetes compatible con npm. En esta carpeta, ejecuta `npm install` y después `npm run dev`. Abre `http://localhost:3000` en dos pestañas y entra con nombres diferentes. Para parar el servidor, pulsa Ctrl+C.

Para probar desde otro dispositivo en la misma red, usa la dirección local del ordenador y el puerto 3000; el cortafuegos debe permitir la conexión. No publiques este prototipo directamente en Internet.

`npm run check` revisa los tipos y `npm test` prueba la gestión básica de la sala. La sala es única, tiene capacidad para dos personas y se vacía al cerrar o perder la conexión; la reconexión de 10 segundos corresponde a la futura partida, no a esta prueba inicial.
