import { useState, useRef, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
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

export function ItineraryDialog({ isOpen, onClose, entryId, eventTitle, canEdit }: ItineraryDialogProps) {
  const { items, isLoading, createItem, updateItem, deleteItem } = useItinerary(entryId);
  const { uploadFile, isUploading: uploadIsUploading } = useUpload();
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

  const allPhotos = useMemo(() => {
    return items.filter((item) => item.photoUrl).map((item) => item.photoUrl as string);
  }, [items]);

  const openPhotoViewer = (photoUrl: string) => {
    const index = allPhotos.indexOf(photoUrl);
    if (index >= 0) {
      setPhotoViewerIndex(index);
      setPhotoViewerOpen(true);
    }
  };

  const handlePhotoUpload = async (file: File, isEdit?: boolean) => {
    setIsUploading(true);
    try {
      const result = await uploadFile(file);
      
      if (!result) throw new Error('Failed to upload photo');
      
      if (isEdit) {
        return result.objectPath;
      } else {
        setNewPhotoUrl(result.objectPath);
      }
    } catch (error) {
      toast({
        title: "Upload failed",
        description: "Could not upload the photo. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
    return null;
  };

  const handleAddItem = async () => {
    if (!newDescription && !newPhotoUrl) {
      toast({
        title: "Add content",
        description: "Please add a photo or description.",
        variant: "destructive",
      });
      return;
    }

    try {
      await createItem.mutateAsync({
        photoUrl: newPhotoUrl || undefined,
        description: newDescription || undefined,
      });
      setNewDescription("");
      setNewPhotoUrl(null);
      toast({
        title: "Added to itinerary",
        description: "Your item was added successfully.",
      });
    } catch (error) {
      toast({
        title: "Failed to add",
        description: "Could not add the item. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleDeleteItem = async (id: number) => {
    try {
      await deleteItem.mutateAsync(id);
      toast({
        title: "Removed",
        description: "Item removed from itinerary.",
      });
    } catch (error) {
      toast({
        title: "Failed to remove",
        description: "Could not remove the item. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleStartEdit = (item: EventItineraryItemResponse) => {
    setEditingId(item.id);
    setEditDescription(item.description || "");
  };

  const handleSaveEdit = async (item: EventItineraryItemResponse) => {
    try {
      await updateItem.mutateAsync({
        id: item.id,
        description: editDescription,
      });
      setEditingId(null);
      toast({
        title: "Updated",
        description: "Item updated successfully.",
      });
    } catch (error) {
      toast({
        title: "Failed to update",
        description: "Could not update the item. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleUpdatePhoto = async (id: number, file: File) => {
    setIsUploading(true);
    try {
      const url = await handlePhotoUpload(file, true);
      if (url) {
        await updateItem.mutateAsync({ id, photoUrl: url });
        toast({
          title: "Photo updated",
          description: "The photo was updated successfully.",
        });
      }
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent 
        className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Event Itinerary</DialogTitle>
          <DialogDescription>{eventTitle}</DialogDescription>
        </DialogHeader>

        <ScrollArea className="max-h-[50vh]">
          <div className="space-y-4 pr-2">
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
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Avatar className="w-5 h-5">
                      <AvatarImage src={item.creator?.profileImageUrl || undefined} />
                      <AvatarFallback className="text-[8px]">
                        {(item.creator?.firstName || item.creator?.username || "U")[0]}
                      </AvatarFallback>
                    </Avatar>
                    <span>{item.creator?.username || item.creator?.firstName || "Someone"}</span>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      {editingId === item.id ? (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => setEditingId(null)}
                            data-testid={`button-cancel-edit-${item.id}`}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-green-600"
                            onClick={() => handleSaveEdit(item)}
                            disabled={updateItem.isPending}
                            data-testid={`button-save-edit-${item.id}`}
                          >
                            <Check className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => handleStartEdit(item)}
                            data-testid={`button-edit-${item.id}`}
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground"
                            onClick={() => handleDeleteItem(item.id)}
                            disabled={deleteItem.isPending}
                            data-testid={`button-delete-${item.id}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      )}
                    </div>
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
                    {canEdit && (
                      <Button
                        variant="secondary"
                        size="sm"
                        className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity h-7 text-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          editFileInputRef.current?.click();
                        }}
                        disabled={isUploading}
                        data-testid={`button-change-photo-${item.id}`}
                      >
                        Change
                      </Button>
                    )}
                    <input
                      ref={editFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUpdatePhoto(item.id, file);
                        e.target.value = '';
                      }}
                    />
                  </div>
                )}

                {editingId === item.id ? (
                  <Textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="text-sm"
                    placeholder="Description..."
                    data-testid={`textarea-edit-${item.id}`}
                  />
                ) : (
                  item.description && (
                    <p className="text-sm text-foreground whitespace-pre-wrap">{item.description}</p>
                  )
                )}
              </div>
            ))}
          </div>
        </ScrollArea>

        {canEdit && (
          <div className="space-y-3 pt-3 border-t">
            <p className="text-sm font-medium">Add to itinerary</p>
            
            {newPhotoUrl && (
              <div className="relative">
                <img
                  src={newPhotoUrl}
                  alt="New item preview"
                  className="w-full rounded-md object-cover max-h-32"
                />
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

            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                data-testid="button-add-photo"
              >
                {isUploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImageIcon className="h-4 w-4" />
                )}
                Photo
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handlePhotoUpload(file);
                  e.target.value = '';
                }}
              />
            </div>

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
              {createItem.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add to Itinerary
            </Button>
          </div>
        )}
      </DialogContent>

      <PhotoViewer
        photos={allPhotos}
        initialIndex={photoViewerIndex}
        isOpen={photoViewerOpen}
        onClose={() => setPhotoViewerOpen(false)}
      />
    </Dialog>
  );
}
