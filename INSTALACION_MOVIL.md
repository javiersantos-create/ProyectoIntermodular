# Abrir e instalar Trivia Fighter

## Estado de esta preparación

La aplicación está preparada para abrirse por una URL y ofrece un manifiesto con iconos para añadirla a la pantalla de inicio. Todavía hace falta un servidor accesible por HTTPS y comprobar la instalación, las partidas, el inicio con Google y la orientación en iPhone y Android físicos. El manifiesto solicita orientación horizontal; cada navegador decide si respeta esa preferencia. Si el móvil está vertical, el juego pide girarlo.

## Cuando tengamos un enlace público HTTPS

- **iPhone:** abre el enlace en Safari, pulsa Compartir → Añadir a pantalla de inicio y, si aparece, activa «Abrir como aplicación web». La disponibilidad y las etiquetas pueden cambiar según la versión de iOS.
- **Android:** abre el enlace en Chrome y utiliza el menú del navegador → «Instalar aplicación» o «Añadir a pantalla de inicio», según lo que ofrezca el dispositivo.
- **Ordenador:** abre el enlace en un navegador compatible. No se necesita una descarga para jugar.

El juego requiere conexión con el servidor: la instalación es un acceso como aplicación web, no una descarga independiente ni un modo sin conexión. No hay publicación en App Store ni en Google Play. Se debe probar el comportamiento en cada dispositivo; los navegadores deciden si ofrecen instalar la web. Fuente: https://support.apple.com/en-us/guide/iphone/iphea86e5236/ios y https://web.dev/articles/install-criteria

## Alojamiento y dos jugadores

El servidor conserva cuentas y preguntas en SQLite y mantiene salas activas en memoria. Para que dos personas se encuentren, deben conectarse al mismo proceso del servidor y el almacenamiento debe conservarse de forma segura entre reinicios. Es necesario configurar HTTPS, copias, protección y revisar el registro antes de abrirlo al público.

La documentación de Hostinger indica que sus planes web y cloud no admiten WebSockets entrantes. Socket.IO admite el transporte HTTP long-polling y se ha probado una partida local empleándolo; eso **no garantiza** que el plan contratado, el proxy y sus límites lo soporten. Antes de decidir alojamiento se deben probar dos jugadores reales, la reconexión y la persistencia a través del enlace real, y confirmar el plan y sus condiciones. Los VPS tienen otras capacidades y condiciones. Fuente: https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/

No introducir credenciales reales en conexiones HTTP de prueba ni activar registro público por correo sin verificación y protección adecuada.
