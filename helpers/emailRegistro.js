import { enviarCorreo } from "./enviarCorreo.js";

export default function emailRegistro({ nombre, email, token }) {
    return enviarCorreo({ email, token, subject: "Confirma tu cuenta en APV", ruta: "/confirmar/",
        texto: `Hola, ${nombre}. Confirma tu cuenta para acceder al panel de pacientes de APV.` });
}
