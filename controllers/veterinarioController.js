import bcrypt from "bcrypt";
import { ErrorCorreo } from "../helpers/enviarCorreo.js";
import Veterinario from "../models/Veterinario.js";
import generarJWT from "../helpers/generarJWT.js";
import generarId from "../helpers/generarId.js";
import emailRegistro from "../helpers/emailRegistro.js";
import emailOlvidePassword from "../helpers/emailOlvidePassword.js";

const recuperacionVigente = () => ({
    $or: [{ recuperacionExpira: null }, { recuperacionExpira: { $gt: new Date() } }]
});

async function enviarConfirmacion(usuario) {
    // Las cuentas antiguas podían compartir el valor inicial del token.
    // Reemplazarlo antes de reenviar un enlace para esa cuenta.
    if (!/^[a-f0-9]{64}$/.test(usuario.token ?? "")) {
        const filtro = { _id: usuario._id, confirmado: false };
        usuario = await Veterinario.findOneAndUpdate(
            { ...filtro, token: usuario.token },
            { $set: { token: generarId() } },
            { returnDocument: "after" }
        ) ?? await Veterinario.findOne(filtro);
    }
    if (usuario) await emailRegistro(usuario);
}

const registrar = async (req, res) => {
    const { nombre, email, password } = req.body;
    if (typeof nombre !== "string" || !nombre.trim() || typeof email !== "string" || !email.trim() ||
        typeof password !== "string" || password.length < 6) {
        return res.status(400).json({ error: "Revisa tu nombre, correo y contraseña (mínimo 6 caracteres)." });
    }
    try {
        let veterinario = await Veterinario.findOne({ email });
        if (veterinario) {
            if (veterinario.confirmado || !await veterinario.comprobarPassword(password)) {
                return res.status(400).json({ error: "El correo ya está registrado" });
            }
        } else {
            veterinario = await Veterinario.create({ nombre, email, password });
        }
        await enviarConfirmacion(veterinario);
        return res.status(201).json({ msj: "Revisa tu correo para confirmar tu cuenta en APV." });
    } catch (error) {
        if (error instanceof ErrorCorreo) return res.status(503).json({ error: error.message });
        return res.status(500).json({ error: "Error al registrar el veterinario" });
    }
};

const perfil = (req, res) => {
    const { veterinario } = req
    if (!veterinario) {
        return res.status(404).json({ error: "Veterinario no encontrado" })
    }
    res.json({ veterinario })
}

const actualizarPerfil = async (req, res) => {
    const veterinario = await Veterinario.findById(req.veterinario._id)
    if (!veterinario) {
        return res.status(404).json({ error: "Veterinario no encontrado" })
    }
 
    // Si cambia el email, verificar que no esté en uso
    if (req.body.email && req.body.email !== veterinario.email) {
        const existeEmail = await Veterinario.findOne({ email: req.body.email })
        if (existeEmail) {
            return res.status(400).json({ error: "El email ya está en uso" })
        }
    }
 
    veterinario.nombre   = req.body.nombre   || veterinario.nombre
    veterinario.email    = req.body.email    || veterinario.email
    veterinario.web      = req.body.web      ?? veterinario.web
    veterinario.telefono = req.body.telefono ?? veterinario.telefono
 
    try {
        const veterinarioActualizado = await veterinario.save()
        res.json({
            msj: "Perfil actualizado correctamente",
            veterinario: {
                _id:      veterinarioActualizado._id,
                nombre:   veterinarioActualizado.nombre,
                email:    veterinarioActualizado.email,
                web:      veterinarioActualizado.web,
                telefono: veterinarioActualizado.telefono,
            }
        })
    } catch (error) {
        console.error(error)
        res.status(500).json({ error: "Error al actualizar el perfil" })
    }
}
 

const confirmar = async (req, res) => {
    const { token } = req.params;
    if (!/^[a-f0-9]{64}$/.test(token)) {
        return res.status(400).json({ error: "Solicita un nuevo enlace desde Recuperar contraseña." });
    }
    const usuario = await Veterinario.findOneAndUpdate(
        { token, confirmado: false },
        { $set: { confirmado: true, token: null } }
    );
    if (!usuario) return res.status(404).json({ error: "El enlace es inválido o ya fue utilizado." });
    return res.json({ msj: "Tu cuenta está confirmada. Ya puedes iniciar sesión." });
};

