// Load local .env (DATABASE_URL, SESSION_SECRET, ...) when present.
// On Replit these were injected by the platform; elsewhere they come from .env.
try {
  process.loadEnvFile();
} catch {
  // no .env file — rely on the process environment
}
