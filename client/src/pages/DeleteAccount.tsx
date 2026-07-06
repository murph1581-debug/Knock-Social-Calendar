import { useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";

export default function DeleteAccount() {
  const { user, isLoading, logout } = useAuth();
  const { toast } = useToast();
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const { authFetch } = await import("@/lib/queryClient");
      const res = await authFetch("/api/account", { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
      toast({
        title: "Account deleted",
        description: "Your account and all associated data have been permanently deleted.",
      });
      logout();
    } catch {
      toast({
        title: "Deletion failed",
        description: "Could not delete your account. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
      setIsConfirmOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-2">
          Delete Your Knock Account
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-10">
          Permanently delete your account and all associated data
        </p>

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
            What gets deleted
          </h2>
          <p className="text-gray-700 dark:text-gray-300 mb-3">
            Deleting your account is <span className="font-medium">permanent and cannot be undone</span>. When you delete your account:
          </p>
          <ul className="list-disc pl-6 space-y-2 text-gray-700 dark:text-gray-300">
            <li>All your calendar entries, events, and availability slots will be deleted.</li>
            <li>All your friendships and friend groups will be removed.</li>
            <li>Your profile, username, and photos will be erased.</li>
            <li>Your account information (name and email) will be removed from our servers.</li>
          </ul>
        </section>

        {isLoading ? (
          <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400 mb-8">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Checking your login status...</span>
          </div>
        ) : user ? (
          <section className="mb-8">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
              Delete your account now
            </h2>
            <p className="text-gray-700 dark:text-gray-300 mb-4">
              You are signed in as{" "}
              <span className="font-medium" data-testid="text-logged-in-email">
                {user.email ?? user.username ?? "your account"}
              </span>
              . You can delete your account immediately using the button below.
            </p>
            <Button
              variant="destructive"
              onClick={() => setIsConfirmOpen(true)}
              data-testid="button-open-delete-account-page"
            >
              Delete My Account
            </Button>
          </section>
        ) : (
          <section className="mb-8">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
              How to delete your account
            </h2>
            <ol className="list-decimal pl-6 space-y-2 text-gray-700 dark:text-gray-300">
              <li>
                <Link href="/" className="text-orange-500 hover:underline" data-testid="link-login">
                  Sign in to Knock
                </Link>{" "}
                with the same method you used to create your account (email, Google, or Apple).
              </li>
              <li>Return to this page (knockcalendar.com/delete-account), or open your profile in the app and tap "Delete Account".</li>
              <li>Confirm the deletion. Your account and all data are removed immediately.</li>
            </ol>
          </section>
        )}

        <section className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-3">
            Can't access your account?
          </h2>
          <p className="text-gray-700 dark:text-gray-300">
            If you are unable to sign in, email us at{" "}
            <a
              href="mailto:knockcalendarapp@gmail.com?subject=Account%20Deletion%20Request"
              className="text-orange-500 hover:underline"
              data-testid="link-support-email"
            >
              knockcalendarapp@gmail.com
            </a>{" "}
            from the email address associated with your account and request deletion. We will delete your account and all associated data within 30 days.
          </p>
        </section>

        <div className="pt-6 border-t border-gray-200 dark:border-gray-800">
          <Link href="/" className="text-orange-500 hover:underline" data-testid="link-back-home">
            &larr; Back to Knock
          </Link>
        </div>
      </div>

      <Dialog open={isConfirmOpen} onOpenChange={setIsConfirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Permanently delete your account?</DialogTitle>
            <DialogDescription>
              This action is <strong>permanent and cannot be undone.</strong> Your account and all associated data will be irreversibly removed from our servers.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 space-y-2 text-sm text-muted-foreground">
            <p>• All your calendar entries, events, and availability slots will be deleted.</p>
            <p>• All your friendships and friend groups will be removed.</p>
            <p>• Your profile, username, and photos will be erased.</p>
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setIsConfirmOpen(false)}
              data-testid="button-cancel-delete-account-page"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={isDeleting}
              data-testid="button-confirm-delete-account-page"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Deleting...
                </>
              ) : (
                "Yes, Delete My Account"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
