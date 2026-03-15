import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Mail, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import knockIcon from "@assets/generated_images/orange_door_opening_icon.png";
import { useQueryClient } from "@tanstack/react-query";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          renderButton: (element: HTMLElement, config: any) => void;
          prompt: (callback?: (notification: any) => void) => void;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = "370005939818-afv7j4fh3hc6rv10u1fpgofq88nvtgb1.apps.googleusercontent.com";

function isIOSSafari(): boolean {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS|Chrome/.test(ua);
  return isIOS && isSafari;
}

function isWebView(): boolean {
  if (typeof window !== "undefined" && (window as any).ReactNativeWebView) return true;
  const ua = navigator.userAgent;
  if (/\bwv\b/i.test(ua) || /WebView/i.test(ua)) return true;
  if (/iPhone|iPad|iPod/.test(ua) && !/Safari/.test(ua)) return true;
  return false;
}

type AuthStep = "initial" | "email" | "otp";

function GoogleSignInButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const renderedWidthRef = useRef<number>(0);

  useEffect(() => {
    const render = () => {
      if (window.google?.accounts?.id && containerRef.current) {
        const width = containerRef.current.offsetWidth;
        if (width < 10) return;
        if (width === renderedWidthRef.current) return;
        renderedWidthRef.current = width;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (response: { credential: string }) => onCredential(response.credential),
        });
        window.google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          shape: "pill",
          size: "large",
          width: width,
          text: "continue_with",
          theme: "outline",
        });
        setReady(true);
      }
    };

    const interval = setInterval(() => {
      if (window.google?.accounts?.id && containerRef.current && containerRef.current.offsetWidth > 10) {
        render();
        clearInterval(interval);
      }
    }, 100);

    let resizeObserver: ResizeObserver | null = null;
    if (containerRef.current) {
      resizeObserver = new ResizeObserver(() => render());
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      clearInterval(interval);
      resizeObserver?.disconnect();
    };
  }, [onCredential]);

  return (
    <div data-testid="button-google-signin" className="w-full">
      <div
        ref={containerRef}
        className="w-full flex items-center justify-center [&>div]:!w-full [&_iframe]:!w-full"
        style={{ minHeight: 44 }}
      />
      {!ready && (
        <Button
          type="button"
          size="lg"
          variant="outline"
          className="w-full h-14 text-lg rounded-full border-2 border-orange-200 bg-white text-gray-400 cursor-wait"
          disabled
        >
          <Loader2 className="w-5 h-5 animate-spin mr-3" />
          Loading Google...
        </Button>
      )}
    </div>
  );
}

export default function Landing() {
  const [step, setStep] = useState<AuthStep>("initial");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const queryClient = useQueryClient();
  const [useServerOAuth, setUseServerOAuth] = useState(false);
  const [inWebView, setInWebView] = useState(false);

  useEffect(() => {
    const wv = isWebView();
    setInWebView(wv);
    const registeredOrigins = ["knockcalendar.com", "social-sync-knock-murph1581.replit.app"];
    const onRegisteredOrigin = registeredOrigins.some(o => window.location.hostname.endsWith(o));
    setUseServerOAuth(wv || isIOSSafari() || !onRegisteredOrigin);
  }, []);

  function getGoogleInitUrl(): string {
    if (inWebView) {
      return "https://knockcalendar.com/auth/google-mobile-init";
    }
    const registeredOrigins = ["knockcalendar.com", "social-sync-knock-murph1581.replit.app"];
    const onRegisteredOrigin = registeredOrigins.some(o => window.location.hostname.endsWith(o));
    if (onRegisteredOrigin) {
      return "/auth/google-mobile-init?platform=web";
    }
    // On unregistered domains (worf.replit.dev etc.), navigate to the registered domain first
    // so Google sees a trusted Referer header instead of the unregistered domain.
    return "https://social-sync-knock-murph1581.replit.app/auth/google-mobile-init?platform=web";
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (token) {
      localStorage.setItem("mobile_jwt", token);
      window.history.replaceState({}, "", "/");
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    }
  }, [queryClient]);

  const handleGoogleCredential = useCallback(async (credential: string) => {
    setIsGoogleLoading(true);
    setError("");
    try {
      const res = await fetch("/auth/google-mobile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: credential }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Google sign-in failed");
        return;
      }
      localStorage.setItem("mobile_jwt", data.token);
      await queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
    } catch {
      setError("Something went wrong with Google sign-in.");
    } finally {
      setIsGoogleLoading(false);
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
              {useServerOAuth ? (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-orange-200 bg-white"
                  onClick={() => { window.location.href = getGoogleInitUrl(); }}
                  data-testid="button-google-signin-ios"
                >
                  <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5 mr-3" />
                  Continue with Google
                </Button>
              ) : (
                <GoogleSignInButton onCredential={handleGoogleCredential} />
              )}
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
              {useServerOAuth ? (
                <Button
                  type="button"
                  size="lg"
                  variant="outline"
                  className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-orange-200 bg-white"
                  onClick={() => { window.location.href = getGoogleInitUrl(); }}
                  data-testid="button-google-signin-ios-email"
                >
                  <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5 mr-3" />
                  Continue with Google
                </Button>
              ) : (
                <GoogleSignInButton onCredential={handleGoogleCredential} />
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

      <footer className="py-6 text-center">
        <p className="text-xs text-muted-foreground">
          Made with Knock
        </p>
      </footer>
      
      <div className="pb-safe-bottom" />
    </div>
  );
}
