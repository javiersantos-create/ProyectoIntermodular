# Trivia Fighter: prueba de sala

Prototipo local de combate de preguntas para dos jugadores. Cada uno elige un nombre distinto y ve «(YO)» junto al suyo.

## Cuentas locales

El registro opcional crea un usuario persistente con nombre único global (3 a 20 caracteres ASCII: letras sin acentos, números y guion bajo; mayúsculas y minúsculas se consideran iguales). El servidor identifica al jugador registrado como `@usuario` y reserva ese nombre frente a invitados. La contraseña debe tener al menos 12 caracteres. Se almacenan una derivación scrypt y una sal aleatoria, no la contraseña en texto plano; la sesión usa una cookie HttpOnly, SameSite Strict y un token almacenado mediante hash. La base SQLite queda en `data/accounts.sqlite`, excluida de Git. Se necesita Node.js 24 o superior.

Cada navegador dispone de una partida de prueba como invitado: se consume al iniciar el combate, no al entrar en una sala o cancelar la espera. Se puede reconectar a esa misma partida, pero para volver a jugar o pedir revancha hay que iniciar sesión. El servidor guarda un identificador de prueba mediante hash y el navegador recibe una cookie HttpOnly con una vigencia de un año. Borrar las cookies, usar otro navegador o perder la base permite obtener otra prueba: no es una garantía contra evasiones. Los registros caducados se eliminan al crear nuevas pruebas. Las cuentas, sesiones y pruebas dependen del archivo local: conviene realizar copias seguras. El acceso con correo y contraseña está disponible para pruebas locales, pero no verifica la propiedad del correo; usa datos ficticios. La integración de Google requiere configurar el origen de producción y probarlo; la verificación y recuperación de correo están implementadas de forma opcional, pendientes de SMTP y prueba real; la administración de cuentas sigue pendiente. Antes de un despliegue público se requieren HTTPS correctamente configurado (incluida la cookie Secure detrás de un proxy), protección y límites resistentes a abuso, revisión de seguridad y pruebas reales. El límite de intentos actual es local al proceso y no es una solución distribuida.

En el menú puedes elegir «Contra otra persona» o «Contra la IA». El rival simulado funciona en el servidor sin servicios externos y tiene tres niveles: fácil, normal y difícil, con diferentes tiempos y probabilidades de acierto. Utiliza sus comodines cuando corresponde y lanza el especial al cargarlo. La IA siempre acepta la revancha. Su nivel de rival es independiente del nivel adaptativo de las preguntas de cada jugador.

Al buscar a otra persona, después de elegir personaje se ofrece una partida contra la IA si pasan 20 segundos sin rival. La invitación se cancela si entra otra persona; el jugador decide si la acepta. Antes de empezar se puede cancelar la búsqueda y volver al menú. El servidor permite varias partidas independientes y empareja a dos personas en cada sala pública.

Tras elegir personaje, mientras espera al rival, el jugador puede iniciar una trivia opcional con preguntas fáciles y diez segundos para responder. Su estado es individual y no afecta a la vida, dificultad ni historial del combate; la interfaz se cierra al salir, perder la conexión o comenzar la partida. El cliente solicita `warmup:next` y recibe `{ok, question}` con `token`, `text`, `category`, `options` y `durationMs`, sin la respuesta correcta. Después envía `warmup:answer` con `{token, index}` y recibe `correct`, `incorrect` o `timeout`. Una pregunta activa no puede sustituirse hasta responder o agotar el tiempo, y los tokens usados o ajenos se rechazan. Las respuestas de red que llegan después de cerrar la trivia se ignoran. Si el temporizador del navegador se retrasa, un clic tras el plazo local no envía la respuesta; el servidor sigue validando los tiempos. La interfaz necesita prueba visual en navegadores y dispositivos reales.

Para jugar con un amigo, elige «Crear sala privada», comparte el código de seis caracteres y espera a que el otro jugador seleccione «Unirme con código». También puedes pulsar «Copiar enlace de invitación» y compartirlo: al abrirlo, el rival verá el código y el modo de sala privada ya rellenados, pero debe pulsar «Entrar». El enlace contiene el código y solo funcionará en otro dispositivo si este puede acceder a la misma dirección del servidor; `localhost` apunta al propio dispositivo. El portapapeles puede requerir HTTPS o localhost; si falla, selecciona el enlace visible para copiarlo manualmente o comparte el código. El código solo funciona mientras la sala está activa, admite dos jugadores y también se conserva al reconectar. Las salas y los códigos se guardan en memoria y se pierden al reiniciar el servidor. Un código de invitación no sustituye un sistema de cuentas ni medidas de seguridad para un despliegue público.

