# Demostración local con dos jugadores

Esta guía prepara una prueba en la misma red. El juego sigue siendo un prototipo local: no es un despliegue público ni demuestra que funcione por Internet. Antes de la entrega, registra los resultados y fallos en `REGISTRO_PRUEBAS.md`.

## Preparar el servidor en el Mac

1. Conecta el Mac y el móvil a la misma red Wi-Fi. Algunas redes aíslan los dispositivos o bloquean conexiones entre ellos; puede ser necesario revisar el cortafuegos del Mac.
2. En la carpeta del proyecto, instala las dependencias con `npm install` si todavía no lo has hecho. Necesitas Node.js 24 o superior.
3. Para conservar separadas las cuentas habituales, crea una carpeta vacía de prueba fuera del repositorio. En Terminal, por ejemplo, ejecuta `mkdir -p /tmp/trivia-demo` y luego `TRIVIA_DATA_DIR=/tmp/trivia-demo npm run dev`. Si esa carpeta ya se usó, conservará sus datos de prueba; usa otra vacía cuando necesites empezar de cero. No borres la base habitual.
4. En otra ventana de Terminal, ejecuta `ipconfig getifaddr en0` para consultar la dirección Wi-Fi del Mac. Si no aparece, comprueba la conexión o mira la dirección Wi-Fi en Ajustes del Sistema. El puerto es normalmente `3000`; usa el que muestre el servidor.
5. En el Mac **y** en el móvil, abre `http://DIRECCION_DEL_MAC:PUERTO/`, sustituyendo ambos valores. No utilices `localhost` en el enlace que compartirás: en cada dispositivo significa ese propio dispositivo. Si el móvil no abre la página, revisa red, puerto y cortafuegos; una respuesta en el Mac no garantiza que el móvil pueda conectarse.

La prueba usa HTTP en la red local: emplea únicamente nombres y contraseñas de prueba, sin reutilizar credenciales personales. Mantén el servidor accesible solo en una red de confianza y deténlo con Ctrl+C al terminar. No abras puertos a Internet ni publiques esta configuración.

## Recorrido corto

1. Cada dispositivo usa su propio navegador y sesión. La prueba de invitado se consume cuando empieza el combate. Para probar revancha e historial, crea una cuenta de prueba distinta en cada dispositivo; cada contraseña necesita al menos 12 caracteres. No anotes contraseñas en el registro.
2. En el Mac, selecciona «Crear sala privada» y pulsa «Entrar». Copia o selecciona el enlace de invitación. Desde HTTP en una dirección de red, el navegador puede bloquear la copia automática; el enlace y el código se pueden copiar manualmente.
3. Abre el enlace en el móvil. Comprueba que selecciona «Unirme con código» y rellena el código, pero no entra por sí solo. Escribe el nombre o inicia sesión y pulsa «Entrar».
4. Elige un personaje en cada dispositivo. Comprueba que ambos ven los dos nombres y que «(YO)» aparece solo junto al propio. El primer jugador puede usar la trivia de espera antes de que el segundo elija.
5. Pon el móvil en horizontal. Activa «Música», ajusta el volumen y comprueba los corazones junto a la vida. Juega hasta terminar; observa el aviso de vida crítica y si el ritmo aumenta con poca vida o tiempo.
6. Con dos cuentas, ambos pueden aceptar la revancha dentro de los 15 segundos. Al volver al menú, revisa el historial. Con invitados, la partida de prueba no permite revancha.

Anota modelo, navegador, versión, orientación y resultado. Una prueba realizada solo en el Mac no acredita el funcionamiento en el móvil ni la calidad del sonido. Para una revisión más completa, sigue `PRUEBAS_MANUALES.md`.
