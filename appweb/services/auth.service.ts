import { apiGet, apiPost, setToken } from "./api";
import type { AuthTokens } from "@/types/api";

export interface AuthUser {
  id: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  roleName?: string;
  role?: string;
  isActive: boolean;
}

export interface AuthResponse extends AuthTokens {
  user?: AuthUser;
}

function persistTokens(res: AuthTokens) {
  if (res.accessToken) setToken(res.accessToken);
  if (typeof window !== "undefined" && res.refreshToken) {
    window.localStorage.setItem("importify_refresh_token", res.refreshToken);
  }
}

export const authService = {
  async register(data: { email: string; password: string; firstName?: string; lastName?: string }) {
    const res = await apiPost<AuthResponse>("/auth/register", data);
    persistTokens(res);
    return res;
  },
  async login(data: { email: string; password: string }) {
    const res = await apiPost<AuthResponse>("/auth/login", data);
    persistTokens(res);
    return res;
  },
  async adminLogin(data: { email: string; password: string }) {
    const res = await apiPost<AuthResponse>("/auth/admin-login", data);
    persistTokens(res);
    return res;
  },
  async me<T = unknown>() {
    return apiGet<T>("/auth/me", true);
  },
  logout() {
    setToken(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem("importify_refresh_token");
    }
  },
};
