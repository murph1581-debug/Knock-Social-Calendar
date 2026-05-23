import { useState, useRef, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useItinerary } from "@/hooks/use-itinerary";
import { useUpload } from "@/hooks/use-upload";
import { useToast } from "@/hooks/use-toast";
import { PhotoViewer } from "@/components/PhotoViewer";
import { Plus, Trash2, Image as ImageIcon, Loader2, Edit2, X, Check } from "lucide-react";
import type { EventItineraryItemResponse } from "@shared/schema";

type ItineraryContentProps = {
  entryId: number | null;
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

/**
 * Inline itinerary section — renders directly inside the parent dialog
 * (no Sheet/Dialog wrapper). This avoids all modal-stacking, z-index,
 * and pointer-event click-through issues on iOS.
 */
export function ItineraryContent({ entryId, canEdit }: ItineraryContentProps) {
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
    dismissKeyboard();
    try {
      await createItem.mutateAsync({ photoUrl: newPhotoUrl || undefined, description: newDescription || undefined });
      setNewDescription("");
      setNewPhotoUrl(null);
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
    <div className="space-y-3" data-testid="itinerary-content">
      {/* Items list */}
      <div className="space-y-3">
        {isLoading && (
          <div className="flex items-center justify-center py-4">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!isLoading && items.length === 0 && (
          <div className="text-center py-4 text-muted-foreground">
            <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No itinerary items yet.</p>
            {canEdit && <p className="text-xs mt-1">Add photos and descriptions below!</p>}
          </div>
        )}

        {items.map((item) => (
          <div key={item.id} className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border space-y-2">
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

      {/* Add form — inline at bottom of section */}
      {canEdit && (
        <div className="pt-3 border-t space-y-3">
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
            type="button"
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
            type="button"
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

      {/* File inputs */}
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
    </div>
  );
}
