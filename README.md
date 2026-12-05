# API de APV

## Desarrollo local

Requiere Node 22.12 o posterior y Docker. Desde esta carpeta, en PowerShell:

```powershell
npm.cmd ci
docker compose up -d
Copy-Item .env.example .env
node -e "const fs=require('node:fs'); fs.appendFileSync('.env','\nJWT_SECRET='+require('node:crypto').randomBytes(32).toString('hex')+'\n')"
npm.cmd start
```

Copia el archivo de entorno solo en la primera instalación. El origen del frontend es http://localhost:5173 y la API escucha en el puerto 4000. Mailpit captura el correo en http://localhost:8025. MongoDB usa un volumen local. Para detener los contenedores usa `docker compose stop`.

## Correo en producción

Configura `RESEND_API_KEY`, `EMAIL_FROM` (remitente del dominio verificado en Resend) y `FRONTEND_URL` (origen HTTPS del frontend, sin barra final). Conserva `MONGO_URI` y `JWT_SECRET` del despliegue. Con Resend se usa HTTPS. Para continuar con SMTP, deja vacía la clave de Resend y configura `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS` y el remitente autorizado en `EMAIL_FROM`.

Los enlaces de confirmación del código anterior se renuevan desde Recuperar contraseña, porque varias cuentas podían compartir el mismo token inicial.

Los enlaces de recuperación nuevos duran 30 minutos y se consumen al cambiar la contraseña.

El registro y la recuperación esperan la aceptación del transporte. Un fallo responde HTTP 503. El registro del servidor contiene el identificador aceptado o el código de fallo. Consulta ese identificador en el proveedor para distinguir entrega, rebote o filtrado. Los servicios SMTP de captura como Mailpit conservan el correo en su propio buzón.

## Verificación

`npm test` comprueba la respuesta ante aceptación y rechazo del proveedor. Para probar con la interfaz, registra una cuenta de example.test, confirma el enlace en Mailpit y solicita la recuperación. Abre el segundo mensaje, cambia la contraseña e inicia sesión con la nueva.
