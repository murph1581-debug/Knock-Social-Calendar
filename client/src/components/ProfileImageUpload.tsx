import { useState, useRef, useCallback } from "react";
import ReactCrop, { Crop, PixelCrop, centerCrop, makeAspectCrop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Camera, ImageIcon, Loader2, Upload } from "lucide-react";
import { useUpload } from "@/hooks/use-upload";

interface ProfileImageUploadProps {
  currentImageUrl?: string;
  onImageUploaded: (url: string) => void;
}

function centerAspectCrop(mediaWidth: number, mediaHeight: number, aspect: number) {
  return centerCrop(
    makeAspectCrop({ unit: "%", width: 90 }, aspect, mediaWidth, mediaHeight),
    mediaWidth,
    mediaHeight
  );
}

const MAX_PROFILE_PX = 600;

export function ProfileImageUpload({ currentImageUrl, onImageUploaded }: ProfileImageUploadProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isCropDialogOpen, setIsCropDialogOpen] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const { uploadFile, isUploading } = useUpload({
    onSuccess: (response) => {
      onImageUploaded(response.objectPath);
      handleCancel();
    },
  });

  const revokeObjectUrl = () => {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      setObjectUrl(null);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    revokeObjectUrl();
    const url = URL.createObjectURL(file);
    setObjectUrl(url);
    setImageSrc(url);
    setIsCropDialogOpen(true);
  };

  const onImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    setCrop(centerAspectCrop(width, height, 1));
  }, []);

  const getCroppedImg = async (): Promise<Blob | null> => {
    if (!imgRef.current || !completedCrop) return null;

    const image = imgRef.current;
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    const srcWidth = completedCrop.width * scaleX;
    const srcHeight = completedCrop.height * scaleY;

    const outSize = Math.min(MAX_PROFILE_PX, Math.max(srcWidth, srcHeight));
    const aspect = srcWidth / srcHeight;
    const outWidth = aspect >= 1 ? outSize : Math.round(outSize * aspect);
    const outHeight = aspect >= 1 ? Math.round(outSize / aspect) : outSize;

    const canvas = document.createElement("canvas");
    canvas.width = outWidth;
    canvas.height = outHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      srcWidth,
      srcHeight,
      0,
      0,
      outWidth,
      outHeight
    );

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.88);
    });
  };

  const handleUpload = async () => {
    const croppedBlob = await getCroppedImg();
    if (!croppedBlob) return;
    const file = new File([croppedBlob], "profile.jpg", { type: "image/jpeg" });
    await uploadFile(file);
  };

  const handleCancel = () => {
    setIsCropDialogOpen(false);
    setImageSrc(null);
    setCrop(undefined);
    setCompletedCrop(undefined);
    revokeObjectUrl();
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,image/webp"
        className="hidden"
        onChange={handleFileSelect}
        data-testid="input-file-gallery"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/heic,image/heif,image/webp"
        capture="user"
        className="hidden"
        onChange={handleFileSelect}
        data-testid="input-file-camera"
      />

      <div className="flex gap-2 justify-center" data-testid="profile-upload-buttons">
        <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()} data-testid="button-upload-gallery">
          <ImageIcon className="w-4 h-4 mr-2" />
          Gallery
        </Button>
        <Button type="button" variant="outline" onClick={() => cameraInputRef.current?.click()} data-testid="button-upload-camera">
          <Camera className="w-4 h-4 mr-2" />
          Camera
        </Button>
      </div>

      <Dialog open={isCropDialogOpen} onOpenChange={(open) => { if (!open) handleCancel(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Crop Your Photo</DialogTitle>
            <DialogDescription>Adjust the crop area to frame your profile picture.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-center py-4">
            {imageSrc && (
              <ReactCrop
                crop={crop}
                onChange={(_, percentCrop) => setCrop(percentCrop)}
                onComplete={(c) => setCompletedCrop(c)}
                aspect={1}
                circularCrop
              >
                <img
                  ref={imgRef}
                  src={imageSrc}
                  alt="Crop preview"
                  onLoad={onImageLoad}
                  style={{ maxHeight: "400px", maxWidth: "100%" }}
                />
              </ReactCrop>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCancel} data-testid="button-crop-cancel">
              Cancel
            </Button>
            <Button onClick={handleUpload} disabled={isUploading || !completedCrop} data-testid="button-crop-save">
              {isUploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4 mr-2" />
                  Save Photo
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
