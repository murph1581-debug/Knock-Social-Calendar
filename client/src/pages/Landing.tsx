import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Mail, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import knockIcon from "@assets/generated_images/orange_door_opening_icon.png";
import { useQueryClient } from "@tanstack/react-query";

const PRODUCTION_ORIGINS = ["knockcalendar.com", "social-sync-knock-murph1581.replit.app"];

function isWebView(): boolean {
  if (typeof window !== "undefined" && (window as any).ReactNativeWebView) return true;
  const ua = navigator.userAgent;
  if (/\bwv\b/i.test(ua) || /WebView/i.test(ua)) return true;
  if (/iPhone|iPad|iPod/.test(ua) && !/Safari/.test(ua)) return true;
  return false;
}

function isOnProductionOrigin(): boolean {
  return PRODUCTION_ORIGINS.some(o => window.location.hostname.endsWith(o));
}

function getGoogleInitUrl(): string {
  if (isWebView()) {
    return "https://knockcalendar.com/auth/google-mobile-init";
  }
  if (isOnProductionOrigin()) {
    return "/auth/google-mobile-init?platform=web";
  }
  return "https://social-sync-knock-murph1581.replit.app/auth/google-mobile-init?platform=web";
}

type AuthStep = "initial" | "email" | "otp";

export default function Landing() {
  const [step, setStep] = useState<AuthStep>("initial");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showApple, setShowApple] = useState(false);
  const [isNativeWebView, setIsNativeWebView] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    // Show Apple button for regular production-origin browsers immediately
    if (isOnProductionOrigin() && !isWebView()) {
      setShowApple(true);
      return;
    }

    // For TestFlight/WebView: ReactNativeWebView bridge may not be injected yet
    // at the time this effect first runs. Poll for it for up to 2 seconds.
    const checkBridge = () => {
      if ((window as any).ReactNativeWebView) {
        setIsNativeWebView(true);
        setShowApple(true);
        return true;
      }
      return false;
    };

    if (checkBridge()) return;

    let attempts = 0;
    const maxAttempts = 20;
    const interval = setInterval(() => {
      attempts++;
      if (checkBridge() || attempts >= maxAttempts) {
        clearInterval(interval);
      }
    }, 100);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const err = params.get("error");
    if (token) {
      localStorage.setItem("mobile_jwt", token);
      window.history.replaceState({}, "", "/");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } else if (err) {
      const messages: Record<string, string> = {
        apple_cancelled: "Apple sign-in was cancelled.",
        apple_token_failed: "Apple sign-in failed. Please try again.",
        apple_invalid_state: "Apple sign-in expired. Please try again.",
        apple_server_error: "Something went wrong with Apple sign-in.",
      };
      setError(messages[err] || "Sign-in failed. Please try again.");
      window.history.replaceState({}, "", "/");
    }
  }, [queryClient]);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      const res = await fetch("/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send code");
        return;
      }
      setStep("otp");
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      const res = await fetch("/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: otp }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid code");
        return;
      }
      localStorage.setItem("mobile_jwt", data.token);
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-purple-50 font-sans flex flex-col">
      <div className="pt-safe-top" />
      
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md text-center"
        >
          <div className="flex flex-col items-center mb-6">
            <motion.img 
              src={knockIcon} 
              alt="Knock" 
              className="w-24 h-24 rounded-3xl shadow-lg mb-4"
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.1, type: "spring", stiffness: 200 }}
            />
            <h1 className="text-4xl md:text-5xl font-display font-extrabold tracking-tight">
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-purple-600">
                Knock
              </span>
            </h1>
          </div>

          {step === "initial" && (
            <div className="space-y-4 mb-8" data-testid="auth-buttons">
              <Button 
                size="lg" 
                className="w-full h-14 text-lg rounded-full shadow-xl shadow-primary/20 hover:scale-[1.02] transition-transform font-semibold"
                onClick={() => setStep("email")}
                data-testid="button-login"
              >
                Log In
              </Button>
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-orange-200 bg-white dark:bg-white text-gray-800 dark:text-gray-800 hover:bg-gray-50 dark:hover:bg-gray-50"
                onClick={() => { window.location.href = getGoogleInitUrl(); }}
                data-testid="button-google-signin"
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5 mr-3" />
                Continue with Google
              </Button>
              {showApple && (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-gray-300 bg-black text-white hover:bg-gray-900"
                  onClick={() => {
                    if (isNativeWebView && (window as any).ReactNativeWebView) {
                      (window as any).ReactNativeWebView.postMessage("apple-login");
                    } else {
                      window.location.href = "/auth/apple-web-init";
                    }
                  }}
                  data-testid="button-apple-signin"
                >
                  <svg className="w-5 h-5 mr-3" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                  </svg>
                  Continue with Apple
                </Button>
              )}
              {error && <p className="text-sm text-red-500" data-testid="text-error">{error}</p>}
              <Button 
                size="lg" 
                variant="outline" 
                className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-primary/50 text-primary bg-white/80"
                onClick={() => setStep("email")}
                data-testid="button-get-started"
              >
                Get Started <ArrowRight className="ml-2 w-5 h-5" />
              </Button>
            </div>
          )}

          {step === "email" && (
            <motion.form 
              onSubmit={handleSendOtp}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 mb-8"
            >
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                <Input 
                  type="email"
                  placeholder="Enter your email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-14 pl-12 text-lg rounded-full"
                  required
                  autoFocus
                  data-testid="input-email"
                />
              </div>
              <Button
                type="button"
                size="lg"
                variant="outline"
                className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-orange-200 bg-white dark:bg-white text-gray-800 dark:text-gray-800 hover:bg-gray-50 dark:hover:bg-gray-50"
                onClick={() => { window.location.href = getGoogleInitUrl(); }}
                data-testid="button-google-signin-email"
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5 mr-3" />
                Continue with Google
              </Button>
              {showApple && (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-gray-300 bg-black text-white hover:bg-gray-900"
                  onClick={() => {
                    if (isNativeWebView && (window as any).ReactNativeWebView) {
                      (window as any).ReactNativeWebView.postMessage("apple-login");
                    } else {
                      window.location.href = "/auth/apple-web-init";
                    }
                  }}
                  data-testid="button-apple-signin-email"
                >
                  <svg className="w-5 h-5 mr-3" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/>
                  </svg>
                  Continue with Apple
                </Button>
              )}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-px bg-orange-200/60" />
                <span className="text-xs text-muted-foreground font-medium uppercase tracking-wider">or</span>
                <div className="flex-1 h-px bg-orange-200/60" />
              </div>
              {error && <p className="text-sm text-red-500" data-testid="text-error">{error}</p>}
              <Button 
                type="submit"
                size="lg" 
                className="w-full h-14 text-lg rounded-full shadow-xl shadow-primary/20 font-semibold"
                disabled={isLoading}
                data-testid="button-send-code"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Send Login Code"}
              </Button>
              <Button 
                type="button"
                variant="ghost"
                onClick={() => { setStep("initial"); setError(""); }}
                className="text-muted-foreground"
                data-testid="button-back"
              >
                Back
              </Button>
            </motion.form>
          )}

          {step === "otp" && (
            <motion.form 
              onSubmit={handleVerifyOtp}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4 mb-8"
            >
              <p className="text-sm text-muted-foreground" data-testid="text-otp-sent">
                We sent a 6-digit code to <strong>{email}</strong>
              </p>
              <Input 
                type="text"
                inputMode="numeric"
                placeholder="Enter 6-digit code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-14 text-center text-2xl tracking-[0.5em] rounded-full font-mono"
                maxLength={6}
                required
                autoFocus
                data-testid="input-otp"
              />
              {error && <p className="text-sm text-red-500" data-testid="text-error">{error}</p>}
              <Button 
                type="submit"
                size="lg" 
                className="w-full h-14 text-lg rounded-full shadow-xl shadow-primary/20 font-semibold"
                disabled={isLoading || otp.length !== 6}
                data-testid="button-verify-code"
              >
                {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify & Log In"}
              </Button>
              <div className="flex gap-2 justify-center">
                <Button 
                  type="button"
                  variant="ghost"
                  onClick={() => { setStep("email"); setOtp(""); setError(""); }}
                  className="text-muted-foreground"
                  data-testid="button-change-email"
                >
                  Change email
                </Button>
                <Button 
                  type="button"
                  variant="ghost"
                  onClick={handleSendOtp as any}
                  disabled={isLoading}
                  className="text-muted-foreground"
                  data-testid="button-resend-code"
                >
                  Resend code
                </Button>
              </div>
            </motion.form>
          )}

          <div className="space-y-4">
            <p className="text-lg text-muted-foreground leading-relaxed" data-testid="text-description">
              Share your availability with the friends or groups you choose, see what people are doing today, browse social calendars, host private events with RSVPs, and knock on someone's door when they're free.
            </p>
            <p className="text-sm font-medium text-foreground/80 bg-gradient-to-r from-orange-100 to-purple-100 rounded-full py-2 px-4 inline-block" data-testid="text-color-info">
              <span className="text-primary">Your calendar glows orange.</span>
              {" "}
              <span className="text-purple-600">Friends' calendars glow purple.</span>
            </p>
          </div>
        </motion.div>
      </main>

      
      <div className="pb-safe-bottom" />
    </div>
  );
}
