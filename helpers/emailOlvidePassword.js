import { enviarCorreo } from "./enviarCorreo.js";

export default function emailOlvidePassword({ nombre, email, token }) {
    return enviarCorreo({ email, token, subject: "Recupera tu acceso a APV", ruta: "/olvide-password/",
        texto: `Hola, ${nombre}. Abre el enlace para elegir una nueva contraseña. Si no solicitaste el cambio, puedes ignorar este mensaje.` });
}
