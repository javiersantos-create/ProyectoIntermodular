# Configuración de acceso: estado y pasos pendientes

- Invitado: una partida de prueba por navegador.
- Usuario y contraseña: disponible en local, con nombre único.
- Correo: solo pruebas locales con datos ficticios; no verifica la propiedad.
- Google: integración preparada, desactivada por defecto. Falta prueba real con la consola de Google y despliegue. Apple se retiró a petición del usuario.

## Google para pruebas locales

Google Identity Services usa un ID de cliente público, no es necesario un secreto en este flujo. No utilices el secreto mostrado en capturas; revócalo en la consola. Configura el cliente web con origen JavaScript `http://localhost:3000`, y añade el correo como usuario de prueba. No hace falta URI de redirección para este flujo de botón con callback. Después inicia el servidor local con `TRIVIA_GOOGLE_CLIENT_ID` igual al ID de cliente público y `PORT=3000` (no guardes claves en Git). El acceso directo del escritorio está preparado con ese puerto y el ID de cliente público para esta prueba local. Desde otro dispositivo se requiere una dirección HTTPS pública autorizada.

El servidor comprueba con la biblioteca oficial la firma, emisor, audiencia y caducidad; comprueba el nonce de un solo uso, y guarda la identidad por `sub`. Elige un usuario único en el primer acceso. No se fusiona por correo con cuentas existentes. Los datos del desafío se guardan en memoria: solo admite un proceso, se pierden al reiniciar y no sirven para un despliegue distribuido.

Antes de publicar: sustituir el secreto expuesto aunque este flujo no lo use; configurar HTTPS y dominio autorizado, política de privacidad y los ajustes de publicación de Google; realizar pruebas reales; integrar verificación del correo, recuperación y revisar seguridad y copias. No desplegar públicamente con registro por correo no verificado.
