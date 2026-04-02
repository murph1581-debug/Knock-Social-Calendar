import type { Express } from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import appleSignin from "apple-signin-auth";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { getUncachableResendClient } from "./resendClient";
import { db } from "./db";
import { users } from "@shared/models/auth";
import { eq } from "drizzle-orm";

const GOOGLE_WEB_CLIENT_ID = "370005939818-afv7j4fh3hc6rv10u1fpgofq88nvtgb1.apps.googleusercontent.com";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
const googleClient = new OAuth2Client(GOOGLE_WEB_CLIENT_ID);

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

const APPLE_SERVICE_ID = process.env.APPLE_SERVICE_ID || "";
const APPLE_TEAM_ID = process.env.APPLE_TEAM_ID || "";
const APPLE_KEY_ID = process.env.APPLE_KEY_ID || "";
const APPLE_PRIVATE_KEY_RAW = process.env.APPLE_PRIVATE_KEY || "";

function normalizeApplePrivateKey(raw: string): string {
  // Replace literal \n sequences with real newlines
  let key = raw.replace(/\\n/g, "\n").trim();

  // If it still has no newlines, the base64 body was stored flat — reconstruct PEM
  if (!key.includes("\n")) {
    const b64 = key
      .replace(/-----BEGIN PRIVATE KEY-----/g, "")
      .replace(/-----END PRIVATE KEY-----/g, "")
      .replace(/\s+/g, "");
    const lines = (b64.match(/.{1,64}/g) || []).join("\n");
    key = `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----`;
  }
  return key;
}

const APPLE_PRIVATE_KEY = normalizeApplePrivateKey(APPLE_PRIVATE_KEY_RAW);
// Apple web callback — production only, so always use knockcalendar.com
const APPLE_WEB_REDIRECT_URI = "https://knockcalendar.com/auth/apple-web-callback";

function generateAppleClientSecret(): string {
  return jwt.sign(
    {
      iss: APPLE_TEAM_ID,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 15777000,
      aud: "https://appleid.apple.com",
      sub: APPLE_SERVICE_ID,
    },
    APPLE_PRIVATE_KEY,
    { algorithm: "ES256", keyid: APPLE_KEY_ID }
  );
}

const otpStore = new Map<string, { code: string; expiresAt: number }>();
const oauthStateStore = new Map<string, { createdAt: number; platform?: string }>();
const appleStateStore = new Map<string, { createdAt: number }>();

function generateCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function registerOtpRoutes(app: Express) {
  app.post("/auth/send-otp", async (req, res) => {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: "Email required" });

    const code = generateCode();
    const expiresAt = Date.now() + 5 * 60 * 1000;

    otpStore.set(email.toLowerCase(), { code, expiresAt });

    try {
      const { client, fromEmail } = await getUncachableResendClient();
      await client.emails.send({
        from: fromEmail || "support@knockcalendar.com",
        to: email,
        subject: "Your Knock login code",
        text: `Your Knock login code is: ${code}\n\nIt expires in 5 minutes.`,
      });

      res.json({ success: true });
    } catch (err) {
      console.error("Resend error:", err);
      res.status(500).json({ error: "Failed to send code" });
    }
  });

  app.post("/auth/verify-otp", async (req, res) => {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ error: "Email and code required" });
    }

    const normalizedEmail = email.toLowerCase();
    const record = otpStore.get(normalizedEmail);
    if (!record) return res.status(400).json({ error: "Code not found" });

    const { code: storedCode, expiresAt } = record;

    if (Date.now() > expiresAt) {
      otpStore.delete(normalizedEmail);
      return res.status(400).json({ error: "Code expired" });
    }

    if (code !== storedCode) {
      return res.status(400).json({ error: "Invalid code" });
    }

    otpStore.delete(normalizedEmail);

    let [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

    if (!user) {
      const { nanoid } = await import("nanoid");
      [user] = await db
        .insert(users)
        .values({
          id: `otp-${nanoid(12)}`,
          email: normalizedEmail,
        })
        .returning();
    }

    const token = jwt.sign(
      { email: normalizedEmail, type: "otp" },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({ token });
  });

  app.post("/auth/google-mobile", async (req, res) => {
    const { idToken } = req.body;
    if (!idToken) {
      return res.status(400).json({ error: "idToken required" });
    }

    try {
      const ticket = await googleClient.verifyIdToken({
        idToken,
        audience: GOOGLE_WEB_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        return res.status(400).json({ error: "Invalid Google token" });
      }

      const email = payload.email.toLowerCase();
      const googleId = payload.sub;
      const firstName = payload.given_name || "";
      const lastName = payload.family_name || "";
      const profileImageUrl = payload.picture || "";

      let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user) {
        [user] = await db
          .insert(users)
          .values({
            id: `google-${googleId}`,
            email,
            firstName,
            lastName,
            profileImageUrl,
          })
          .returning();
      }

      const token = jwt.sign(
        { email, type: "google" },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      res.json({ token, user });
    } catch (err) {
      console.error("Google auth error:", err);
      return res.status(401).json({ error: "Invalid or expired Google token" });
    }
  });

  app.post("/auth/apple-mobile", async (req, res) => {
    const { identityToken, fullName } = req.body;
    if (!identityToken) {
      return res.status(400).json({ error: "identityToken required" });
    }

    try {
      const payload = await appleSignin.verifyIdToken(identityToken, {
        audience: "com.knock.app2026",
        ignoreExpiration: false,
      });

      const appleId = payload.sub;
      const email = (payload.email || `${appleId}@privaterelay.appleid.com`).toLowerCase();
      const firstName = fullName?.givenName || "";
      const lastName = fullName?.familyName || "";

      let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user) {
        [user] = await db
          .insert(users)
          .values({
            id: `apple-${appleId}`,
            email,
            firstName,
            lastName,
          })
          .returning();
      }

      const token = jwt.sign(
        { email, type: "apple" },
        JWT_SECRET,
        { expiresIn: "7d" }
      );

      res.json({ token, user });
    } catch (err) {
      console.error("Apple auth error:", err);
      return res.status(401).json({ error: "Invalid or expired Apple token" });
    }
  });

  app.get("/api/auth/user", async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const token = authHeader.slice(7);

    try {
      const payload = jwt.verify(token, JWT_SECRET) as { email: string; type: string };

      const [user] = await db.select().from(users).where(eq(users.email, payload.email)).limit(1);
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      res.json(user);
    } catch (err) {
      return res.status(401).json({ message: "Unauthorized" });
    }
  });

  app.get("/api/auth/mobile-user", async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Missing or invalid Authorization header" });
    }

    const token = authHeader.slice(7);

    try {
      const payload = jwt.verify(token, JWT_SECRET) as { email: string; type: string };

      const [user] = await db.select().from(users).where(eq(users.email, payload.email)).limit(1);
      if (!user) {
        return res.status(401).json({ error: "User not found" });
      }

      res.json(user);
    } catch (err) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
  });

  app.get("/api/logout", (_req, res) => {
    res.json({ success: true });
  });

  app.get("/mobile", (req, res) => {
    const { token } = req.query;
    if (!token) return res.status(400).send("Missing token");

    const tokenStr = (token as string).replace(/#$/, "");
    console.log(`[/mobile] Received token (length=${tokenStr.length}, first10=${tokenStr.substring(0, 10)}, last10=${tokenStr.substring(tokenStr.length - 10)})`);
    console.log(`[/mobile] Token starts with eyJ: ${tokenStr.startsWith("eyJ")}`);
    console.log(`[/mobile] Full URL: ${req.originalUrl}`);

    try {
      jwt.verify(tokenStr, JWT_SECRET);
      console.log("[/mobile] Token verified successfully, redirecting");
      res.redirect(`/?token=${encodeURIComponent(tokenStr)}`);
    } catch (err: any) {
      console.error(`[/mobile] Token verification FAILED: ${err.message}`);
      console.error(`[/mobile] Token value (full): ${tokenStr}`);
      res.status(400).send("Invalid or expired token");
    }
  });

  // ── Google OAuth via Passport ────────────────────────────────────────────
  // Simple full-page redirect flow: /auth/google → Google → /auth/google/callback
  // Sets mobile_jwt in localStorage, then redirects to /.

  function signJwt(email: string): string {
    return jwt.sign({ email, type: "google" }, JWT_SECRET, { expiresIn: "90d" });
  }

  const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || GOOGLE_WEB_CLIENT_ID;

  // Diagnostic: confirm secrets are loading from environment variables
  console.log("[google-oauth] GOOGLE_CLIENT_ID source:", process.env.GOOGLE_CLIENT_ID ? "env var" : "hardcoded fallback");
  console.log("[google-oauth] GOOGLE_CLIENT_ID prefix:", GOOGLE_CLIENT_ID.substring(0, 20) + "...");
  console.log("[google-oauth] GOOGLE_CLIENT_SECRET source:", process.env.GOOGLE_CLIENT_SECRET ? "env var" : "MISSING - empty string fallback");
  console.log("[google-oauth] GOOGLE_CLIENT_SECRET prefix:", GOOGLE_CLIENT_SECRET ? GOOGLE_CLIENT_SECRET.substring(0, 5) + "..." : "(empty)");

  passport.use(
    new GoogleStrategy(
      {
        clientID: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
        callbackURL: "https://knockcalendar.com/auth/google/callback",
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = (profile.emails?.[0]?.value || "").toLowerCase();
          if (!email) return done(new Error("No email from Google profile"));

          const firstName = profile.name?.givenName || "";
          const lastName = profile.name?.familyName || "";
          const profileImageUrl = profile.photos?.[0]?.value || "";

          let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

          if (!user) {
            [user] = await db
              .insert(users)
              .values({ id: `google-${profile.id}`, email, firstName, lastName, profileImageUrl })
              .returning();
          } else {
            await db
              .update(users)
              .set({ firstName, lastName, profileImageUrl })
              .where(eq(users.email, email));
          }

          return done(null, user);
        } catch (err: any) {
          return done(err);
        }
      }
    )
  );

  app.use(passport.initialize());

  app.get("/auth/google", passport.authenticate("google", { scope: ["profile", "email"] }));

  app.get(
    "/auth/google/callback",
    passport.authenticate("google", { failureRedirect: "/", session: false }),
    (req, res) => {
      const user = (req as any).user as { email: string };
      const token = signJwt(user.email);
      res.send(`<!DOCTYPE html>
<html>
  <body>
    <script>
      localStorage.setItem("mobile_jwt", ${JSON.stringify(token)});
      window.location.href = "/";
    </script>
  </body>
</html>`);
    }
  );

  // ── Apple domain verification (required for Sign In with Apple on web) ──
  app.get("/.well-known/apple-developer-domain-association.txt", (req, res) => {
    const content = process.env.APPLE_DOMAIN_VERIFICATION || "";
    if (!content) {
      return res.status(404).send("Not found");
    }
    res.type("text/plain").send(content);
  });

  // ── Apple Sign In (web) ──────────────────────────────────────────────────

  app.get("/auth/apple-web-init", (req, res) => {
    if (!APPLE_SERVICE_ID || !APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY) {
      console.error("[Apple web] Missing required Apple env vars");
      return res.status(500).send("Apple Sign In is not configured on this server.");
    }

    const state = crypto.randomBytes(32).toString("hex");
    appleStateStore.set(state, { createdAt: Date.now() });
    setTimeout(() => appleStateStore.delete(state), 60 * 60 * 1000);

    const params = new URLSearchParams({
      client_id: APPLE_SERVICE_ID,
      redirect_uri: APPLE_WEB_REDIRECT_URI,
      response_type: "code",
      scope: "name email",
      state,
      response_mode: "form_post",
    });

    console.log(`[Apple web init] Redirecting to Apple with redirect_uri=${APPLE_WEB_REDIRECT_URI}`);
    res.redirect(`https://appleid.apple.com/auth/authorize?${params.toString()}`);
  });

  // Apple sends a POST with form-encoded body
  app.post("/auth/apple-web-callback", async (req, res) => {
    const { code, state, error, user: userJson } = req.body;

    console.log("[Apple web callback] received params:", {
      code: code ? "present" : "missing",
      state: state ? `${(state as string).substring(0, 8)}...` : "missing",
      error,
      user: userJson ? "present" : "missing",
    });

    if (error) {
      console.error("[Apple web callback] Apple returned error:", error);
      return res.redirect("/?error=apple_cancelled");
    }

    if (!code || !state) {
      console.error("[Apple web callback] Missing code or state");
      return res.redirect("/?error=apple_missing_params");
    }

    const stateRecord = appleStateStore.get(state as string);
    if (!stateRecord) {
      console.error("[Apple web callback] Invalid state");
      return res.redirect("/?error=apple_invalid_state");
    }
    appleStateStore.delete(state as string);

    try {
      const clientSecret = generateAppleClientSecret();

      const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: APPLE_SERVICE_ID,
          client_secret: clientSecret,
          code: code as string,
          grant_type: "authorization_code",
          redirect_uri: APPLE_WEB_REDIRECT_URI,
        }).toString(),
      });

      const tokenData = await tokenRes.json() as any;
      console.log("[Apple web callback] Token exchange status:", tokenRes.status, tokenData.error || "ok");

      if (!tokenRes.ok || !tokenData.id_token) {
        console.error("[Apple web callback] Token exchange failed:", tokenData);
        return res.redirect("/?error=apple_token_failed");
      }

      const idTokenPayload = jwt.decode(tokenData.id_token) as any;
      if (!idTokenPayload) {
        return res.redirect("/?error=apple_invalid_token");
      }

      const appleId = idTokenPayload.sub as string;
      const email = (idTokenPayload.email || `${appleId}@privaterelay.appleid.com`).toLowerCase();

      // Apple only sends name on very first sign-in
      let firstName = "";
      let lastName = "";
      if (userJson) {
        try {
          const parsed = typeof userJson === "string" ? JSON.parse(userJson) : userJson;
          firstName = parsed?.name?.firstName || "";
          lastName = parsed?.name?.lastName || "";
        } catch {}
      }

      console.log(`[Apple web callback] Authenticated: ${email} (appleId=${appleId})`);

      let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!user) {
        console.log(`[Apple web callback] Creating new user for ${email}`);
        [user] = await db
          .insert(users)
          .values({ id: `apple-${appleId}`, email, firstName, lastName, profileImageUrl: "" })
          .returning();
      }

      const token = jwt.sign({ email, type: "apple" }, JWT_SECRET, { expiresIn: "7d" });
      console.log(`[Apple web callback] JWT generated, redirecting to app`);
      res.redirect(`/?token=${encodeURIComponent(token)}`);
    } catch (err: any) {
      console.error("[Apple web callback] Error:", err.message || err);
      res.redirect("/?error=apple_server_error");
    }
  });
}
