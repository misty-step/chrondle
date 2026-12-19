// Dual-issuer JWT configuration: self-hosted Better Auth ES256 JWKS primary,
// plus transitional Clerk production OIDC support for in-flight tokens during rollout.
const authConfig = {
  providers: [
    {
      type: "customJwt" as const,
      issuer: "https://www.chrondle.app",
      jwks: "https://www.chrondle.app/api/auth/jwks",
      algorithm: "ES256" as const,
      applicationID: "convex",
    },
    {
      // Transitional dual-issuer support for existing unexpired Clerk tokens
      domain: "https://clerk.chrondle.app",
      applicationID: "convex",
    },
  ],
};

export default authConfig;
