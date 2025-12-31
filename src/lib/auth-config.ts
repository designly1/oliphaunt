export const authConfig = {
  jwt: {
    algorithm: "HS256" as const,
    expires: 60 * 60 * 24 * 7, // 7 days in seconds
    iss: "dbm",
    aud: "dbm",
    clockTolerance: 60,
    cookieName: "auth_token",
    cookieParams: {
      name: "auth_token",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax" as const,
      path: "/",
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
  },
};

