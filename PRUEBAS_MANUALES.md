# Pruebas manuales de Trivia Fighter

Este procedimiento sirve para revisar la interfaz y una partida completa antes de la entrega. Las casillas sin marcar son trabajo pendiente; las pruebas automáticas no sustituyen una prueba en navegador real. Anota el resultado en `REGISTRO_PRUEBAS.md`, sin escribir contraseñas ni datos privados.

## Preparación

1. Necesitas Node.js 24 o superior y las dependencias del proyecto. En su carpeta, ejecuta `npm install` si todavía no están instaladas y luego `npm run dev`. Abre la dirección local que indique la consola; normalmente es `http://localhost:3000`. Detén el servidor con Ctrl+C al terminar.
2. Para no mezclar cuentas ni consumir pruebas existentes, usa dos perfiles de navegador independientes o dos navegadores distintos. Dos pestañas del mismo perfil comparten cookies y pueden compartir cuenta o prueba de invitado. Si pruebas en móviles, cada dispositivo debe poder acceder al servidor por la red local; `localhost` en el móvil se refiere al propio móvil.
3. Para practicar sin afectar a la base habitual, inicia el servidor con una carpeta vacía de datos de prueba mediante `TRIVIA_DATA_DIR`. En macOS o Linux, por ejemplo, `mkdir -p /tmp/trivia-pruebas` y después `TRIVIA_DATA_DIR=/tmp/trivia-pruebas npm run dev`. Una carpeta ya usada conserva sus cuentas y pruebas; usa otra carpeta vacía si necesitas empezar de nuevo. No borres la base habitual. La base aislada contiene datos de prueba y también debe mantenerse fuera de Git.
4. Para pruebas repetidas y revanchas, crea dos cuentas de prueba diferentes con contraseñas de al menos 12 caracteres. Cada perfil debe iniciar sesión con su propia cuenta. No reutilices contraseñas personales ni las apuntes en el registro.

## Recorrido A: cuenta, sala privada y combate

- [ ] Registra dos usuarios diferentes y verifica que se muestran con `@`. Cierra sesión en uno de los perfiles e intenta registrar de nuevo el primer nombre, también cambiando mayúsculas/minúsculas: debe aparecer un error y no crearse otro usuario. Después vuelve a iniciar sesión con su propia cuenta.
- [ ] En el primer perfil, elige «Crear sala privada» y copia el enlace de invitación. Ábrelo en el segundo perfil y verifica que se rellena el código sin entrar automáticamente; pulsa «Entrar». Comprueba que el enlace visible se puede seleccionar y copiar si falla el portapapeles. También puedes probar «Copiar código» y seleccionar «Unirme con código» manualmente. Comprueba que cada uno ve «(YO)» solo junto a su nombre. Si es posible simular una pérdida de confirmación al entrar, comprueba que la conexión se recupera y permite reintentar sin dejar un jugador fantasma en la sala.
- [ ] El primer jugador elige personaje y abre «Empezar trivia» mientras espera; responde y comprueba el resultado. Cuando el segundo elija personaje y empiece el combate, la trivia de espera debe desaparecer.
- [ ] En combate, acierta, falla y deja una pregunta sin responder. Comprueba el tiempo de diez segundos, los indicadores de respuesta y que solo un acierto causa un ataque. Al llegar a cero, verifica que las respuestas quedan desactivadas mientras llega el resultado del servidor. Comprueba que cada jugador tiene dos comodines distintos. Cuando una vida baje a 25 o menos, comprueba el texto y color de «Vida crítica»; si se recupera por encima de 25, el aviso debe desaparecer.
- [ ] Abre «Cómo jugar» y comprueba que indica que el reloj sigue. Ciérrala con el botón y vuelve a abrirla para probar Escape. Verifica que las preguntas y el combate continúan. Con la guía abierta, pulsa una tecla del 1 al 4 y comprueba que no se selecciona una respuesta; cierra la guía y comprueba el atajo durante una pregunta activa. Revisa foco y legibilidad; el reloj no se detiene.
- [ ] Prueba los comodines disponibles y, si logras cargarlo, el ataque especial. Observa si los efectos del escenario propio son visibles; si no ocurre durante esta partida, anota que queda pendiente, sin marcarlo como superado.
- [ ] Al finalizar, comprueba el resultado y el resumen. Ambos jugadores aceptan la revancha dentro de los 15 segundos: debe comenzar otra partida con salud restablecida. Comprueba después el historial de cada cuenta y sus filtros. Si la confirmación de revancha falla sin perder la conexión, comprueba que se muestra un aviso y se puede reintentar mientras quede tiempo.

## Recorrido B: reconexión y abandono

