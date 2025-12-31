import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { nanoid } from "nanoid";
import { authConfig } from "./auth-config";

export interface AuthPayload {
  sub: number;
  jti?: string;
  iat?: number;
  exp?: number;
}

const getSecretKey = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET not set");
  return new TextEncoder().encode(secret);
};

export async function signJwtToken(userId: number): Promise<string> {
  const jti = nanoid();

  return new SignJWT({ sub: userId } as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: authConfig.jwt.algorithm, typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(`${authConfig.jwt.expires}s`)
    .setIssuer(authConfig.jwt.iss)
    .setAudience(authConfig.jwt.aud)
    .setJti(jti)
    .sign(getSecretKey());
}

export async function verifyJwtToken(
  token: string
): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      issuer: authConfig.jwt.iss,
      audience: authConfig.jwt.aud,
      algorithms: [authConfig.jwt.algorithm],
      clockTolerance: authConfig.jwt.clockTolerance,
    });
    return payload as unknown as AuthPayload;
  } catch {
    return null;
  }
}

export async function isValidToken(token: string): Promise<boolean> {
  const payload = await verifyJwtToken(token);
  return payload !== null;
}

export async function setAuthCookie(userId: number) {
  const token = await signJwtToken(userId);
  const cookieStore = await cookies();
  cookieStore.set({
    ...authConfig.jwt.cookieParams,
    value: token,
  });
}

export async function getAuthPayload(): Promise<AuthPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(authConfig.jwt.cookieName);
  if (!token?.value) return null;
  return verifyJwtToken(token.value);
}

export async function clearAuthCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(authConfig.jwt.cookieName);
}
