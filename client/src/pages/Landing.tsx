import { motion } from "framer-motion";
import { Users, Clock, ArrowRight, CheckCircle2, DoorOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import knockIcon from "@assets/generated_images/orange_door_opening_icon.png";

export default function Landing() {
  return (
    <div className="min-h-screen bg-background font-sans selection:bg-primary/20">
      {/* Navigation */}
      <nav className="fixed w-full z-50 glass border-b border-white/20">
        <div className="container mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 font-display font-bold text-xl tracking-tight">
            <img src={knockIcon} alt="Knock" className="w-8 h-8 rounded-lg" />
            Knock
          </div>
          <div className="flex items-center gap-4">
            <Button variant="ghost" asChild>
              <a href="/api/login">Sign In</a>
            </Button>
            <Button className="font-semibold shadow-lg shadow-primary/25" asChild>
              <a href="/api/login">Get Started</a>
            </Button>
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="relative pt-32 pb-20 md:pt-48 md:pb-32 overflow-hidden">
        {/* Background Gradients */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full max-w-7xl pointer-events-none">
          <div className="absolute top-20 right-0 w-[500px] h-[500px] bg-primary/10 rounded-full blur-3xl opacity-50 animate-pulse" />
          <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-accent/10 rounded-full blur-3xl opacity-50" />
        </div>

        <div className="container mx-auto px-6 relative z-10">
          <div className="flex flex-col md:flex-row items-center gap-12 lg:gap-20">
            {/* Text Content */}
            <div className="flex-1 text-center md:text-left">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
              >
                <h1 className="text-5xl md:text-7xl font-display font-extrabold leading-[1.1] mb-6 tracking-tight text-foreground">
                  Just <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-purple-600">
                    Knock.
                  </span>
                </h1>
                <p className="text-xl text-muted-foreground mb-8 leading-relaxed max-w-xl mx-auto md:mx-0">
                  Stop the "when are you free?" text threads. Share your availability, 
                  see friends' plans, and claim time slots effortlessly.
                </p>
                <div className="flex flex-col sm:flex-row items-center gap-4 justify-center md:justify-start">
                  <Button size="lg" className="h-14 px-8 text-lg rounded-full shadow-xl shadow-primary/20 hover:scale-105 transition-transform" asChild>
                    <a href="/api/login">
                      Join Now <ArrowRight className="ml-2 w-5 h-5" />
                    </a>
                  </Button>
                  <Button size="lg" variant="outline" className="h-14 px-8 text-lg rounded-full hover:scale-105 transition-transform" asChild>
                    <a href="/api/login">
                      Login
                    </a>
                  </Button>
                </div>
                <div className="mt-4 text-sm text-muted-foreground flex items-center gap-2 justify-center md:justify-start">
                  <CheckCircle2 className="w-4 h-4 text-green-500" /> Free forever
                </div>
              </motion.div>
            </div>

            {/* Visual Hero */}
            <div className="flex-1 w-full max-w-md md:max-w-full">
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2, duration: 0.6 }}
                className="relative"
              >
                {/* Abstract Calendar UI Card */}
                <div className="glass-card rounded-2xl p-6 relative z-20 bg-white/80">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500" />
                      <div>
                        <div className="h-2 w-24 bg-gray-200 rounded mb-1.5" />
                        <div className="h-2 w-16 bg-gray-100 rounded" />
                      </div>
                    </div>
                    <div className="h-8 w-8 rounded-full border border-dashed border-gray-300" />
                  </div>
                  
                  {/* Mock Calendar Grid */}
                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <div className="w-12 text-xs text-right text-gray-400 pt-1">9 AM</div>
                      <div className="flex-1 h-12 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center px-3 text-emerald-700 text-sm font-medium">
                        <CheckCircle2 className="w-4 h-4 mr-2" /> Available
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="w-12 text-xs text-right text-gray-400 pt-1">10 AM</div>
                      <div className="flex-1 h-24 rounded-lg bg-indigo-50 border border-indigo-100 p-3">
                        <div className="text-indigo-900 font-semibold text-sm mb-1">Coffee w/ Sarah</div>
                        <div className="flex -space-x-2">
                           <div className="w-6 h-6 rounded-full bg-blue-200 border-2 border-white" />
                           <div className="w-6 h-6 rounded-full bg-pink-200 border-2 border-white" />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Decorative Elements */}
                <div className="absolute -top-6 -right-6 w-24 h-24 bg-yellow-400 rounded-2xl -z-10 rotate-12 opacity-20" />
                <div className="absolute -bottom-6 -left-6 w-32 h-32 bg-primary rounded-full -z-10 blur-2xl opacity-20" />
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section className="py-24 bg-gray-50/50">
        <div className="container mx-auto px-6">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: <Clock className="w-6 h-6 text-primary" />,
                title: "Real-time Availability",
                desc: "Mark slots as 'Open to Hang' and let friends claim them instantly."
              },
              {
                icon: <Users className="w-6 h-6 text-accent" />,
                title: "Social Coordination",
                desc: "See who's going to events and join in with a single click."
              },
              {
                icon: <DoorOpen className="w-6 h-6 text-indigo-600" />,
                title: "Knock & Join",
                desc: "Your social life organized in one beautiful, clutter-free view."
              }
            ].map((feature, i) => (
              <div key={i} className="bg-white p-8 rounded-2xl shadow-sm border hover:shadow-md transition-shadow">
                <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center mb-4">
                  {feature.icon}
                </div>
                <h3 className="text-xl font-bold mb-2 font-display">{feature.title}</h3>
                <p className="text-muted-foreground">{feature.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