- [ ] En una partida entre dos cuentas, abre la guía en un perfil e interrumpe brevemente la conexión del otro; comprueba que la guía se cierra y se ve el aviso de reconexión. Después restablece la conexión antes de diez segundos, sin cerrar la pestaña. Comprueba que conserva su identidad y vida, y que llegan nuevas preguntas. El reloj general sigue contando.
- [ ] En otra partida, mantén la desconexión más de diez segundos y comprueba que gana el rival conectado. Si antes se agota el reloj general, el resultado se decide por la vida restante.
- [ ] En una revancha posterior, deja transcurrir el plazo sin aceptarla en ambos perfiles: debe cerrarse la sesión y volver al menú.

## Recorrido C: invitado, IA y dispositivos

- [ ] En un perfil de prueba independiente sin sesión y con prueba de invitado disponible, inicia una partida contra la IA. Al terminar, comprueba que se pide una cuenta para volver a jugar o pedir revancha. La prueba se consume al empezar el combate.
- [ ] Con una cuenta, juega contra la IA, comprueba sus niveles y pide revancha. Si se busca rival humano, la oferta de IA aparece tras unos 20 segundos de espera si nadie se une.
- [ ] En móvil real, comprueba que los ocho personajes se ven sin desplazamiento, que el botón de ajustes permanece arriba a la derecha en portada, selección y combate, y prueba horizontal y vertical: en vertical aparece el aviso de girar y el tiempo sigue. Comprueba lectura, botones táctiles, los corazones de ambas barras de vida, desplazamiento de la guía y ausencia de elementos inaccesibles. Registra modelo, sistema y navegador.
- [ ] Comprueba sonido y música por separado, ambos activados/desactivados; cambia el volumen desde el mismo botón de ajustes en el menú y en combate, y verifica que no afecta a los efectos; escucha que la música se acelera con poca vida o tiempo y se detiene al terminar o durante una desconexión. En un móvil, comprueba qué sucede al interrumpir y reanudar el audio; anota si el sistema exige volver a activar la música. Comprueba que no hay control para desactivar animaciones y prueba la preferencia del sistema para reducir movimiento. Anota cualquier bloqueo de audio o problema visual.

No publiques el servidor de pruebas en Internet. Un caso fallido o no probado debe quedar identificado en el registro antes de dar por terminada la entrega.

## Acceso por correo y base de preguntas en local

- [ ] En una carpeta de datos aislada, usa una dirección ficticia y contraseña de prueba para crear una cuenta desde «Continuar con correo». Verifica que el nombre aparece con @ y que el correo y el nombre no admiten duplicados, incluidas diferencias de mayúsculas.
- [ ] Cierra sesión y prueba el acceso con correo y contraseña, una contraseña incorrecta y el acceso anterior con usuario. El correo aún no se verifica y no debe usarse con datos personales en esta prueba.
- [ ] Comprueba que se crean `accounts.sqlite` y `questions.sqlite` en la carpeta de datos aislada; reinicia y verifica que las cuentas y preguntas permanecen. Haz una copia de ambas en una carpeta segura externa y ensaya su apertura por separado.
- [ ] Revisa espera, oferta de IA, resultado y acceso en móvil horizontal real: pantalla legible, botones disponibles, ajustes en la esquina y paneles desplazables cuando el contenido sea largo.
- [ ] Google y Apple están pendientes de configuración e implementación; no marcarlos como aprobados por ver solo sus botones.

## Batalla horizontal

- [ ] En ordenador y móvil horizontal reales, comprueba los nombres, corazones, vidas y cronómetro arriba; los dos personajes en la arena; y la pregunta con sus cuatro respuestas debajo.
- [ ] Usa los comodines visibles y verifica que el especial anuncia cuando está listo. Comprueba que sus controles se pueden alcanzar aunque haya texto largo.
- [ ] Prueba una batalla contra IA y otra contra una persona; verifica que los ajustes siguen arriba a la derecha y que el reloj continúa mientras se abre la guía.

- [ ] Al terminar una batalla, comprueba que resultado, estadísticas y revancha quedan centrados y accesibles en móvil y ordenador.
- [ ] Comprueba que el escenario llena el fondo, que las preguntas se leen y que los dos comodines siguen visibles.

- [ ] En dos jugadores, comprueba que quien gana ve victoria y quien pierde ve derrota; en empate, la imagen de empate. Abre y cierra Estadísticas y revisa ambos nombres, revancha, menú y ajustes.

- [ ] En cada escenario, comprueba en ordenador y móvil horizontal que los pies de los personajes coinciden visualmente con el suelo y que los nombres y las respuestas siguen visibles.

- [ ] Activa el sonido desde ajustes y comprueba los efectos diferentes de victoria, derrota y empate; siléncialo y comprueba que no suenan. Repite en móvil.

- [ ] En una prueba HTTPS aislada, comprueba que la cookie del invitado es Secure y HttpOnly y que dos dispositivos en redes diferentes pueden completar una sala privada. Para usar un proxy local, sigue `GUIA_INTERNET.md`.

- [ ] Con SMTP de pruebas y origen HTTPS configurados, registrar cuenta, verificar el correo, iniciar sesión, recuperar contraseña, comprobar que el enlace no se reutiliza y que las sesiones anteriores se cierran. No usar credenciales reales hasta revisar el despliegue.
