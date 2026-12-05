import nodemailer from "nodemailer";

export class ErrorCorreo extends Error {}

export async function enviarCorreo({ email, subject, texto, ruta, token }) {
    const { EMAIL_FROM, FRONTEND_URL, RESEND_API_KEY, EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASS } = process.env;
    try {
        if (!EMAIL_FROM || !FRONTEND_URL) throw new Error("Falta EMAIL_FROM o FRONTEND_URL");
        const enlace = new URL(ruta + encodeURIComponent(token), FRONTEND_URL);
        if (!["https:", "http:"].includes(enlace.protocol)) throw new Error("FRONTEND_URL inválida");
        if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(email)) throw new Error("Destinatario inválido");
        const mensaje = { from: EMAIL_FROM, to: email, subject, text: texto + "\n\n" + enlace.href };
        if (RESEND_API_KEY) {
            const respuesta = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
                body: JSON.stringify(mensaje),
                signal: AbortSignal.timeout(10000)
            });
            if (!respuesta.ok) throw new Error(`Resend HTTP ${respuesta.status}`);
            const { id } = await respuesta.json();
            if (!id) throw new Error("Resend no confirmó la aceptación");
            console.info("APV correo aceptado por Resend", id);
            return;
        }
        if (!EMAIL_HOST || !EMAIL_PORT) throw new Error("Falta configurar el transporte de correo");
        const transporte = nodemailer.createTransport({
            host: EMAIL_HOST,
            port: Number(EMAIL_PORT),
            secure: Number(EMAIL_PORT) === 465,
            auth: EMAIL_USER || EMAIL_PASS ? { user: EMAIL_USER, pass: EMAIL_PASS } : undefined,
            connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000
        });
        const info = await transporte.sendMail(mensaje);
        if (!info.accepted.length) throw new Error("SMTP no aceptó el mensaje");
        console.info("APV correo aceptado por SMTP", info.messageId);
    } catch (error) {
        // Los errores SMTP pueden incluir destinatarios. Registrar solo su código.
        console.error("APV fallo de correo", error.code || (error.response ? error.responseCode : error.message));
        throw new ErrorCorreo("El servicio de correo no pudo confirmar el envío. Inténtalo de nuevo.");
    }
}