El modo contra otra persona funciona entre dispositivos que puedan acceder al servidor; todavía no hay despliegue público. Para probar dos ordenadores, ambos deben poder conectarse a la dirección del servidor en la misma red.

En móviles táctiles pequeños el juego pide orientación horizontal. Durante el combate horizontal, las vidas y el cronómetro aparecen arriba, la arena en el centro y las preguntas y respuestas debajo; en vertical aparece un aviso para girar el dispositivo. Girar el móvil no pausa el reloj de la partida ni el de la pregunta. La disposición requiere pruebas en dispositivos reales y navegadores distintos.

Cuando entran dos personas, cada una recibe preguntas independientes de un banco provisional de 169 preguntas, inicializado en `questions.sqlite` dentro de la carpeta de datos: ocho categorías, cinco niveles y al menos tres preguntas por categoría y nivel. Tienen diez segundos para responder; al agotarse el contador local se desactivan los botones mientras llega el resultado. El servidor decide si la respuesta llegó a tiempo, verifica el resultado y envía otra pregunta. Cada jugador empieza en el nivel uno; acertar sube un nivel y fallar o agotar el tiempo lo baja, entre uno y cinco. El orden de categorías se mezcla por separado en cada partida y se mezclan las respuestas. Cada jugador agota las preguntas disponibles de cada categoría y nivel antes de repetirlas. En el tramo final del especial se prioriza la especialidad del personaje. La dificultad y las preguntas ya vistas se conservan al reconectar y se reinician al aceptar una revancha. El contenido y el equilibrio de dificultad requieren revisión y pruebas continuas.

Combate provisional: 100 puntos de vida por jugador, 10 de daño por respuesta correcta y máximo tres minutos. El servidor decide el resultado por K.O. o por vida restante; la misma vida produce un empate. Si alguien pierde la conexión durante el combate tiene 10 segundos para volver desde la misma pestaña. Mientras tanto se detienen las preguntas, pero el reloj sigue avanzando. Al regresar ambos reciben preguntas nuevas; si no regresa dentro de plazo, el rival conectado gana por abandono. Si termina antes el reloj general, se decide por vida. Si ambos se desconectan, la sesión se cierra sin ganador conectado.

Antes del combate, cada persona elige uno de los ocho personajes disponibles; ambos pueden escoger el mismo. La partida comienza cuando ambos han elegido y se selecciona al azar uno de sus escenarios. Una respuesta correcta de la especialidad causa 12 puntos de daño en lugar de 10. Cada tres aciertos consecutivos se recuperan hasta cinco puntos de vida, con un máximo de 100; un fallo o el tiempo agotado rompe la racha. Los personajes usan recortes transparentes generados a partir de las ilustraciones originales; sus detalles pueden variar. El movimiento de espera, los golpes y los destellos animan imágenes completas y no son animaciones articuladas. Las imágenes originales se conservan. El banco es reducido y requiere revisión y ampliación antes de la entrega pública; puede haber preguntas repetidas.

Al responder, la opción elegida se resalta y, cuando el servidor envía el resultado, se indican la respuesta correcta y la incorrecta seleccionada con color y símbolos. Los ataques y bloqueos tienen animaciones breves activadas en el juego y respetan la preferencia del sistema de reducir movimiento. El sonido es opcional, comienza desactivado y se activa mediante el botón «Sonido»; se generan tonos breves en el navegador sin descargar archivos ni usar servicios externos. La selección de sonido dura solo hasta recargar la página. Los navegadores pueden bloquear el audio; en ese caso el combate sigue funcionando. La experiencia visual, sonora y táctil requiere pruebas en navegadores y dispositivos reales.

