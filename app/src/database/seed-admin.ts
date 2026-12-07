import { randomUUID } from "crypto";
import * as bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { roles, users } from "./schema";

type Db = ReturnType<typeof getDb>;

const ADMIN_ROLES = ["ADMIN", "SUPERADMIN"] as const;

export async function seedAdminFromEnv(db: Db = getDb()) {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return;

  const roleName = (process.env.ADMIN_ROLE?.trim() || "ADMIN").toUpperCase();
  if (!ADMIN_ROLES.includes(roleName as (typeof ADMIN_ROLES)[number])) {
    console.warn(`[seed-admin] ADMIN_ROLE invalido: ${roleName}`);
    return;
  }

  await db
    .insert(roles)
    .values({ id: randomUUID(), name: roleName })
    .onDuplicateKeyUpdate({ set: { name: roleName } });

  const [role] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.name, roleName))
    .limit(1);
  if (!role) throw new Error(`No se pudo crear el rol ${roleName}`);

  const [existing] = await db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      roleId: users.roleId,
      isActive: users.isActive,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!existing) {
    await db.insert(users).values({
      id: randomUUID(),
      email,
      passwordHash: await bcrypt.hash(password, 12),
      firstName: "Admin",
      lastName: "Importify",
      roleId: role.id,
      isActive: true,
    });
    console.log(`[seed-admin] creado: ${email} -> ${roleName}`);
    return;
  }

  const samePassword = await bcrypt.compare(password, existing.passwordHash);
  if (samePassword && existing.roleId === role.id && existing.isActive) {
    console.log(`[seed-admin] sin cambios: ${email}`);
    return;
  }

  await db
    .update(users)
    .set({
      roleId: role.id,
      isActive: true,
      updatedAt: new Date(),
      ...(samePassword
        ? {}
        : {
            passwordHash: await bcrypt.hash(password, 12),
            refreshTokenHash: null,
          }),
    })
    .where(eq(users.id, existing.id));
  console.log(`[seed-admin] actualizado: ${email} -> ${roleName}`);
}
