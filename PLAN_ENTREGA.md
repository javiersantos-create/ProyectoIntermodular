# Trivia Fighter: situación y prioridades de entrega

Actualizado el 9 de diciembre de 2026. Este documento distingue el prototipo existente del trabajo pendiente. El documento original de diseño contiene ideas y tecnologías que todavía deben contrastarse con el alcance real y las decisiones posteriores.

## Funcionando en el prototipo

- Partidas de dos jugadores con salas públicas y privadas, duración máxima de tres minutos, preguntas independientes y dificultad adaptativa.
- Rival simulado con tres niveles, invitado de una partida por navegador y cuentas locales con nombre único y un flujo opcional de verificación y recuperación de correo, pendiente de configuración SMTP y prueba real.
- Ocho personajes y escenarios ilustrados, especialidad, rachas, dos comodines por partida y ataque especial. Una revisión visual añade recortes transparentes y movimiento de ilustraciones completas; necesita revisión en dispositivos reales.
- Reconexión, revancha, historial privado para cuentas y estadísticas de las partidas guardadas.
- Interfaz web en castellano, diseño horizontal inicial para móvil, ajustes de sonido y música; las animaciones permanecen activas, salvo la preferencia del sistema para reducir movimiento.
- Cierre controlado de Socket.IO, también solicitado al recibir SIGINT o SIGTERM: se limpian salas y temporizadores antes de cerrar la base. Está comprobado con partidas activas y procesos reales; las partidas interrumpidas no se guardan como terminadas. Un cierre forzado o corte de corriente puede interrumpir el proceso.
- Una prueba integrada comprueba el recorrido de dos cuentas por sala privada, espera, reconexión, historial y revancha con daño acelerado; no sustituye las pruebas visuales ni de equilibrio.
- La guía «Cómo jugar» está disponible en el menú y el combate; falta comprobar su presentación y manejo con teclado en navegadores y dispositivos reales.
- La trivia individual de espera está conectada a la interfaz y no afecta al combate; falta probarla visualmente en navegadores y dispositivos reales.
- Comando manual para crear copias SQLite de cuentas y preguntas fuera del proyecto, con pruebas de recuperación aislada. Quedan pendientes automatización, almacenamiento externo protegido y un procedimiento revisado de restauración real.

El proyecto es todavía un prototipo local. Las pruebas automáticas no demuestran que la interfaz, el sonido y el juego completo funcionen bien en todos los dispositivos.

## Prioridad 1: hacer una entrega demostrable

1. Seguir `PRUEBAS_MANUALES.md` y registrar los resultados en `REGISTRO_PRUEBAS.md`. Probar en navegador real el registro, la partida de invitado, el modo IA, las salas por código, la reconexión, la revancha y el historial. Comprobar dos jugadores y móviles horizontales; anotar y corregir fallos.
2. Continuar revisando la lectura y exactitud de las 169 preguntas activas y las propuestas pendientes, sus respuestas y niveles; cinco enunciados ya tienen revisión puntual documentada en `FUENTES_PREGUNTAS.md`. Ampliar el banco si durante las pruebas se repite demasiado.
3. Probar el equilibrio de daño, rachas, escudos, duración y frecuencia real del ataque especial. El ajuste de rotación permite cargarlo con nueve aciertos consecutivos en el escenario controlado, pero no garantiza su frecuencia en partidas reales.
4. Seguir `GUIA_DEMOSTRACION.md` para comprobar una partida en dos dispositivos y preparar una copia segura de la base de datos si se necesitan cuentas de prueba persistentes. La conectividad y la demostración real siguen pendientes de comprobar.
5. Revisar con el equipo qué trabajo debe integrarse en `main` y qué cambios pertenecen a `Xavier`. Antes de cambiar, comprobar el estado de cada rama y sus cambios; `Santos`, `Xavier` y `main` se mantienen separados; consultar sus referencias actuales en Git en lugar de depender de una revisión anterior. Antes de integrar o cambiar de rama, comprobar de nuevo las referencias y el estado de trabajo.

## Pendiente antes de una publicación en Internet

- Despliegue público funcional y elección de infraestructura adecuada al presupuesto; HTTPS, configuración de cookies y proxy, revisión de seguridad, límites contra abuso y copias de seguridad.
- Configurar el origen de Google para producción y probarlo; configurar y probar con un proveedor real la verificación y recuperación del correo y completar la administración de cuentas. Apple se retiró a petición del usuario. La prueba de invitado por navegador se puede reiniciar borrando cookies o usando otro navegador.
- Revisión legal y de permisos de imágenes, música y contenido. Las ilustraciones y efectos actuales son provisionales.

## Funcionalidades y decisiones para contrastar con el diseño original

- El documento original propone un choque de ataques simultáneos, un minijuego de espera, animaciones 2D detalladas, efectos especiales más elaborados y una presentación reforzada cuando el personaje juega en su escenario. La trivia de espera está conectada a la interfaz y hay una primera presentación visual del especial y la victoria en escenario propio; ambas esperan pruebas visuales. El choque y las animaciones elaboradas siguen pendientes.
- Se acordaron catalán, inglés, alemán y francés para después del castellano; están pendientes de implementar y revisar.
- Los datos actuales usan SQLite local y el cliente usa HTML/CSS/JavaScript. El documento original planteaba Phaser, Capacitor, MongoDB, inicio de sesión con proveedores y generación de preguntas con IA; evaluar si forman parte del alcance de entrega antes de asumir una migración o costes.
- Contrastar las reglas finales de comodines, choques y bonos de escenario con las decisiones posteriores y las pruebas. No dar por implementadas las propuestas que aún no estén en el código.

## Criterio de terminado de la primera entrega

Una partida completa demostrable sin fallos bloqueantes en los dispositivos elegidos, con instrucciones verificadas, resultados de pruebas documentados, cambios revisados en la rama adecuada y una lista explícita de lo que queda fuera de esta entrega.
