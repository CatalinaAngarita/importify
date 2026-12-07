// Crea o actualiza un administrador para el login del panel por correo y contraseña.
// Uso: node create-admin.js [correo@ejemplo.com] [contraseña] [ADMIN|SUPERADMIN]
require("dotenv").config();
const mysql = require("mysql2/promise");
const bcrypt = require("bcrypt");
const { randomUUID } = require("crypto");

const email = (process.argv[2] || process.env.ADMIN_EMAIL || "admin@importify.com").toLowerCase();
const password = process.argv[3] || process.env.ADMIN_PASSWORD || null;
const roleName = (process.argv[4] || process.env.ADMIN_ROLE || "ADMIN").toUpperCase();
const ALLOWED_ROLES = ["ADMIN", "SUPERADMIN"];

if (!ALLOWED_ROLES.includes(roleName)) {
  console.error(`Rol invalido: ${roleName}. Usa ADMIN o SUPERADMIN.`);
  process.exit(1);
}

const pool = process.env.DATABASE_URL
  ? mysql.createPool(process.env.DATABASE_URL)
  : mysql.createPool({
      host: "127.0.0.1",
      port: 3306,
      user: "importify",
      password: "importify",
      database: "importify",
      timezone: "Z",
    });

async function upsertRole(name) {
  const [existing] = await pool.query("SELECT id FROM roles WHERE name = ?", [name]);
  if (existing.length > 0) return existing[0].id;
  const id = randomUUID();
  await pool.query("INSERT INTO roles (id, name) VALUES (?, ?)", [id, name]);
  return id;
}

async function main() {
  const roleId = await upsertRole(roleName);
  await upsertRole("CUSTOMER");

  const plain = password || require("crypto").randomBytes(24).toString("hex");
  const passwordHash = await bcrypt.hash(plain, 12);
  const [existing] = await pool.query("SELECT id FROM users WHERE email = ?", [email]);
  if (existing.length > 0) {
    await pool.query(
      "UPDATE users SET password_hash = ?, role_id = ?, is_active = true WHERE email = ?",
      [passwordHash, roleId, email],
    );
    console.log(`updated: ${email} -> ${roleName}`);
  } else {
    await pool.query(
      "INSERT INTO users (id, email, password_hash, role_id, first_name, last_name, is_active) VALUES (?,?,?,?,?,?,true)",
      [randomUUID(), email, passwordHash, roleId, "Admin", "Importify"],
    );
    console.log(`created: ${email} -> ${roleName}`);
  }
  await pool.end();
  console.log(`Listo. Email: ${email} | Contraseña: ${plain}`);
  console.log("Ingresa en /admin con tu correo y contraseña.");
}
main().catch((err) => {
  console.error(err);
  process.exit(1);
});
