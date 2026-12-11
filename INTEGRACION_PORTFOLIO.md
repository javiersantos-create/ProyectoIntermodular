# Preparación de Trivia Fighter para el portfolio

La web pública `javiersantosdev.es` tiene una sección `#projectes`, filtros y textos en catalán, castellano e inglés. La propuesta preparada añade una tarjeta en la categoría web, con título, descripción, tecnologías y enlace al juego. La copia de revisión original en `Documentación/Propuesta_portfolio_Trivia_Fighter/` procede de los archivos públicos observados el 10 de diciembre de 2026; no es una copia de seguridad completa. El 11 de diciembre se creó `Documentación/Propuesta_portfolio_Trivia_Fighter_2026-12-11/`, que muestra la acción desactivada porque el enlace temporal anterior dejó de responder. Ninguna copia debe sobrescribir el sitio sin comparar los originales actuales.

## Antes de publicar

1. Disponer de una dirección HTTPS estable del juego y comprobar en ella una partida desde dos dispositivos y dos redes. Una dirección `trycloudflare.com` es temporal: no debe quedar como enlace permanente.
2. Verificar el acceso autorizado al alojamiento del portfolio y guardar una copia privada de los archivos originales. Comparar sus versiones actuales con las de la propuesta.
3. Añadir solo la tarjeta, el estilo necesario y las traducciones en `index.html`, `javier.css` y `javier.js`. Mantener los demás proyectos, traducciones y filtros. Convertir la acción desactivada en un enlace a la dirección HTTPS comprobada.
4. Revisar la tarjeta y el botón en los tres idiomas y los filtros, en ordenador y móvil. Confirmar que el botón abre el juego y no afecta a la navegación existente.
5. Publicar mediante el mecanismo del alojamiento y volver a verificar la página pública. Conservar la copia original para poder recuperar la versión anterior.

La integración del portfolio y el alojamiento del juego son cosas distintas: el portfolio puede enlazar una aplicación web sin incluir su servidor Node.js en el alojamiento de la página. El servidor necesita estar disponible y poder recibir conexiones en tiempo real. `GUIA_INTERNET.md` describe la demostración temporal y sus límites.

## Datos de la propuesta

- Nombre: Trivia Fighter.
- Categoría: desarrollo web / juego multijugador.
- Descripción: juego de preguntas y combates en tiempo real para dos personas o contra la IA.
- Tecnologías: TypeScript, Socket.IO y SQLite.
- Acción: «Jugar a la demostración», «Jugar a la demostració» o «Play the demo» según el idioma.

La propuesta visual es una maqueta de integración. No acredita que el juego esté publicado ni garantiza que el enlace siga funcionando. La configuración de DNS, servidores o credenciales debe comprobarse por separado; no registrar claves en Git.

## Preparar una copia sin modificar el original

Con los tres archivos actuales descargados del alojamiento en una carpeta privada y una dirección HTTPS del juego ya comprobada, se puede generar una propuesta en una carpeta nueva:

```sh
node tools/prepare-portfolio.cjs /ruta/absoluta/original /ruta/absoluta/propuesta-nueva https://direccion-real-del-juego.example/
```

La dirección del ejemplo debe sustituirse; no es una dirección activa. La herramienta genera únicamente `index.html`, `javier.js` y `javier.css`, mantiene el original, rechaza un destino existente o una tarjeta duplicada y se detiene si no reconoce las tres traducciones y la estructura esperada. No modifica ni publica la web. Hay que revisar el resultado y comparar los archivos actuales del alojamiento antes de publicarlos.
