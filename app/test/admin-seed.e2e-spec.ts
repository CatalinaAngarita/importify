import type { INestApplication } from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { eq } from "drizzle-orm";
import * as schema from "../src/database/schema";
import { seedAdminFromEnv } from "../src/database/seed-admin";
import { createTestApp, type TestContext } from "./test-app";

describe("Seed admin desde variables de entorno (e2e real)", () => {
  let app: INestApplication;
  let ctx: TestContext;
  const email = `seed-admin-${Date.now()}@test.co`;
  const password = "SeedPass123*";
  const updatedPassword = "SeedPass456*";

  beforeAll(async () => {
    ctx = await createTestApp();
    app = ctx.app;
  }, 120000);

  afterAll(async () => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_ROLE;
    await app.close();
  });

  it("sin variables no hace nada", async () => {
    delete process.env.ADMIN_EMAIL;
    delete process.env.ADMIN_PASSWORD;
    delete process.env.ADMIN_ROLE;
    const before = await ctx.db.select().from(schema.users);
    await seedAdminFromEnv(ctx.db);
    const after = await ctx.db.select().from(schema.users);
    expect(after.length).toBe(before.length);
  });

  it("crea el admin con rol ADMIN y contraseña válida", async () => {
    process.env.ADMIN_EMAIL = email.toUpperCase();
    process.env.ADMIN_PASSWORD = password;
    process.env.ADMIN_ROLE = "ADMIN";
    await seedAdminFromEnv(ctx.db);

    const [user] = await ctx.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    expect(user).toBeDefined();
    expect(user.isActive).toBe(true);
    expect(await bcrypt.compare(password, user.passwordHash)).toBe(true);

    const [role] = await ctx.db
      .select()
      .from(schema.roles)
      .where(eq(schema.roles.id, user.roleId!))
      .limit(1);
    expect(role.name).toBe("ADMIN");
  });

  it("es idempotente y no revoca la sesión si la contraseña coincide", async () => {
    await ctx.db
      .update(schema.users)
      .set({ refreshTokenHash: "refresh-test" })
      .where(eq(schema.users.email, email));
    await seedAdminFromEnv(ctx.db);

    const [user] = await ctx.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    expect(user.refreshTokenHash).toBe("refresh-test");
  });

  it("actualiza la contraseña y revoca el refresh token cuando cambia", async () => {
    process.env.ADMIN_PASSWORD = updatedPassword;
    await seedAdminFromEnv(ctx.db);

    const [user] = await ctx.db
      .select()
      .from(schema.users)
      .where(eq(schema.users.email, email))
      .limit(1);
    expect(await bcrypt.compare(updatedPassword, user.passwordHash)).toBe(true);
    expect(user.refreshTokenHash).toBeNull();
  });
});
