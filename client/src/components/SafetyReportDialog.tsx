import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, ShieldAlert } from "lucide-react";

interface SafetyReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SafetyReportDialog({ open, onOpenChange }: SafetyReportDialogProps) {
  const { toast } = useToast();
  const [category, setCategory] = useState<string>("child_safety");
  const [reportedUsername, setReportedUsername] = useState("");
  const [description, setDescription] = useState("");

  const submitReport = useMutation({
    mutationFn: async () => {
      await apiRequest("POST", "/api/safety-reports", {
        category,
        reportedUsername: reportedUsername.trim() || undefined,
        description: description.trim(),
      });
    },
    onSuccess: () => {
      toast({
        title: "Report submitted",
        description: "Thank you. We review all safety reports promptly and take appropriate action.",
      });
      setCategory("child_safety");
      setReportedUsername("");
      setDescription("");
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Couldn't submit report",
        description: "Please try again, or email knockcalendarapp@gmail.com directly.",
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-orange-500" />
            Report a Safety Concern
          </DialogTitle>
          <DialogDescription>
            Report content or behavior that concerns you, including anything that may harm or endanger a child. Reports are confidential.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="report-category">What are you reporting?</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id="report-category" data-testid="select-report-category">
                <SelectValue placeholder="Select a category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="child_safety">Child safety concern</SelectItem>
                <SelectItem value="harassment">Harassment or bullying</SelectItem>
                <SelectItem value="inappropriate_content">Inappropriate content</SelectItem>
                <SelectItem value="other">Something else</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="report-username">Username involved (optional)</Label>
            <Input
              id="report-username"
              placeholder="@username"
              value={reportedUsername}
              onChange={(e) => setReportedUsername(e.target.value)}
              data-testid="input-report-username"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="report-description">Describe your concern</Label>
            <Textarea
              id="report-description"
              placeholder="Tell us what happened..."
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              data-testid="input-report-description"
            />
          </div>

          <p className="text-xs text-muted-foreground">
            If a child is in immediate danger, contact local law enforcement right away. See our{" "}
            <a href="/child-safety" target="_blank" rel="noopener noreferrer" className="text-orange-500 hover:underline" data-testid="link-child-safety-standards">
              Child Safety Standards
            </a>{" "}
            for more information.
          </p>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} data-testid="button-cancel-report">
              Cancel
            </Button>
            <Button
              onClick={() => submitReport.mutate()}
              disabled={!description.trim() || submitReport.isPending}
              data-testid="button-submit-report"
            >
              {submitReport.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Submit Report
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
