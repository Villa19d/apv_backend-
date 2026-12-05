import assert from "node:assert/strict";
import { test } from "node:test";
import { olvidePassword } from "../controllers/veterinarioController.js";
import Veterinario from "../models/Veterinario.js";

const usuario = { nombre: "APV", email: "clinica@example.test", token: "prueba", confirmado: true };

function escenario(t) {
    t.mock.method(Veterinario, "findOneAndUpdate", async () => usuario);
    for (const [clave, valor] of Object.entries({
        RESEND_API_KEY: "solo-pruebas", EMAIL_FROM: "APV <prueba@example.test>", FRONTEND_URL: "https://example.test"
    })) {
        const previo = process.env[clave];
        process.env[clave] = valor;
        t.after(() => { if (previo === undefined) delete process.env[clave]; else process.env[clave] = previo; });
    }
    return { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
}

test("espera la aceptación del proveedor antes de responder", async t => {
    const res = escenario(t);
    const entrega = Promise.withResolvers();
    const iniciado = Promise.withResolvers();
    t.mock.method(globalThis, "fetch", async (url, opciones) => {
        assert.equal(url, "https://api.resend.com/emails");
        assert.match(JSON.parse(opciones.body).text, /https:\/\/example\.test\/olvide-password\/prueba/);
        iniciado.resolve();
        return entrega.promise;
    });
    const solicitud = olvidePassword({ body: { email: usuario.email } }, res);
    await iniciado.promise;
    assert.equal(res.body, undefined);
    entrega.resolve(Response.json({ id: "aceptado-prueba" }));
    await solicitud;
    assert.equal(res.code, 200);
    assert.ok(res.body.msj);
});

for (const [nombre, respuesta] of [
    ["rechazo del remitente", () => new Response(null, { status: 403 })],
    ["falta de acuse", () => Response.json({})],
    ["fallo de red", () => { throw new Error("red de prueba"); }]
]) {
    test(nombre + " devuelve 503", async t => {
        const res = escenario(t);
        t.mock.method(globalThis, "fetch", respuesta);
        await olvidePassword({ body: { email: usuario.email } }, res);
        assert.equal(res.code, 503);
        assert.ok(res.body.error);
        assert.equal(res.body.msj, undefined);
    });
}
