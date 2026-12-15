# Configuración de acceso: estado y pasos pendientes

- Invitado: una partida de prueba por navegador.
- Usuario y contraseña: disponible en local, con nombre único.
- Correo: verificación y recuperación implementadas como modo opcional. Sin SMTP configurado el modo local no verifica la propiedad; usa datos ficticios. Falta configurar un proveedor y probar entregas reales.
- Google: integración preparada, desactivada por defecto. Falta prueba real con la consola de Google y despliegue. Apple se retiró a petición del usuario.

## Google para pruebas locales

Google Identity Services usa un ID de cliente público, no es necesario un secreto en este flujo. No utilices el secreto mostrado en capturas; revócalo en la consola. Configura el cliente web con origen JavaScript `http://localhost:3000`, y añade el correo como usuario de prueba. No hace falta URI de redirección para este flujo de botón con callback. Después inicia el servidor local con `TRIVIA_GOOGLE_CLIENT_ID` igual al ID de cliente público y `PORT=3000` (no guardes claves en Git). El acceso directo del escritorio está preparado con ese puerto y el ID de cliente público para esta prueba local. Desde otro dispositivo se requiere una dirección HTTPS pública autorizada.

El servidor comprueba con la biblioteca oficial la firma, emisor, audiencia y caducidad; comprueba el nonce de un solo uso, y guarda la identidad por `sub`. Elige un usuario único en el primer acceso. No se fusiona por correo con cuentas existentes. Los datos del desafío se guardan en memoria: solo admite un proceso, se pierden al reiniciar y no sirven para un despliegue distribuido.

Antes de publicar: sustituir el secreto expuesto aunque este flujo no lo use; configurar HTTPS y dominio autorizado, política de privacidad y los ajustes de publicación de Google; realizar pruebas reales; configurar y probar verificación y recuperación del correo y revisar seguridad y copias. No desplegar públicamente con registro por correo no verificado.

## Verificación y recuperación por correo

Para el modo verificado se necesitan las variables de entorno `TRIVIA_EMAIL_VERIFICATION=1`, `TRIVIA_SMTP_URL` (servidor SMTP autenticado con TLS), `TRIVIA_EMAIL_FROM` y `TRIVIA_PUBLIC_ORIGIN` (origen HTTPS fijo, sin ruta). Los valores sensibles se configuran solo en el entorno del servidor, nunca en Git ni por chat. Un registro nuevo requiere confirmar un enlace de un solo uso y elegir contraseña; la recuperación invalida sesiones anteriores. Sin configuración, no se envían correos reales.

Al activar el modo verificado las cuentas anteriores sin correo verificado no podrán iniciar sesión hasta completar la verificación; las cuentas de Google funcionan por su identidad de Google. Antes de usar datos reales hay que planificar la migración y probar SMTP, dominios, límites y restauración en un entorno seguro. Las pruebas automáticas usan un proveedor simulado.
