# Trivia Fighter: prueba de sala

Prototipo local de combate de preguntas para dos jugadores. Cada uno elige un nombre distinto y ve «(YO)» junto al suyo.

## Cuentas locales

El registro opcional crea un usuario persistente con nombre único global (3 a 20 caracteres ASCII: letras sin acentos, números y guion bajo; mayúsculas y minúsculas se consideran iguales). El servidor identifica al jugador registrado como `@usuario` y reserva ese nombre frente a invitados. La contraseña debe tener al menos 12 caracteres. Se almacenan una derivación scrypt y una sal aleatoria, no la contraseña en texto plano; la sesión usa una cookie HttpOnly, SameSite Strict y un token almacenado mediante hash. La base SQLite queda en `data/accounts.sqlite`, excluida de Git. Se necesita Node.js 24 o superior.

Se puede seguir jugando como invitado sin límite de partidas en este prototipo; el límite acordado de una prueba aún no se ha implementado. Las cuentas y sesiones dependen del archivo local: conviene realizar copias seguras. No hay recuperación de contraseña, verificación de correo ni administración de cuentas. Antes de un despliegue público se requieren HTTPS correctamente configurado (incluida la cookie Secure detrás de un proxy), protección y límites resistentes a abuso, revisión de seguridad y pruebas reales. El límite de intentos actual es local al proceso y no es una solución distribuida.

En el menú puedes elegir «Contra otra persona» o «Contra la IA». El rival simulado funciona en el servidor sin servicios externos y tiene tres niveles: fácil, normal y difícil, con diferentes tiempos y probabilidades de acierto. Utiliza sus comodines cuando corresponde y lanza el especial al cargarlo. La IA siempre acepta la revancha. Su nivel de rival es independiente del nivel adaptativo de las preguntas de cada jugador.

Al buscar a otra persona, después de elegir personaje se ofrece una partida contra la IA si pasan 20 segundos sin rival. La invitación se cancela si entra otra persona; el jugador decide si la acepta. Antes de empezar se puede cancelar la búsqueda y volver al menú. El servidor permite varias partidas independientes y empareja a dos personas en cada sala pública.

Para jugar con un amigo, elige «Crear sala privada», comparte el código de seis caracteres y espera a que el otro jugador seleccione «Unirme con código». El código solo funciona mientras la sala está activa, admite dos jugadores y también se conserva al reconectar. Las salas y los códigos se guardan en memoria y se pierden al reiniciar el servidor. Un código de invitación no sustituye un sistema de cuentas ni medidas de seguridad para un despliegue público.

El modo contra otra persona funciona entre dispositivos que puedan acceder al servidor; todavía no hay despliegue público. Para probar dos ordenadores, ambos deben poder conectarse a la dirección del servidor en la misma red.

En móviles táctiles pequeños el juego pide orientación horizontal. Durante el combate, la arena y las preguntas se muestran en dos columnas cuando la pantalla es lo bastante baja; en vertical aparece un aviso para girar el dispositivo. Girar el móvil no pausa el reloj de la partida ni el de la pregunta. La disposición requiere pruebas en dispositivos reales y navegadores distintos.

Cuando entran dos personas, cada una recibe preguntas independientes de un banco provisional de 88 preguntas: ocho categorías, cinco niveles y al menos dos preguntas por categoría y nivel. Tienen diez segundos para responder; el servidor verifica la respuesta, muestra el resultado y envía otra pregunta. Cada jugador empieza en el nivel uno; acertar sube un nivel y fallar o agotar el tiempo lo baja, entre uno y cinco. El orden de categorías se mezcla por separado en cada partida y se mezclan las respuestas. Cada jugador agota las preguntas disponibles de cada categoría y nivel antes de repetirlas. En el tramo final del especial se prioriza la especialidad del personaje. La dificultad y las preguntas ya vistas se conservan al reconectar y se reinician al aceptar una revancha. El contenido y el equilibrio de dificultad requieren revisión y pruebas continuas.

Combate provisional: 100 puntos de vida por jugador, 10 de daño por respuesta correcta y máximo tres minutos. El servidor decide el resultado por K.O. o por vida restante; la misma vida produce un empate. Si alguien pierde la conexión durante el combate tiene 10 segundos para volver desde la misma pestaña. Mientras tanto se detienen las preguntas, pero el reloj sigue avanzando. Al regresar ambos reciben preguntas nuevas; si no regresa dentro de plazo, el rival conectado gana por abandono. Si termina antes el reloj general, se decide por vida. Si ambos se desconectan, la sesión se cierra sin ganador conectado.

Antes del combate, cada persona elige uno de los ocho personajes disponibles; ambos pueden escoger el mismo. La partida comienza cuando ambos han elegido y se selecciona al azar uno de sus escenarios. Una respuesta correcta de la especialidad causa 12 puntos de daño en lugar de 10. Cada tres aciertos consecutivos se recuperan hasta cinco puntos de vida, con un máximo de 100; un fallo o el tiempo agotado rompe la racha. Las imágenes son ilustraciones estáticas provisionales. El banco es reducido y requiere revisión y ampliación antes de la entrega pública; puede haber preguntas repetidas.

Cada jugador recibe dos comodines distintos al azar: escudo bloquea el siguiente golpe (incluido el especial); robo de vida prepara una curación de hasta 10 puntos para el siguiente acierto; niebla difumina durante dos segundos el escenario rival sin tapar las preguntas. Para cargar el especial se necesita un acierto en cada una de las siete categorías ajenas a la especialidad y, después, dos aciertos en la especialidad propia; el servidor selecciona entonces preguntas de esa categoría. El especial inflige 25 de daño, puede ser bloqueado por un escudo y se usa una vez por partida. La asignación, efectos y progreso se reinician en una revancha y se conservan durante una reconexión. La niebla dura dos segundos reales, incluso si hay una interrupción.

Al finalizar, ambos jugadores tienen 15 segundos para aceptar una revancha; con las dos aceptaciones empieza una partida nueva, y si alguien rechaza o se agota el plazo se vuelve al menú. El identificador y la credencial temporal de reconexión no son una cuenta de usuario y se conservan solo en la pestaña. Reiniciar el servidor invalida las sesiones.

El resumen final muestra para cada jugador los aciertos, fallos, respuestas agotadas por tiempo, mejor racha y daño efectivo causado. El servidor lleva las estadísticas durante la partida, las conserva al reconectar y las reinicia para cada revancha. No se guardan en una cuenta ni persisten al cerrar la sala.

## Requisitos y ejecución

Instala Node.js y un gestor de paquetes compatible con npm. En esta carpeta, ejecuta `npm install` y después `npm run dev`. Abre `http://localhost:3000` en dos pestañas y entra con nombres diferentes. Para parar el servidor, pulsa Ctrl+C.

Para probar desde otro dispositivo en la misma red, usa la dirección local del ordenador y el puerto 3000; el cortafuegos debe permitir la conexión. No publiques este prototipo directamente en Internet.

`npm run check` revisa los tipos y `npm test` ejecuta las pruebas automáticas de la sala, las reglas y el rival simulado. En combate se permite recuperar la sesión desde la misma pestaña durante los 10 segundos de reconexión; si el servidor se reinicia, la sesión se pierde.
