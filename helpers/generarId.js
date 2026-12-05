import { randomBytes } from "node:crypto";

export default function generarId() {
    return randomBytes(32).toString("hex");
}
