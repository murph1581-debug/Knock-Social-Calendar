import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Trash2, Calendar } from "lucide-react";

type DeleteEventDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  isRecurring: boolean;
  onDeleteThis: () => void;
  onDeleteAll: () => void;
  isProcessing?: boolean;
};

export function DeleteEventDialog({
  isOpen,
  onClose,
  isRecurring,
  onDeleteThis,
  onDeleteAll,
  isProcessing,
}: DeleteEventDialogProps) {
  const [deleteOption, setDeleteOption] = useState<"this" | "all">("this");

  // Reset to "this" when dialog opens
  useEffect(() => {
    if (isOpen) {
      setDeleteOption("this");
    }
  }, [isOpen]);

  const handleConfirm = () => {
    if (deleteOption === "all") {
      onDeleteAll();
    } else {
      onDeleteThis();
    }
  };

  if (!isRecurring) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-destructive" />
              Delete Event
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this event? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={onClose} disabled={isProcessing} data-testid="button-cancel-delete">
              Cancel
            </Button>
            <Button 
              type="button" 
              variant="destructive" 
              onClick={onDeleteThis} 
              disabled={isProcessing}
              data-testid="button-confirm-delete"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-destructive" />
            Delete Recurring Event
          </DialogTitle>
          <DialogDescription>
            This is a recurring event. What would you like to delete?
          </DialogDescription>
        </DialogHeader>

        <RadioGroup 
          value={deleteOption} 
          onValueChange={(value) => setDeleteOption(value as "this" | "all")}
          className="space-y-3"
        >
          <div className="flex items-center space-x-3 p-3 rounded-lg border hover-elevate cursor-pointer" onClick={() => setDeleteOption("this")}>
            <RadioGroupItem value="this" id="delete-this" data-testid="radio-delete-this" />
            <Label htmlFor="delete-this" className="flex-1 cursor-pointer">
              <div className="font-medium">Just this event</div>
              <div className="text-xs text-muted-foreground">Only delete this single occurrence</div>
            </Label>
          </div>
          
          <div className="flex items-center space-x-3 p-3 rounded-lg border hover-elevate cursor-pointer" onClick={() => setDeleteOption("all")}>
            <RadioGroupItem value="all" id="delete-all" data-testid="radio-delete-all" />
            <Label htmlFor="delete-all" className="flex-1 cursor-pointer">
              <div className="font-medium">This and all future events</div>
              <div className="text-xs text-muted-foreground">Delete this and all upcoming occurrences</div>
            </Label>
          </div>
        </RadioGroup>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={isProcessing} data-testid="button-cancel-delete">
            Cancel
          </Button>
          <Button 
            type="button" 
            variant="destructive" 
            onClick={handleConfirm} 
            disabled={isProcessing}
            data-testid="button-confirm-delete"
          >
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