Cuando un personaje lanza su ataque especial en su propio escenario, el prototipo muestra un resplandor y un aviso diferenciados; si gana en ese escenario, se destaca la victoria. Es una primera presentación visual: no modifica daño, escudos ni resultado. La coincidencia se calcula con el escenario anunciado por el servidor y se restablece en cada partida. Falta revisar estos efectos visualmente y desarrollar una presentación más elaborada.

Cada jugador recibe dos comodines distintos al azar: escudo bloquea el siguiente golpe (incluido el especial); robo de vida prepara una curación de hasta 10 puntos para el siguiente acierto; niebla difumina durante dos segundos el escenario rival sin tapar las preguntas. Para cargar el especial se necesita un acierto en cada una de las siete categorías ajenas a la especialidad y, después, dos aciertos en la especialidad propia. El servidor reserva esa especialidad para el tramo final, evitando gastarla antes de completar las otras categorías. Con nueve aciertos seguidos y sin bloqueos o curaciones del rival, la carga queda lista antes del K.O.; el equilibrio real debe comprobarse jugando. El especial inflige 25 de daño, puede ser bloqueado por un escudo y se usa una vez por partida. La asignación, efectos y progreso se reinician en una revancha y se conservan durante una reconexión. La niebla dura dos segundos reales, incluso si hay una interrupción.

Al finalizar, ambos jugadores tienen 15 segundos para aceptar una revancha; con las dos aceptaciones empieza una partida nueva, y si alguien rechaza o se agota el plazo se vuelve al menú. Si no llega la confirmación de la solicitud, la interfaz permite reintentar mientras siga abierto el plazo. El identificador y la credencial temporal de reconexión no son una cuenta de usuario y se conservan solo en la pestaña. Reiniciar el servidor invalida las sesiones.

El resumen final muestra para cada jugador los aciertos, fallos, respuestas agotadas por tiempo, mejor racha y daño efectivo causado. El servidor conserva las estadísticas al reconectar y las reinicia en cada revancha. Al terminar un combate, cada cuenta participante guarda un resumen privado: resultado, motivo, modo, fecha y estadísticas propias, sin guardar el nombre del rival. Cada cuenta conserva como máximo sus 100 partidas más recientes y puede consultar hasta 20 desde el menú, filtrando por modo y resultado; los invitados no guardan historial. El resumen de victorias y precisión se calcula sobre todas las partidas conservadas, sin aplicar los filtros, e incluye los tiempos agotados en el total de preguntas. Si no se puede guardar, se avisa al jugador. La base local se excluye de Git y debe incluirse en las copias de seguridad.

## Requisitos y ejecución

Instala Node.js y un gestor de paquetes compatible con npm. En esta carpeta, ejecuta `npm install` y después `npm run dev`. Abre `http://localhost:3000` en dos perfiles o navegadores independientes y entra con nombres diferentes. Dos pestañas del mismo perfil comparten las cookies de cuenta e invitado. Para parar el servidor, pulsa Ctrl+C.

Para probar desde otro dispositivo en la misma red, usa la dirección local del ordenador y el puerto 3000; el cortafuegos debe permitir la conexión. No publiques este prototipo directamente en Internet.

`npm run check` revisa los tipos y `npm test` ejecuta las pruebas automáticas de la sala, las reglas y el rival simulado. En combate se permite recuperar la sesión desde la misma pestaña durante los 10 segundos de reconexión; si el servidor se reinicia, la sesión se pierde.

Al cerrar Socket.IO de forma controlada, se cancelan los temporizadores de las salas antes de cerrar la base de datos. El arranque normal también solicita ese cierre al recibir Ctrl+C (SIGINT) o SIGTERM. Una partida que se interrumpe por el cierre no se termina ni se guarda como resultado; si una prueba de invitado ya había comenzado, se considera utilizada. Esto no sustituye las copias de seguridad ni garantiza la recuperación ante cortes de corriente, cierres forzados o caídas inesperadas.

De forma opcional, `TRIVIA_DATA_DIR` permite elegir la carpeta de la base de datos y `PORT` el puerto; `PORT=0` solicita un puerto libre y se muestra el puerto elegido. La carpeta alternativa puede estar fuera de `data/`: comprueba que la base y sus copias no se incluyan en Git.

## Copia de seguridad local

