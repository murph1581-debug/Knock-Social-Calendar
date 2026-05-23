import { useState, useRef, useMemo, useEffect } from "react";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useItinerary } from "@/hooks/use-itinerary";
import { useUpload } from "@/hooks/use-upload";
import { useToast } from "@/hooks/use-toast";
import { PhotoViewer } from "@/components/PhotoViewer";
import { Plus, Trash2, Image as ImageIcon, Loader2, Edit2, X, Check } from "lucide-react";
import type { EventItineraryItemResponse } from "@shared/schema";

type ItineraryDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  entryId: number | null;
  eventTitle: string;
  canEdit: boolean;
};

async function compressImage(file: File, maxWidth = 1200, quality = 0.82): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) { resolve(file); return; }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) { resolve(file); return; }
          resolve(new File([blob], file.name.replace(/\.[^/.]+$/, ".jpg"), { type: "image/jpeg" }));
        },
        "image/jpeg",
        quality
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

function dismissKeyboard() {
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
}

export function ItineraryDialog({ isOpen, onClose, entryId, eventTitle, canEdit }: ItineraryDialogProps) {
  const { items, isLoading, createItem, updateItem, deleteItem } = useItinerary(entryId);
  const { uploadFile } = useUpload();
  const { toast } = useToast();
  const [newDescription, setNewDescription] = useState("");
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [photoViewerIndex, setPhotoViewerIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const editingItemIdRef = useRef<number | null>(null);
  const itemsScrollRef = useRef<HTMLDivElement>(null);
  const justOpenedRef = useRef(false);

  // Mark "just opened" for 250ms whenever the sheet opens so any stray
  // close event from the in-flight pointer/click that triggered opening
  // gets ignored.
  useEffect(() => {
    if (isOpen) {
      justOpenedRef.current = true;
      const t = setTimeout(() => { justOpenedRef.current = false; }, 250);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      if (justOpenedRef.current) return;
      onClose();
    }
  };

  const allPhotos = useMemo(
    () => items.filter((item) => item.photoUrl).map((item) => item.photoUrl as string),
    [items]
  );

  const openPhotoViewer = (photoUrl: string) => {
    const index = allPhotos.indexOf(photoUrl);
    if (index >= 0) { setPhotoViewerIndex(index); setPhotoViewerOpen(true); }
  };

  const handlePhotoUpload = async (file: File): Promise<string | null> => {
    setIsUploading(true);
    try {
      const compressed = await compressImage(file);
      const result = await uploadFile(compressed);
      if (!result) throw new Error("Upload returned null");
      return result.objectPath;
    } catch {
      toast({ title: "Upload failed", description: "Could not upload the photo. Please try again.", variant: "destructive" });
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    const url = await handlePhotoUpload(file);
    if (url) setNewPhotoUrl(url);
  };

  const handleAddItem = async () => {
    if (!newDescription && !newPhotoUrl) {
      toast({ title: "Add content", description: "Please add a photo or description.", variant: "destructive" });
      return;
    }
    // Dismiss keyboard first to prevent iOS layout freeze
    dismissKeyboard();
    try {
      await createItem.mutateAsync({ photoUrl: newPhotoUrl || undefined, description: newDescription || undefined });
      setNewDescription("");
      setNewPhotoUrl(null);
      // Scroll items list to bottom to show newly added item
      setTimeout(() => {
        if (itemsScrollRef.current) {
          itemsScrollRef.current.scrollTo({ top: itemsScrollRef.current.scrollHeight, behavior: "smooth" });
        }
      }, 150);
      toast({ title: "Added to itinerary", description: "Your item was added successfully." });
    } catch {
      toast({ title: "Failed to add", description: "Could not add the item. Please try again.", variant: "destructive" });
    }
  };

  const handleDeleteItem = async (id: number) => {
    try {
      await deleteItem.mutateAsync(id);
      toast({ title: "Removed", description: "Item removed from itinerary." });
    } catch {
      toast({ title: "Failed to remove", description: "Could not remove the item. Please try again.", variant: "destructive" });
    }
  };

  const handleStartEdit = (item: EventItineraryItemResponse) => {
    setEditingId(item.id);
    setEditDescription(item.description || "");
  };

  const handleSaveEdit = async (item: EventItineraryItemResponse) => {
    dismissKeyboard();
    try {
      await updateItem.mutateAsync({ id: item.id, description: editDescription });
      setEditingId(null);
      toast({ title: "Updated", description: "Item updated successfully." });
    } catch {
      toast({ title: "Failed to update", description: "Could not update the item. Please try again.", variant: "destructive" });
    }
  };

  const handleUpdatePhoto = async (id: number, file: File) => {
    const url = await handlePhotoUpload(file);
    if (url) {
      try {
        await updateItem.mutateAsync({ id, photoUrl: url });
        toast({ title: "Photo updated", description: "The photo was updated successfully." });
      } catch {
        toast({ title: "Failed to update", description: "Could not update the photo.", variant: "destructive" });
      }
    }
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={handleOpenChange}>
        {/*
          h-[92dvh]: covers 92% of dynamic viewport height (shrinks when keyboard opens)
          [&>button:last-child]:hidden: hides Sheet's built-in auto-rendered close button
          so only our custom header X button is visible
        */}
        <SheetContent
          side="bottom"
          className="h-[92dvh] flex flex-col p-0 rounded-t-xl [&>button:last-child]:hidden z-[70]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {/* Sticky header — single X button, always visible */}
          <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b shrink-0">
            <div>
              <SheetTitle className="text-base font-semibold leading-tight">Event Itinerary</SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground mt-0.5">{eventTitle}</SheetDescription>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-full shrink-0"
              onClick={onClose}
              data-testid="button-close-itinerary"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>

          {/* Scrollable items area */}
          <div ref={itemsScrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {isLoading && (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            )}

            {!isLoading && items.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <ImageIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p className="text-sm">No itinerary items yet.</p>
                {canEdit && <p className="text-xs mt-1">Add photos and descriptions below!</p>}
              </div>
            )}

            {items.map((item) => (
              <div key={item.id} className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border space-y-2">
                {/* Top row: avatar + username + delete (only delete stays top-right) */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Avatar className="w-5 h-5">
                      <AvatarImage src={item.creator?.profileImageUrl || undefined} />
                      <AvatarFallback className="text-[8px]">
                        {(item.creator?.firstName || item.creator?.username || "U")[0]}
                      </AvatarFallback>
                    </Avatar>
                    <span>{item.creator?.username || item.creator?.firstName || "Someone"}</span>
                  </div>
                  {canEdit && editingId !== item.id && (
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => handleDeleteItem(item.id)} disabled={deleteItem.isPending} data-testid={`button-delete-${item.id}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                {/* Photo */}
                {item.photoUrl && (
                  <div className="relative group">
                    <img
                      src={item.photoUrl}
                      alt="Itinerary item"
                      className="w-full rounded-md object-cover max-h-48 cursor-pointer hover:opacity-90 transition-opacity"
                      onClick={() => openPhotoViewer(item.photoUrl!)}
                      data-testid={`photo-thumbnail-${item.id}`}
                    />
                    {canEdit && editingId !== item.id && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity h-7 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          editingItemIdRef.current = item.id;
                          editFileInputRef.current?.click();
                        }}
                        disabled={isUploading}
                        data-testid={`button-change-photo-${item.id}`}
                      >
                        Change
                      </Button>
                    )}
                  </div>
                )}

                {/* Description / Edit textarea — pencil and save/cancel sit at the bottom right */}
                {editingId === item.id ? (
                  <div className="space-y-1">
                    <Textarea
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      className="text-sm"
                      placeholder="Description..."
                      data-testid={`textarea-edit-${item.id}`}
                    />
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingId(null)} data-testid={`button-cancel-edit-${item.id}`}>
                        <X className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-green-600" onClick={() => handleSaveEdit(item)} disabled={updateItem.isPending} data-testid={`button-save-edit-${item.id}`}>
                        <Check className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-end justify-between gap-2">
                    {item.description
                      ? <p className="text-sm text-foreground whitespace-pre-wrap flex-1">{item.description}</p>
                      : <span className="flex-1" />
                    }
                    {canEdit && (
                      <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => handleStartEdit(item)} data-testid={`button-edit-${item.id}`}>
                        <Edit2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Add form — pinned at bottom, never scrolls away */}
          {canEdit && (
            <div className="shrink-0 px-4 pb-6 pt-3 border-t space-y-3 bg-background">
              <p className="text-sm font-medium">Add to itinerary</p>

              {newPhotoUrl && (
                <div className="relative">
                  <img src={newPhotoUrl} alt="New item preview" className="w-full rounded-md object-cover max-h-32" />
                  <Button
                    variant="secondary"
                    size="icon"
                    className="absolute top-2 right-2 h-7 w-7"
                    onClick={() => setNewPhotoUrl(null)}
                    data-testid="button-remove-new-photo"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}

              <Button
                variant="outline"
                size="sm"
                className="gap-1"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                data-testid="button-add-photo"
              >
                {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                Photo
              </Button>

              <Textarea
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Add a description, notes, or details..."
                className="text-sm resize-none"
                rows={2}
                data-testid="textarea-new-description"
              />

              <Button
                onClick={handleAddItem}
                disabled={createItem.isPending || (!newDescription && !newPhotoUrl)}
                className="w-full gap-1"
                data-testid="button-add-item"
              >
                {createItem.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add to Itinerary
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* File inputs live outside the sheet to avoid iOS WebView layering issues */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,image/webp"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) await handleFileSelected(file);
        }}
      />
      <input
        ref={editFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,image/webp"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          const id = editingItemIdRef.current;
          if (file && id !== null) await handleUpdatePhoto(id, file);
        }}
      />

      <PhotoViewer
        photos={allPhotos}
        initialIndex={photoViewerIndex}
        isOpen={photoViewerOpen}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </>
  );
}
