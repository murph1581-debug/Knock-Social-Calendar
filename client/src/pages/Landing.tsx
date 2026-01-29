import { motion } from "framer-motion";
import { Calendar, Users, Bell, Eye, Clock, Lock, ArrowRight, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import knockIcon from "@assets/generated_images/orange_door_opening_icon.png";

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-orange-50 via-white to-purple-50 font-sans flex flex-col">
      {/* Safe area padding for iOS */}
      <div className="pt-safe-top" />
      
      {/* Main Content - Centered */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="w-full max-w-md text-center"
        >
          {/* Logo & Branding */}
          <div className="flex flex-col items-center mb-8">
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

          {/* Tagline */}
          <div className="mb-8 space-y-4">
            <p className="text-lg text-muted-foreground leading-relaxed">
              Share your availability with the friends or groups you choose, see what people are doing today, browse social calendars, host private events with RSVPs, and knock on someone's door when they're free.
            </p>
            <p className="text-sm font-medium text-foreground/80 bg-gradient-to-r from-orange-100 to-purple-100 rounded-full py-2 px-4 inline-block">
              <span className="text-primary">Your calendar glows orange.</span>
              {" "}
              <span className="text-purple-600">Friends' calendars glow purple.</span>
            </p>
          </div>

          {/* Login/Signup Buttons */}
          <div className="space-y-4 mb-10">
            <Button 
              size="lg" 
              className="w-full h-14 text-lg rounded-full shadow-xl shadow-primary/20 hover:scale-[1.02] transition-transform font-semibold"
              asChild
            >
              <a href="/api/login">
                Get Started <ArrowRight className="ml-2 w-5 h-5" />
              </a>
            </Button>
            <Button 
              size="lg" 
              variant="outline" 
              className="w-full h-14 text-lg rounded-full hover:scale-[1.02] transition-transform font-semibold border-2 border-primary/50 text-primary bg-white/80"
              asChild
            >
              <a href="/api/login">
                Log In
              </a>
            </Button>
          </div>

          {/* Feature List */}
          <div className="grid grid-cols-2 gap-3 mb-10">
            {[
              { icon: <Calendar className="w-5 h-5" />, text: "Social calendars" },
              { icon: <Clock className="w-5 h-5" />, text: "Share availability" },
              { icon: <Bell className="w-5 h-5" />, text: "Knock requests" },
              { icon: <Eye className="w-5 h-5" />, text: "Happening today" },
              { icon: <Lock className="w-5 h-5" />, text: "Private events" },
              { icon: <Users className="w-5 h-5" />, text: "RSVPs & groups" },
            ].map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.05 }}
                className="flex items-center gap-2 text-sm text-muted-foreground bg-white/60 rounded-xl py-2.5 px-3 border border-border/50"
              >
                <span className="text-primary">{feature.icon}</span>
                <span>{feature.text}</span>
              </motion.div>
            ))}
          </div>

          {/* Add to Home Screen Prompt */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="bg-white/80 backdrop-blur-sm rounded-2xl p-4 border border-border/50 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-primary" />
              </div>
              <div className="text-left">
                <p className="text-sm font-medium text-foreground">Add to Home Screen</p>
                <p className="text-xs text-muted-foreground">
                  Install Knock for the best experience
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center">
        <p className="text-xs text-muted-foreground">
          Made with Knock
        </p>
      </footer>
      
      {/* Safe area padding for iOS */}
      <div className="pb-safe-bottom" />
    </div>
  );
}