Con Node.js 24 y las dependencias instaladas, ejecuta `pnpm backup /ruta/absoluta/a/carpeta-existente`. El destino debe estar fuera del proyecto y de la carpeta de datos. El comando usa `accounts.sqlite` y, si ya existe, `questions.sqlite` en `data/` o en la carpeta indicada por `TRIVIA_DATA_DIR`. Obtiene una instantánea de cada base con SQLite, comprueba su integridad, crea archivos nuevos sin sobrescribir otros y aplica permisos locales 600 cuando el sistema de archivos los respeta. Son copias separadas, no una instantánea atómica entre ambas bases; si falta el banco de preguntas, el comando lo indica. Requiere que el destino admita enlaces físicos; si no, informa del error.

La copia contiene datos privados de cuentas, sesiones e historial: guárdala en un lugar privado, mantenla fuera de Git y protégela también en el destino. Los permisos no cifran la copia. Comprueba periódicamente su recuperación en una carpeta y base de pruebas aisladas. No se incluye un comando de restauración automática: sustituir una base real puede perder cambios recientes y reactivar sesiones antiguas, por lo que requiere detener el servicio y preparar un procedimiento seguro. La herramienta no hace copias automáticas ni sustituye una copia externa.

La guía «Cómo jugar» está disponible en el botón de ajustes, arriba a la derecha en todas las pantallas, incluido el combate. Explica las reglas y advierte que abrirla no detiene el reloj. Se cierra al comenzar o reanudar una partida, al terminarla y al perder la conexión. Usa el diálogo nativo del navegador cuando está disponible; queda pendiente la revisión visual y de teclado en navegadores y dispositivos reales.

Para preparar una demostración y registrar los resultados, consulta [PRUEBAS_MANUALES.md](PRUEBAS_MANUALES.md) y [REGISTRO_PRUEBAS.md](REGISTRO_PRUEBAS.md). La guía incluye una carpeta de datos aislada para no alterar las cuentas habituales.

Mientras la guía está abierta, las teclas 1 a 4 no seleccionan respuestas del combate; al cerrarla, los atajos vuelven a estar disponibles durante una pregunta activa. El reloj sigue contando.

La prueba automática de recorrido integrado conecta dos cuentas a una sala privada y comprueba registro, espera, reconexión, resultado, historial y revancha. Utiliza daño aumentado solo para terminar rápido y no sustituye las pruebas visuales ni de equilibrio en una partida real.

Si el rival se desconecta durante el combate, la guía se cierra para mostrar el aviso de reconexión. El reloj general sigue contando.

La música de combate se crea en el navegador con una secuencia original de notas sintetizadas; no utiliza grabaciones de terceros ni servicios externos. Empieza desactivada y se controla por separado de los efectos de sonido. El mismo botón de ajustes, situado arriba a la derecha durante todo el juego, permite controlar su volumen independientemente del sonido de los efectos. Su ritmo sube cuando cualquiera de los jugadores llega a 50 o 25 puntos de vida, o cuando quedan 60 o 30 segundos, respectivamente. Se detiene al terminar o durante una desconexión y vuelve si se reanuda el combate con la música activada. Si el sistema interrumpe el audio y después lo devuelve al estado activo, la música intenta continuar durante el combate si sigue activada. La preferencia dura hasta recargar y el navegador puede bloquear o no reanudar el audio. Quedan pendientes la escucha y el ajuste en dispositivos reales.

Cada barra de vida muestra un corazón y un texto que identifica al jugador. Con 25 puntos de vida o menos se destaca el aviso «Vida crítica» con texto y color; el aviso desaparece si la vida vuelve a superar 25. La barra conserva una etiqueta accesible; su presentación debe revisarse visualmente en móvil.

Si el servidor rechaza un comodín o el especial, o falla la confirmación, el combate muestra un aviso y permite reintentarlo cuando el estado disponible lo permite.

Si se pierde la confirmación al entrar en una sala, el cliente restablece su conexión y pide reintentar. Esto libera la conexión anterior; no se entra automáticamente en otra sala. La disponibilidad de red y la limpieza efectiva de la sala deben verificarse en una prueba real.

Para una demostración con Mac y móvil en la misma red, consulta [GUIA_DEMOSTRACION.md](GUIA_DEMOSTRACION.md). El servidor de prueba utiliza HTTP y no está preparado para publicarse en Internet.

