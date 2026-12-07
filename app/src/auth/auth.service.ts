import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcrypt";
import { UsersService } from "../users/users.service";
import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

const ACCESS_TTL = process.env.JWT_ACCESS_TTL ?? "15m";
const REFRESH_TTL = process.env.JWT_REFRESH_TTL ?? "7d";

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.users.findByEmailWithSecrets(dto.email);
    if (existing) throw new ConflictException("Correo ya registrado");
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.users.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      roleName: "CUSTOMER",
    });
    const tokens = await this.issueTokens(user.id, user.email, "CUSTOMER");
    return { user, ...tokens };
  }

  async login(dto: LoginDto) {
    const { user, role, pub } = await this.validateCredentials(dto.email, dto.password);
    return { user: pub, ...(await this.issueTokens(user.id, user.email, role)) };
  }

  async adminLogin(dto: LoginDto) {
    const { user, role, pub } = await this.validateCredentials(dto.email, dto.password);
    if (!this.isAdminRole(role)) {
      throw new ForbiddenException("Este usuario no tiene acceso al panel");
    }
    return { user: pub, ...(await this.issueTokens(user.id, user.email, role)) };
  }

  async refresh(refreshToken: string) {
    let payload: { sub: string; typ: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken);
    } catch {
      throw new UnauthorizedException("Refresh invalido o expirado");
    }
    if (payload.typ !== "refresh") throw new UnauthorizedException("Refresh invalido");
    const user = await this.users.findByEmailWithSecrets(
      (await this.users.findByIdPublic(payload.sub)).email,
    );
    if (!user || !user.refreshTokenHash) throw new UnauthorizedException("Sesion cerrada");
    const ok = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!ok) throw new UnauthorizedException("Refresh invalido");
    const role = await this.users.roleNameById(user.roleId);
    return this.issueTokens(user.id, user.email, role);
  }

  async logout(userId: string) {
    await this.users.setRefreshTokenHash(userId, null);
    return { loggedOut: true };
  }

  private async validateCredentials(email: string, password: string) {
    const user = await this.users.findByEmailWithSecrets(email);
    if (!user || !user.isActive) throw new UnauthorizedException("Credenciales invalidas");
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException("Credenciales invalidas");
    const role = await this.users.roleNameById(user.roleId);
    const pub = await this.users.findByIdPublic(user.id);
    return { user, role, pub };
  }

  private isAdminRole(role: string | null): boolean {
    return role === "ADMIN" || role === "SUPERADMIN";
  }

  private async issueTokens(id: string, email: string, role: string) {
    const accessToken = await this.jwt.signAsync(
      { sub: id, email, role, typ: "access" },
      { expiresIn: ACCESS_TTL as any },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: id, typ: "refresh" },
      { expiresIn: REFRESH_TTL as any },
    );
    await this.users.setRefreshTokenHash(id, await bcrypt.hash(refreshToken, 12));
    return { accessToken, refreshToken, tokenType: "Bearer" };
  }
}
