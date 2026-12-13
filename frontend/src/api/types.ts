export type Role = 'user' | 'admin';

/** The public user returned by the auth endpoints (never includes a password or hash). */
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

/** Response of POST /api/auth/register and /api/auth/login. */
export interface AuthResponse {
  token: string;
  user: User;
}
