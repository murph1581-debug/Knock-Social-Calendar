import type { Express } from "express";
import jwt from "jsonwebtoken";
import { getUncachableResendClient } from "./resendClient";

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

  app.post("/auth/verify-otp", (req, res) => {
    const { email, code } = req.body;
    if (!email || !code) {
      return res.status(400).json({ error: "Email and code required" });
    }

    const record = otpStore.get(email.toLowerCase());
    if (!record) return res.status(400).json({ error: "Code not found" });

    const { code: storedCode, expiresAt } = record;

    if (Date.now() > expiresAt) {
      otpStore.delete(email.toLowerCase());
      return res.status(400).json({ error: "Code expired" });
    }

    if (code !== storedCode) {
      return res.status(400).json({ error: "Invalid code" });
    }

    otpStore.delete(email.toLowerCase());

    const token = jwt.sign(
      { email: email.toLowerCase(), type: "otp" },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({ token });
  });

  app.get("/mobile", (req, res) => {
    const { token } = req.query;
    if (!token) return res.status(400).send("Missing token");

    try {
      jwt.verify(token as string, JWT_SECRET);
      res.redirect("/");
    } catch (err) {
      console.error("Invalid mobile token:", err);
      res.status(400).send("Invalid or expired token");
    }
  });
}
