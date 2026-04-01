import type { Express } from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import appleSignin from "apple-signin-auth";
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

  // Fixed redirect URIs registered in Google Cloud Console — never dynamic
  const MOBILE_GOOGLE_REDIRECT_URI = "https://knockcalendar.com/auth/google/callback";
  const WEB_GOOGLE_REDIRECT_URI = "https://knockcalendar.com/auth/google-mobile-callback";

  // ── Mobile Google OAuth init ─────────────────────────────────────────────
  // Called via Linking.openURL() from the Expo app — opens in Safari, never WebView.
  // Always uses MOBILE_GOOGLE_REDIRECT_URI so Replit's __auth/handler is never involved.
  app.get("/auth/google-mobile-init", (req, res) => {
    if (!GOOGLE_CLIENT_SECRET) {
      console.error("[google-mobile-init] GOOGLE_CLIENT_SECRET is not configured");
      return res.status(500).send("Google OAuth is not configured on this server.");
    }

    const platform = req.query.platform === "web" ? "web" : "mobile";
    const redirectUri = platform === "web" ? WEB_GOOGLE_REDIRECT_URI : MOBILE_GOOGLE_REDIRECT_URI;

    const state = crypto.randomBytes(32).toString("hex");
    oauthStateStore.set(state, { createdAt: Date.now(), platform });
    setTimeout(() => oauthStateStore.delete(state), 60 * 60 * 1000);

    const oauthClient = new OAuth2Client(
      GOOGLE_WEB_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      redirectUri
    );

    const authorizeUrl = oauthClient.generateAuthUrl({
      access_type: "offline",
      scope: ["openid", "email", "profile"],
      prompt: "select_account",
      state,
    });

    console.log(`[google-mobile-init] platform=${platform} redirect_uri=${redirectUri}`);
    res.redirect(authorizeUrl);
  });

  // ── Mobile Google OAuth callback ─────────────────────────────────────────
  // Google redirects here after sign-in when triggered by the iOS app.
  // Exchanges the code, issues a JWT, then redirects to knock://auth?token=...
  // so the Expo app can save the token via its deep-link handler.
  app.get("/auth/google/callback", async (req, res) => {
    const { code, error, state } = req.query;

    console.log("[google/callback] received:", { code: code ? "present" : "missing", error, state: state ? `${(state as string).substring(0, 8)}...` : "missing" });

    if (error) {
      console.error("[google/callback] Google returned error:", error);
      return res.redirect(`knock://auth?error=${encodeURIComponent(error as string)}`);
    }

    if (!code || !state) {
      console.error("[google/callback] Missing code or state");
      return res.redirect("knock://auth?error=missing_params");
    }

    const stateRecord = oauthStateStore.get(state as string);
    if (!stateRecord) {
      console.error("[google/callback] Invalid or expired state:", (state as string).substring(0, 8));
      return res.redirect("knock://auth?error=invalid_state");
    }
    oauthStateStore.delete(state as string);

    if (!GOOGLE_CLIENT_SECRET) {
      return res.redirect("knock://auth?error=server_misconfigured");
    }

    const oauthClient = new OAuth2Client(
      GOOGLE_WEB_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      MOBILE_GOOGLE_REDIRECT_URI
    );

    try {
      const { tokens } = await oauthClient.getToken(code as string);
      oauthClient.setCredentials(tokens);

      const idToken = tokens.id_token;
      if (!idToken) {
        console.error("[google/callback] No id_token in response");
        return res.redirect("knock://auth?error=no_id_token");
      }

      const ticket = await oauthClient.verifyIdToken({
        idToken,
        audience: GOOGLE_WEB_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        return res.redirect("knock://auth?error=invalid_payload");
      }

      const email = payload.email.toLowerCase();
      const googleId = payload.sub;
      const firstName = payload.given_name || "";
      const lastName = payload.family_name || "";
      const profileImageUrl = payload.picture || "";

      console.log(`[google/callback] Authenticated: ${email}`);

      let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user) {
        console.log(`[google/callback] Creating new user for ${email}`);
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

      console.log(`[google/callback] Redirecting to knock:// deep link`);
      res.redirect(`knock://auth?token=${encodeURIComponent(token)}`);
    } catch (err: any) {
      console.error("[google/callback] Error:", err.message || err);
      res.redirect(`knock://auth?error=${encodeURIComponent("auth_failed")}`);
    }
  });

  app.get("/auth/google-mobile-callback", async (req, res) => {
    const { code, error, state } = req.query;

    console.log("[Google OAuth callback] received params:", { code: code ? "present" : "missing", error, state: state ? `${(state as string).substring(0, 8)}...` : "missing" });
    console.log("[Google OAuth callback] active states in store:", oauthStateStore.size);

    if (error) {
      console.error("[Google OAuth callback] Google returned error:", error);
      return res.status(400).send("Google authentication was cancelled or failed.");
    }

    if (!code || !state) {
      console.error("[Google OAuth callback] Missing code or state");
      return res.status(400).send("Missing authorization code or state");
    }

    const stateRecord = oauthStateStore.get(state as string);
    if (!stateRecord) {
      console.error("[Google OAuth callback] State not found in store. State prefix:", (state as string).substring(0, 8), "Store has", oauthStateStore.size, "entries");
      return res.status(400).send("Invalid or expired OAuth state. Please try again.");
    }
    const stateAge = Math.round((Date.now() - stateRecord.createdAt) / 1000);
    console.log(`[Google OAuth callback] State validated, age: ${stateAge}s`);
    oauthStateStore.delete(state as string);

    if (!GOOGLE_CLIENT_SECRET) {
      console.error("[Google OAuth callback] GOOGLE_CLIENT_SECRET not configured");
      return res.status(500).send("Google OAuth is not configured on this server.");
    }

    const redirectUri = getOAuthRedirectUri(req);
    console.log("[Google OAuth callback] Using redirect URI:", redirectUri);

    const oauthClient = new OAuth2Client(
      GOOGLE_WEB_CLIENT_ID,
      GOOGLE_CLIENT_SECRET,
      redirectUri
    );

    try {
      const { tokens } = await oauthClient.getToken(code as string);
      console.log("[Google OAuth callback] Token exchange successful, id_token:", tokens.id_token ? "present" : "missing");
      oauthClient.setCredentials(tokens);

      const idToken = tokens.id_token;
      if (!idToken) {
        console.error("[Google OAuth callback] No id_token in response");
        return res.status(400).send("Failed to get ID token from Google");
      }

      const ticket = await oauthClient.verifyIdToken({
        idToken,
        audience: GOOGLE_WEB_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email) {
        console.error("[Google OAuth callback] Invalid payload, email missing");
        return res.status(400).send("Invalid Google token payload");
      }

      const email = payload.email.toLowerCase();
      const googleId = payload.sub;
      const firstName = payload.given_name || "";
      const lastName = payload.family_name || "";
      const profileImageUrl = payload.picture || "";

      console.log(`[Google OAuth callback] Authenticated user: ${email}`);

      let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);

      if (!user) {
        console.log(`[Google OAuth callback] Creating new user for ${email}`);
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

      const isWebPlatform = stateRecord.platform === "web";
      console.log(`[Google OAuth callback] JWT generated (length=${token.length}, first10=${token.substring(0, 10)}), platform=${stateRecord.platform}`);

      if (isWebPlatform) {
        const redirectUrl = `/?token=${encodeURIComponent(token)}`;
        console.log(`[Google OAuth callback] Web platform, redirecting to: ${redirectUrl}`);
        res.redirect(redirectUrl);
      } else {
        // Mobile/WebView: serve an HTML bridge page instead of a bare knock:// redirect.
        // A bare redirect leaves the WebView blank (iOS intercepts knock:// before it loads),
        // causing the black screen. This page keeps the WebView occupied, fires the deep link
        // to save the token natively, saves it to localStorage as a backup, then navigates
        // the WebView back to the app so it shows the logged-in state immediately.
        const encodedToken = encodeURIComponent(token);
        console.log(`[Google OAuth callback] Mobile platform, serving bridge page`);
        res.setHeader("Content-Type", "text/html");
        res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Logging you in...</title>
  <style>
    body {
      margin: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      background: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, sans-serif;
      color: #94a3b8;
      font-size: 16px;
    }
    .spinner {
      width: 32px;
      height: 32px;
      border: 3px solid #334155;
      border-top-color: #6366f1;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
      margin: 0 auto 16px;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    .container { text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <div class="spinner"></div>
    <p>Logging you in&hellip;</p>
  </div>
  <script>
    var token = "${token.replace(/"/g, '\\"')}";
    // Save to localStorage so the web app picks it up on navigation
    try { localStorage.setItem("mobile_jwt", token); } catch(e) {}
    // Fire the deep link via a hidden iframe so the Expo native layer can save it
    // to AsyncStorage WITHOUT navigating away from this page (using window.location.href
    // for a custom scheme can interrupt the page and prevent the timeout below).
    try {
      var iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.src = "knock://auth?token=${encodedToken}";
      document.body.appendChild(iframe);
      setTimeout(function() { document.body.removeChild(iframe); }, 500);
    } catch(e) {}
    // After a short delay, navigate the WebView to the main app.
    // Token is already in localStorage so the app will show the logged-in state.
    setTimeout(function() {
      window.location.replace("/?loggedIn=1");
    }, 800);
  </script>
</body>
</html>`);
      }
    } catch (err: any) {
      console.error("[Google OAuth callback] Error during token exchange/verification:", err.message || err);
      console.error("[Google OAuth callback] Full error:", JSON.stringify(err, Object.getOwnPropertyNames(err)));
      res.status(500).send("Authentication failed. Please try again.");
    }
  });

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
