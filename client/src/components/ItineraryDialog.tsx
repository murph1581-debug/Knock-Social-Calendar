import { useState, useRef, useMemo, type Dispatch, type SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useItinerary } from "@/hooks/use-itinerary";
import { useUpload } from "@/hooks/use-upload";
import { useToast } from "@/hooks/use-toast";
import { PhotoViewer } from "@/components/PhotoViewer";
import { Plus, Trash2, Image as ImageIcon, Loader2, Edit2, X, Check } from "lucide-react";
import type { EventItineraryItemResponse } from "@shared/schema";

export type DraftItineraryItem = { clientId: string; photoUrl?: string | null; description?: string | null };

type DisplayItem = {
  id: string | number;
  photoUrl?: string | null;
  description?: string | null;
  creator?: EventItineraryItemResponse["creator"] | null;
};

type ItineraryContentProps = {
  entryId: number | null;
  canEdit: boolean;
  /** Draft mode: used while creating an event that has no id yet. Items are
   *  staged locally and saved by the parent once the event is created. */
  draftItems?: DraftItineraryItem[];
  onDraftChange?: Dispatch<SetStateAction<DraftItineraryItem[]>>;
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
export function ItineraryContent({ entryId, canEdit, draftItems, onDraftChange }: ItineraryContentProps) {
  const { items, isLoading, createItem, updateItem, deleteItem } = useItinerary(entryId);
  const isDraftMode = entryId === null && !!onDraftChange;
  const drafts = draftItems ?? [];

  // Unified list the UI renders from — real server items or staged drafts.
  // Drafts use a stable clientId so edit/delete keep targeting the right item
  // even after other items are removed or reordered.
  const displayItems: DisplayItem[] = isDraftMode
    ? drafts.map((d) => ({ id: d.clientId, photoUrl: d.photoUrl, description: d.description, creator: null }))
    : items;

  // Add/remove/update route to local draft state or the server depending on mode.
  // Draft updates are functional to avoid stale-closure lost updates while a
  // photo upload is in flight.
  const addItem = async (data: { photoUrl?: string; description?: string }) => {
    if (isDraftMode) {
      onDraftChange!((prev) => [...prev, { clientId: crypto.randomUUID(), photoUrl: data.photoUrl ?? null, description: data.description ?? null }]);
    } else {
      await createItem.mutateAsync(data);
    }
  };
  const removeItem = async (id: string | number) => {
    if (isDraftMode) onDraftChange!((prev) => prev.filter((d) => d.clientId !== id));
    else await deleteItem.mutateAsync(id as number);
  };
  const updateItemFields = async (id: string | number, fields: { photoUrl?: string | null; description?: string | null }) => {
    if (isDraftMode) onDraftChange!((prev) => prev.map((d) => (d.clientId === id ? { ...d, ...fields } : d)));
    else await updateItem.mutateAsync({ id: id as number, ...fields });
  };

  const isAdding = isDraftMode ? false : createItem.isPending;
  const isDeleting = isDraftMode ? false : deleteItem.isPending;
  const isSavingEdit = isDraftMode ? false : updateItem.isPending;

  const { uploadFile } = useUpload();
  const { toast } = useToast();
  const [newDescription, setNewDescription] = useState("");
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [photoViewerIndex, setPhotoViewerIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editFileInputRef = useRef<HTMLInputElement>(null);
  const editingItemIdRef = useRef<string | number | null>(null);

  const allPhotos = useMemo(
    () => displayItems.filter((item) => item.photoUrl).map((item) => item.photoUrl as string),
    [displayItems]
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
      await addItem({ photoUrl: newPhotoUrl || undefined, description: newDescription || undefined });
      setNewDescription("");
      setNewPhotoUrl(null);
      if (!isDraftMode) toast({ title: "Added to itinerary", description: "Your item was added successfully." });
    } catch {
      toast({ title: "Failed to add", description: "Could not add the item. Please try again.", variant: "destructive" });
    }
  };

  const handleDeleteItem = async (id: string | number) => {
    try {
      await removeItem(id);
      if (!isDraftMode) toast({ title: "Removed", description: "Item removed from itinerary." });
    } catch {
      toast({ title: "Failed to remove", description: "Could not remove the item. Please try again.", variant: "destructive" });
    }
  };

  const handleStartEdit = (item: DisplayItem) => {
    setEditingId(item.id);
    setEditDescription(item.description || "");
  };

  const handleSaveEdit = async (item: DisplayItem) => {
    dismissKeyboard();
    try {
      await updateItemFields(item.id, { description: editDescription });
      setEditingId(null);
      if (!isDraftMode) toast({ title: "Updated", description: "Item updated successfully." });
    } catch {
      toast({ title: "Failed to update", description: "Could not update the item. Please try again.", variant: "destructive" });
    }
  };

  const handleUpdatePhoto = async (id: string | number, file: File) => {
    const url = await handlePhotoUpload(file);
    if (url) {
      try {
        await updateItemFields(id, { photoUrl: url });
        if (!isDraftMode) toast({ title: "Photo updated", description: "The photo was updated successfully." });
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

        {!isLoading && displayItems.length === 0 && (
          <div className="text-center py-4 text-muted-foreground">
            <ImageIcon className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p className="text-sm">No itinerary items yet.</p>
            {canEdit && <p className="text-xs mt-1">Add photos and descriptions below!</p>}
          </div>
        )}

        {displayItems.map((item) => (
          <div key={item.id} className="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg border space-y-2">
            <div className="flex items-center justify-between gap-2">
              {item.creator ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Avatar className="w-5 h-5">
                    <AvatarImage src={item.creator?.profileImageUrl || undefined} />
                    <AvatarFallback className="text-[8px]">
                      {(item.creator?.firstName || item.creator?.username || "U")[0]}
                    </AvatarFallback>
                  </Avatar>
                  <span>{item.creator?.username || item.creator?.firstName || "Someone"}</span>
                </div>
              ) : (
                <span className="flex-1" />
              )}
              {canEdit && editingId !== item.id && (
                <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => handleDeleteItem(item.id)} disabled={isDeleting} data-testid={`button-delete-${item.id}`}>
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
                  className="text-base md:text-sm"
                  placeholder="Description..."
                  data-testid={`textarea-edit-${item.id}`}
                />
                <div className="flex justify-end gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setEditingId(null)} data-testid={`button-cancel-edit-${item.id}`}>
                    <X className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-green-600" onClick={() => handleSaveEdit(item)} disabled={isSavingEdit} data-testid={`button-save-edit-${item.id}`}>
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
            className="text-base md:text-sm resize-none"
            rows={2}
            data-testid="textarea-new-description"
          />

          <Button
            type="button"
            onClick={handleAddItem}
            disabled={isAdding || (!newDescription && !newPhotoUrl)}
            className="w-full gap-1"
            data-testid="button-add-item"
          >
            {isAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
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