La revisión puntual de cinco preguntas y sus fuentes se describe en [FUENTES_PREGUNTAS.md](FUENTES_PREGUNTAS.md). El resto del banco y la dificultad siguen pendientes de revisión.

Esta versión visual de revisión conserva los originales y añade recortes PNG transparentes, movimiento de espera, desplazamientos de ataque y un destello para el especial. Se respeta la preferencia del sistema para reducir movimiento. Falta revisión visual y de rendimiento en navegadores y móviles reales.

La revisión de combate añade anticipación y avance hacia el rival, reacción retardada, indicación de daño o bloqueo y movimiento breve de cámara. Son efectos sobre imágenes completas y no movimientos articulados. Respetan la preferencia del sistema para reducir movimiento y requieren comprobación visual en navegadores y dispositivos reales.

## Correo y banco de preguntas para pruebas locales

En la portada, «Iniciar sesión o crear cuenta» > «Continuar con correo» permite registrar una cuenta con correo, nombre único y contraseña, o iniciar sesión con correo y contraseña. El correo se normaliza para evitar duplicados, pero todavía no se verifica que pertenezca a quien lo introduce; utiliza direcciones ficticias y contraseñas de prueba. Las cuentas antiguas con nombre de usuario siguen funcionando en modo local. El modo opcional de verificación y recuperación necesita SMTP y HTTPS y todavía no se ha probado con un proveedor real; no publiques el modo local sin revisión de seguridad.

Al arrancar, el servidor crea `questions.sqlite` en la carpeta de datos y añade las preguntas iniciales de `src/questions.ts` sin sobrescribir las existentes. Las partidas y la trivia de espera usan el contenido cargado de esa base al iniciar el servidor; si se modifica externamente, hay que reiniciarlo. No existe aún una pantalla de administración de preguntas. Incluye la base en las copias de seguridad.

La pantalla de espera, el acceso local y el resultado se adaptan a una distribución horizontal de dos columnas. En contenidos extensos puede ser necesario desplazar un panel; se mantiene visible el ajuste global. Hay que comprobarlos en dispositivos reales.

Google está preparado y requiere configuración y prueba real; el acceso con Apple se ha retirado por decisión del proyecto. Consulta [CONFIGURACION_ACCESO.md](CONFIGURACION_ACCESO.md).

En combate, los comodines y el ataque especial están visibles; el botón avisa cuando el especial está listo. El mismo diseño se utiliza contra IA y contra otra persona. En pantallas pequeñas o con textos largos, el panel de preguntas o el de poderes puede desplazarse.

En horizontal, el escenario ocupa el fondo de la batalla y los luchadores se sitúan cerca de las preguntas. Al terminar, el resultado y las estadísticas se agrupan en el centro; en pantallas pequeñas el resumen puede desplazarse.

Al terminar una partida, cada jugador ve su pantalla de victoria o derrota con los nombres de ambos; si hay empate se muestra la imagen de empate. El botón Estadísticas abre y cierra el resumen de los dos jugadores.

Cada resultado tiene un efecto sonoro sintetizado distinto: victoria ascendente, derrota descendente y empate equilibrado. Se escuchan si el sonido está activado en ajustes y el navegador permite audio.

Para preparar la exposición, consulta `GUIA_DEFENSA_PROYECTO.md`: arquitectura, bases de datos, conexión de dos jugadores, preguntas frecuentes y límites de la demostración.

La configuración de HTTPS mediante un proxy local de confianza y la demostración temporal por Internet se explican en `GUIA_INTERNET.md`. Esta configuración es para pruebas; no convierte el proyecto en un servicio público permanente.

Para preparar el servidor sin `tsx` en ejecución, instala las dependencias, ejecuta `npm run build` y después `npm run start:prod` desde la carpeta del proyecto. Los recursos de `public/` e `imagenes/` deben acompañar al servidor; `TRIVIA_DATA_DIR` debe apuntar a almacenamiento persistente. `npm run backup:prod -- /ruta/absoluta` usa el programa de copia compilado. Consulta `GUIA_INTERNET.md` antes de exponer una demostración.

### Instalación móvil

El manifiesto y los iconos preparan la instalación como aplicación web. Consulta [INSTALACION_MOVIL.md](INSTALACION_MOVIL.md); faltan HTTPS público y pruebas en dispositivos físicos.