const autenticar = async (req, res) => {
    const { email, password } = req.body; // Desestructuramos los datos del cuerpo de la solicitud para obtener el correo electrónico y la contraseña.
    const usuario = await Veterinario.findOne({ email }); // Buscamos un veterinario que tenga el correo electrónico proporcionado en el cuerpo de la solicitud.
    if(!usuario){
        console.log("El usuario no existe");
        return res.status(404).json({ error: "El usuario no existe" });
    }else {
        console.log("Usuario encontrado, autenticando..."); 
    }

    if(!usuario.confirmado){
        console.log("Cuenta no confirmada");
        return res.status(403).json({ error: "Cuenta no confirmada" });
    }

    //Revisar la contraseña
    if(await usuario.comprobarPassword(password)){
        console.log("Contraseña correcta, autenticación exitosa");
        const token = generarJWT(usuario._id);
        res.json({ msj: "Autenticación exitosa", token });
    }else{
        console.log("Contraseña incorrecta");
        res.status(401).json({ error: "Contraseña incorrecta" });
    }
}


const olvidePassword = async (req, res) => {
    const email = req.body.email;
    if (typeof email !== "string" || !email.trim()) {
        return res.status(400).json({ error: "Escribe un correo electrónico válido." });
    }
    const mensaje = "Si tienes una cuenta, revisa tu correo para continuar.";
    try {
        // Reutilizar el enlace pendiente para que dos solicitudes o un reintento
        // después de un fallo de correo no invaliden mensajes anteriores.
        const usuario = await Veterinario.findOneAndUpdate(
            { email: email.trim(), confirmado: true, $or: [{ token: null }, { recuperacionExpira: null }, { recuperacionExpira: { $lte: new Date() } }] },
            { $set: { token: generarId(), recuperacionExpira: new Date(Date.now() + 30 * 60_000) } },
            { returnDocument: "after" }
        ) ?? await Veterinario.findOne({ email: email.trim() });
        if (usuario?.token) {
            if (usuario.confirmado) await emailOlvidePassword(usuario);
            else await enviarConfirmacion(usuario);
        }
        return res.json({ msj: mensaje });
    } catch (error) {
        if (error instanceof ErrorCorreo) return res.status(503).json({ error: error.message });
        return res.status(500).json({ error: "No se pudo procesar la recuperación de contraseña." });
    }
};

const nuevoPassword = async (req, res) => {
    const { password } = req.body;
    if (typeof password !== "string" || password.length < 6) {
        return res.status(400).json({ error: "Usa una contraseña de al menos 6 caracteres." });
    }
    const filtro = { token: req.params.token, confirmado: true, ...recuperacionVigente() };
    if (!await Veterinario.exists(filtro)) return res.status(404).json({ error: "Enlace inválido o vencido." });
    // Consumir el token en la misma escritura que cambia la contraseña.
    const cambio = await Veterinario.updateOne(filtro, {
        $set: { password: await bcrypt.hash(password, 10), token: null },
        $unset: { recuperacionExpira: 1 }
    });
    if (!cambio.modifiedCount) return res.status(404).json({ error: "Enlace inválido o vencido." });
    return res.json({ msj: "Contraseña actualizada. Inicia sesión con tu nueva contraseña." });
};

const comprobarToken = async (req, res) => {
    const valido = await Veterinario.exists({ token: req.params.token, confirmado: true, ...recuperacionVigente() });
    if (!valido) return res.status(404).json({ error: "Enlace inválido o vencido." });
    return res.json({ msj: "Enlace válido." });
};

const cambiarPassword = async (req, res) => {
    const { passwordActual, nuevoPassword } = req.body
    const veterinario = await Veterinario.findById(req.veterinario._id)
    if (!veterinario) {
        return res.status(404).json({ error: "Veterinario no encontrado" })
    }
 
    // Verificar password actual
    const passwordCorrecto = await veterinario.comprobarPassword(passwordActual)
    if (!passwordCorrecto) {
        return res.status(403).json({ error: "El password actual es incorrecto" })
    }
 
    veterinario.password = nuevoPassword
    try {
        await veterinario.save()
        res.json({ msj: "Password actualizado correctamente" })
    } catch (error) {
        console.error(error)
        res.status(500).json({ error: "Error al cambiar el password" })
    }
}


export {
    registrar, perfil, confirmar, autenticar,  olvidePassword, nuevoPassword, comprobarToken, cambiarPassword,actualizarPerfil 
}