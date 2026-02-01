import { useState, useEffect } from 'react';
import { Bell, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePushNotifications } from '@/hooks/use-push-notifications';
import { useAuth } from '@/hooks/use-auth';
import { useToast } from '@/hooks/use-toast';

export function NotificationPermissionPrompt() {
  const { user } = useAuth();
  const { isSupported, isSubscribed, permission, subscribe } = usePushNotifications();
  const { toast } = useToast();
  const [dismissed, setDismissed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const wasDismissed = localStorage.getItem('notification-prompt-dismissed');
    if (wasDismissed) {
      setDismissed(true);
    }
  }, []);

  // Auto-dismiss when subscribed
  useEffect(() => {
    if (isSubscribed) {
      setDismissed(true);
    }
  }, [isSubscribed]);

  // Don't show if: not logged in, not supported, already subscribed, permission denied, or user dismissed
  // Note: If permission is 'granted' but not subscribed, we still show the prompt to allow re-subscribing with user gesture
  if (!user || !isSupported || isSubscribed || permission === 'denied' || dismissed) {
    return null;
  }

  const handleEnable = async () => {
    setIsLoading(true);
    try {
      const success = await subscribe();
      if (success) {
        toast({
          title: "Notifications enabled",
          description: "You'll now receive alerts when friends want to hang out.",
        });
        setDismissed(true);
      } else {
        toast({
          title: "Could not enable notifications",
          description: "Please check your browser settings and try again.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('Failed to enable notifications:', error);
      toast({
        title: "Error enabling notifications",
        description: "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem('notification-prompt-dismissed', 'true');
    setDismissed(true);
  };

  return (
    <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:w-96 bg-background border rounded-lg shadow-lg p-4 z-50" data-testid="notification-prompt">
      <button
        onClick={handleDismiss}
        className="absolute top-2 right-2 text-muted-foreground hover:text-foreground"
        data-testid="button-dismiss-notification-prompt"
      >
        <X className="h-4 w-4" />
      </button>
      
      <div className="flex items-start gap-3">
        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
          <Bell className="h-5 w-5 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-sm">
            {permission === 'granted' ? 'Reconnect Notifications' : 'Enable Notifications'}
          </h3>
          <p className="text-sm text-muted-foreground mt-1">
            {permission === 'granted' 
              ? 'Your notifications need to be reconnected. Tap to restore alerts.'
              : 'Get notified when friends want to hang out, even when you\'re not using the app.'}
          </p>
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              onClick={handleEnable}
              disabled={isLoading}
              data-testid="button-enable-notifications"
            >
              {isLoading ? 'Enabling...' : permission === 'granted' ? 'Reconnect' : 'Enable'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleDismiss}
              data-testid="button-not-now-notifications"
            >
              Not now
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
