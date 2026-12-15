# Prueba temporal por Internet

Este procedimiento sirve para una demostración controlada. Mantiene el servidor en el ordenador, usa HTTPS en el enlace público y guarda los datos en una carpeta elegida por el usuario. No constituye un alojamiento permanente ni resuelve la revisión de seguridad, privacidad, copias, licencias o acceso por proveedores.

## Requisitos

- Node.js 24 o superior y dependencias instaladas (`npm install`). Se compila TypeScript una vez y el servidor compilado arranca con Node.js, sin `tsx`.
- `cloudflared` instalado desde la [documentación oficial de Cloudflare](https://developers.cloudflare.com/tunnel/downloads/).
- Dos terminales abiertas y el ordenador encendido y conectado. Cerrar el túnel o el servidor detiene el enlace.

## Arranque

Desde la carpeta del proyecto, en la primera terminal:

```sh
mkdir -p "$HOME/trivia-demo-datos"
npm run build
TRIVIA_HOST=127.0.0.1 TRIVIA_TRUST_LOOPBACK_PROXY=1 TRIVIA_DATA_DIR="$HOME/trivia-demo-datos" PORT=3000 npm run start:prod
```

En la segunda terminal:

```sh
cloudflared tunnel --url http://127.0.0.1:3000
```

Cloudflare mostrará un enlace HTTPS temporal. Ábrelo en dos navegadores o dispositivos y crea una sala privada. La dirección cambia si se reinicia el túnel y no tiene garantía de disponibilidad; consulta la [documentación de Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/). Usa únicamente cuentas y contraseñas de prueba, sin datos personales ni credenciales reutilizadas.

El servidor escucha solo en la dirección local `127.0.0.1` cuando se activa `TRIVIA_TRUST_LOOPBACK_PROXY=1`; si se intenta activar con una dirección pública, no arranca. Así se restringe la confianza en las cabeceras de HTTPS a un proxy local. No uses esta configuración si otros usuarios o procesos no fiables pueden actuar como proxy local. El proxy debe gestionar correctamente las cabeceras reenviadas; véase [Express detrás de proxies](https://expressjs.com/en/guide/behind-proxies/).

La carpeta `trivia-demo-datos` conserva sus bases de datos entre reinicios. No la borres si quieres conservar los datos de prueba. Para el funcionamiento de la red wifi sin túnel, sigue `GUIA_DEMOSTRACION.md`; esa modalidad usa HTTP local y no se debe exponer directamente a Internet.

## Antes de invitar al público de forma permanente

Se necesita una infraestructura con almacenamiento persistente, dominio estable y HTTPS, copias y restauración probadas, revisión de seguridad y privacidad, verificación y recuperación del correo, límites de abuso y permisos de las imágenes y sonidos. Google requiere un origen autorizado y configuración del proveedor; el enlace aleatorio de una prueba rápida no los sustituye. Apple se retiró a petición del usuario. Consulta `CONFIGURACION_ACCESO.md` y `PLAN_ENTREGA.md`.

El servidor comprueba que la cabecera `Origin`, cuando un navegador la envía al iniciar la conexión de juego, coincida con el host solicitado; también limita el tamaño de mensajes Socket.IO. Esto reduce algunos riesgos, pero no sustituye límites de tráfico, supervisión ni una auditoría de seguridad antes de la publicación permanente.

## Hostinger y conexión de juego

La documentación de Hostinger indica que los planes web y cloud no admiten WebSockets entrantes. Se ha probado localmente una partida usando exclusivamente HTTP long-polling de Socket.IO, pero no se ha verificado con el proxy ni el plan real. Hace falta probar búsqueda pública, reconexión y persistencia en ese alojamiento antes de considerarlo apto. Ver `INSTALACION_MOVIL.md` y https://www.hostinger.com/support/hostinger-node-js-limits-for-web-and-cloud-plans/.
