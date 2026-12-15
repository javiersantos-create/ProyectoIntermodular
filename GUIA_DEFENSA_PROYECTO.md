# Trivia Fighter · guía para la presentación

Esta guía describe el prototipo tal como está construido. Conviene enseñar una partida real y distinguir lo implementado de lo pendiente.

## Qué hace

Juego de preguntas y lucha para dos jugadores o contra una IA. Una respuesta correcta provoca un ataque; hay personajes con especialidad, rachas, comodines y un ataque especial. Una partida dura como máximo tres minutos y cada pregunta tiene diez segundos. La interfaz está en castellano y se ha diseñado para móvil horizontal y ordenador.

## Arquitectura: cómo encajan las piezas

1. El navegador carga **HTML, CSS y JavaScript** desde la carpeta `public`. HTML define la estructura, CSS el diseño y JavaScript actualiza las pantallas y envía acciones.
2. **Node.js** ejecuta el servidor; se ha elegido para usar JavaScript también en el servidor. El código de servidor está escrito en **TypeScript**, que añade comprobación de tipos durante el desarrollo. `npm run check` comprueba los tipos.
3. **Express** entrega la web y los recursos de `imagenes`, y proporciona rutas HTTP para cuentas, personajes y otros datos.
4. **Socket.IO** mantiene la comunicación bidireccional de la partida. Cada cliente envía eventos al servidor y recibe eventos de la sala. Puede usar WebSocket y otros mecanismos según las condiciones de conexión.
5. **SQLite**, mediante `node:sqlite`, guarda cuentas, sesiones, historial y preguntas en dos archivos. Se eligió porque es gratuita, local y sencilla de instalar y copiar para un prototipo pequeño. Para mayor concurrencia o varios servidores habría que evaluar otra arquitectura y base de datos.
6. **Git** guarda versiones y permite trabajar en ramas. `Integracion` reúne el trabajo que se está probando; `main` no se actualiza automáticamente. GitHub almacena una copia remota. Una rama no es un servidor del juego.

## Cómo se conectan dos personas

- El primer jugador crea una sala privada y recibe un código; el segundo utiliza ese código. El servidor mantiene salas independientes en memoria y acepta como máximo dos jugadores por sala.
- Cada participante recibe un identificador UUID y un secreto de reconexión generado por el servidor. El cliente compara el identificador con el propio para mostrar «(YO)» únicamente al lado de su nombre.
- El servidor controla la vida, las rondas, los plazos, los comodines y el resultado. Envía la pregunta a cada jugador y valida su respuesta; el cliente no decide por sí mismo el daño. Los eventos actualizan las pantallas en tiempo real.
- Cada jugador tiene su propia pregunta y temporizador. Si alguien se desconecta durante una partida dispone de diez segundos para intentar recuperarla; el reloj continúa.
- Para una revancha entre personas en el funcionamiento normal, ambos han de aceptarla dentro del plazo y cumplir las reglas de cuenta. La prueba aislada de empate se configuró aparte para facilitar la demostración y no cambia las reglas normales.

## Estructura de la base de datos

El servidor utiliza por defecto `data/questions.sqlite` y `data/accounts.sqlite`; la variable `TRIVIA_DATA_DIR` permite usar otra carpeta. La copia de prueba por Internet usa datos separados, por lo que sus cuentas no son las de la instalación normal.

- **questions**: `id` como clave primaria, categoría, dificultad de 1 a 5, enunciado, cuatro opciones guardadas como JSON y el índice de la respuesta correcta. Hay un índice por categoría y dificultad. Las preguntas iniciales se insertan si no existen; modificar el código semilla no implica actualizar automáticamente registros existentes.
- **users**: identificador, nombre único, sal y hash de contraseña. El servidor normaliza el nombre antes de guardarlo; SQLite impone la restricción de unicidad.
- **user_emails**: relaciona un usuario con un correo único. En modo local no se comprueba su propiedad; el modo verificado requiere configurar SMTP y HTTPS.
- **verified_emails** y **email_actions**: registran qué cuentas han verificado el correo y guardan hashes de enlaces de un solo uso con fecha de caducidad; solo se usan para la verificación y recuperación configuradas.
- **sessions**: almacena el hash del token de sesión, usuario y caducidad; el token original viaja mediante cookie.
- **guest_trials**: registra la prueba de invitado y su caducidad, con un token resumido.
- **match_history**: guarda resultados y estadísticas asociados a una cuenta; tiene un índice por usuario y fecha y limita el historial conservado por usuario.

Las contraseñas no se guardan en texto plano: se deriva un hash con `scrypt` y una sal aleatoria. Hay identificadores y secretos aleatorios. Esto no sustituye una auditoría de seguridad ni convierte el prototipo en un servicio listo para uso público permanente.

## Preguntas que puede hacer el profesor

**¿Qué pasa cuando acierto?** El navegador envía la respuesta; el servidor comprueba la ronda y su plazo, calcula si es correcta y actualiza el estado. Después notifica a los jugadores. El servidor es la fuente de verdad.

**¿Cómo evitáis dos nombres registrados iguales?** Se normalizan y se consulta la existencia; además, la base de datos tiene `UNIQUE` sobre `username`, que protege también frente a solicitudes simultáneas. El identificador de usuario es otro campo distinto.

**¿Qué pasa si se reinicia el servidor?** Las cuentas, preguntas e historial persistidos permanecen en sus archivos SQLite. Las salas y partidas activas se mantienen en memoria y se pierden; se puede terminar la conexión sin guardar una partida incompleta.

**¿Por qué Socket.IO y no solo HTTP?** Necesitamos notificar eventos a los dos navegadores durante la partida. HTTP sigue usándose para servir la web y algunas rutas; Socket.IO facilita comunicación interactiva y reconexión.

**¿La IA consulta un modelo externo?** No. Es un rival automatizado del servidor con tiempos y probabilidades de acierto según su nivel. No requiere una API de IA de pago.

**¿De dónde salen los sonidos nuevos?** Los efectos de victoria, derrota y empate se sintetizan con Web Audio en el navegador; se activan desde ajustes. Son tonos, no voces grabadas.

**¿Qué falta?** Pruebas reales completas, validación de equilibrio, revisar las licencias y permisos de imágenes, despliegue permanente y seguridad de producción. Google requiere un origen de producción y una prueba real en ese entorno; Apple se retiró por decisión del usuario. El flujo de verificación del correo debe configurarse y probarse con un proveedor real. La funcionalidad de idiomas adicionales sigue pendiente.

## Demostración local y por Internet

- Para un mismo ordenador, iniciar el servidor y abrirlo en dos navegadores o perfiles independientes. Para dos dispositivos en la misma red, usar la dirección local del ordenador que ejecuta el servidor y el puerto; el ordenador debe seguir encendido y el cortafuegos permitir el acceso.
- La demostración temporal por Internet usa un Quick Tunnel de Cloudflare hacia una copia local aislada. El enlace cambia al reiniciar, no tiene garantía de disponibilidad y se pierde si se cierra el túnel o se apaga el ordenador. No es un despliegue permanente ni garantiza persistencia. No introducir contraseñas personales ni información sensible en esta copia de prueba.
- Antes de enseñar, comprobar acceso desde dos dispositivos reales, crear una sala privada, jugar, enseñar resultado y estadísticas, comprobar sonido y tener la guía de pruebas a mano.

Fuente del túnel: https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/
