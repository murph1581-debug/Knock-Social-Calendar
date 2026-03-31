import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Check, X, Loader2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";

interface ProfileSetupDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ProfileSetupDialog({ isOpen, onClose }: ProfileSetupDialogProps) {
  const { user, updateProfile, isUpdatingProfile } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [debouncedUsername, setDebouncedUsername] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUsername(username);
    }, 300);
    return () => clearTimeout(timer);
  }, [username]);

  const RESERVED_USERNAMES = ['admin', 'support', 'knock', 'api', 'help', 'system', 'null', 'undefined'];
  const isValidFormat = (
    username.length >= 3 &&
    /^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(username) &&
    !/[_-]{2}/.test(username) &&
    !RESERVED_USERNAMES.includes(username)
  );
  const isValidLength = username.length >= 3 && username.length <= 20;

  const { data: availabilityData, isLoading: isCheckingAvailability } = useQuery<{ available: boolean; username: string }>({
    queryKey: ['/api/profile/check-username', debouncedUsername],
    queryFn: async () => {
      const { authFetch } = await import("@/lib/queryClient");
      const res = await authFetch(`/api/profile/check-username?username=${encodeURIComponent(debouncedUsername)}`);
      if (!res.ok) throw new Error('Failed to check username');
      return res.json();
    },
    enabled: isValidFormat && isValidLength && debouncedUsername === username,
  });

  const isAvailable = availabilityData?.available === true;
  const showAvailability = isValidFormat && isValidLength && !isCheckingAvailability && debouncedUsername === username;

  const handleSave = () => {
    if (!isAvailable || !isValidFormat || !isValidLength) {
      toast({
        title: "Invalid username",
        description: "Please choose a valid, available username.",
        variant: "destructive"
      });
      return;
    }

    updateProfile({ username }, {
      onSuccess: () => {
        toast({
          title: "Profile created",
          description: "Welcome to Knock! Your profile is ready.",
        });
        onClose();
      },
      onError: () => {
        toast({
          title: "Error",
          description: "Failed to save username. Please try again.",
          variant: "destructive"
        });
      }
    });
  };

  const getValidationMessage = () => {
    if (username.length === 0) return null;
    if (username.length < 3) return "Username must be at least 3 characters";
    if (username.length > 20) return "Username must be at most 20 characters";
    if (/[A-Z]/.test(username)) return "Username must be lowercase only";
    if (!/^[a-z0-9_-]+$/.test(username)) return "Only letters, numbers, hyphens, and underscores allowed";
    if (/^[_-]|[_-]$/.test(username)) return "Cannot start or end with a hyphen or underscore";
    if (/[_-]{2}/.test(username)) return "Cannot contain consecutive hyphens or underscores";
    if (RESERVED_USERNAMES.includes(username)) return "That username is reserved";
    return null;
  };

  const validationMessage = getValidationMessage();

  return (
    <Dialog open={isOpen} onOpenChange={() => {}}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Create Your Profile</DialogTitle>
          <DialogDescription>
            Choose a unique username to get started. This is how your friends will find you.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="username">Username</Label>
            <div className="relative">
              <Input
                id="username"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="your-username"
                className="pr-10"
                maxLength={20}
                data-testid="input-username-setup"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2">
                {isCheckingAvailability && debouncedUsername.length >= 3 && (
                  <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                )}
                {showAvailability && isAvailable && (
                  <Check className="w-4 h-4 text-green-500" data-testid="icon-username-available" />
                )}
                {showAvailability && !isAvailable && (
                  <X className="w-4 h-4 text-red-500" data-testid="icon-username-unavailable" />
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              3–20 characters. Letters, numbers, hyphens, and underscores only.
            </p>
            {validationMessage && (
              <p className="text-xs text-destructive">{validationMessage}</p>
            )}
            {showAvailability && (
              <p className={`text-xs ${isAvailable ? 'text-green-600' : 'text-destructive'}`}>
                {isAvailable ? 'Username is available!' : 'Username is not available'}
              </p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button 
            onClick={handleSave} 
            disabled={!isAvailable || !isValidFormat || !isValidLength || isUpdatingProfile}
            data-testid="button-save-username"
          >
            {isUpdatingProfile ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Creating...
              </>
            ) : (
              "Create Profile"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
