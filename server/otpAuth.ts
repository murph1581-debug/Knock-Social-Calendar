import type { Express } from "express";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import appleSignin from "apple-signin-auth";
import { getUncachableResendClient } from "./resendClient";
import { db } from "./db";
import { users } from "@shared/models/auth";
import { eq } from "drizzle-orm";

const GOOGLE_WEB_CLIENT_ID = "370005939818-afv7j4fh3hc6rv10u1fpgofq88nvtgb1.apps.googleusercontent.com";
const googleClient = new OAuth2Client(GOOGLE_WEB_CLIENT_ID);

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

const otpStore = new Map<string, { code: string; expiresAt: number }>();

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

    try {
      jwt.verify(token as string, JWT_SECRET);
      res.redirect(`/?token=${encodeURIComponent(token as string)}`);
    } catch (err) {
      console.error("Invalid mobile token:", err);
      res.status(400).send("Invalid or expired token");
    }
  });
}
