# Configuración de acceso: estado y pasos pendientes

## Estado actual

- Invitado: una partida de prueba por navegador, sin necesidad de crear cuenta.
- Usuario y contraseña: disponible en local, con nombre único.
- Correo y contraseña: disponible **solo para pruebas locales** con datos ficticios. No se verifica la propiedad del correo ni se ofrece recuperación de contraseña.
- Google y Apple: **no implementados ni configurados todavía**. Los botones no inician una sesión real.

## Qué falta para Google y Apple

1. Elegir un dominio y un entorno HTTPS para el juego. La demostración local actual es HTTP y no sirve como retorno web de Apple.
2. Crear y configurar el proyecto y las credenciales de Google para la aplicación y sus direcciones de retorno. Referencia oficial: https://developers.google.com/identity/openid-connect/openid-connect
3. Configurar Sign in with Apple para la web mediante un identificador de servicio, una aplicación habilitada y un dominio/retorno registrado. Referencia oficial: https://developer.apple.com/documentation/signinwithapple/configuring-your-environment-for-sign-in-with-apple
4. Implementar los flujos de autenticación con una biblioteca mantenida, protección contra solicitudes falsificadas, validación de tokens, sesiones y nombres de usuario únicos. Las credenciales y claves se guardarán fuera de Git.
5. Probar con cuentas reales autorizadas en el entorno HTTPS y documentar los resultados; no marcar los botones como funcionales hasta completar esas pruebas.

El asistente de control de aplicaciones no pudo iniciarse en esta sesión. Crear cuentas de desarrollador puede exigir iniciar sesión, verificar identidad o aceptar condiciones que solo el titular puede completar. No hay que enviar contraseñas ni claves por el chat.

## Presupuesto

Apple indica que su programa de desarrolladores tiene una cuota anual de 99 USD y que determinadas instituciones educativas acreditadas pueden solicitar una exención. Consultar con el centro antes de asumir un gasto; requisitos y precios pueden variar. Fuentes: https://developer.apple.com/help/account/membership/program-enrollment/ y https://developer.apple.com/help/account/membership/fee-waivers

## Antes de cualquier publicación

Añadir verificación de propiedad del correo, recuperación de acceso, protección contra abuso, HTTPS, revisión de seguridad, privacidad y pruebas reales. La sesión de pruebas local no es un despliegue público.
