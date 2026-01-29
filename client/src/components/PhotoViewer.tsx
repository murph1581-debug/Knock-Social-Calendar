import { useState, useRef, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, PanInfo } from "framer-motion";
import { X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

type PhotoViewerProps = {
  photos: string[];
  initialIndex: number;
  isOpen: boolean;
  onClose: () => void;
};

export function PhotoViewer({ photos, initialIndex, isOpen, onClose }: PhotoViewerProps) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const isDragging = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(initialIndex);
      setScale(1);
      setPosition({ x: 0, y: 0 });
    }
  }, [isOpen, initialIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goToPrevious();
      if (e.key === "ArrowRight") goToNext();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, currentIndex, photos.length]);

  const goToPrevious = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
      setScale(1);
      setPosition({ x: 0, y: 0 });
    }
  }, [currentIndex]);

  const goToNext = useCallback(() => {
    if (currentIndex < photos.length - 1) {
      setCurrentIndex(currentIndex + 1);
      setScale(1);
      setPosition({ x: 0, y: 0 });
    }
  }, [currentIndex, photos.length]);

  const handleZoomIn = () => {
    setScale((prev) => Math.min(prev + 0.5, 4));
  };

  const handleZoomOut = () => {
    setScale((prev) => {
      const newScale = Math.max(prev - 0.5, 1);
      if (newScale === 1) setPosition({ x: 0, y: 0 });
      return newScale;
    });
  };

  const handleDoubleTap = () => {
    if (scale > 1) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
    } else {
      setScale(2);
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (scale > 1) {
      return;
    }

    const threshold = 50;
    const velocity = 300;

    if (info.offset.x > threshold || info.velocity.x > velocity) {
      goToPrevious();
    } else if (info.offset.x < -threshold || info.velocity.x < -velocity) {
      goToNext();
    }
  };

  const handlePan = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (scale > 1) {
      setPosition((prev) => ({
        x: prev.x + info.delta.x,
        y: prev.y + info.delta.y,
      }));
    }
  };

  if (!isOpen || photos.length === 0) return null;

  return createPortal(
    <AnimatePresence>
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        data-testid="photo-viewer-overlay"
      >
        <div 
          className="absolute top-4 left-4 right-4 flex items-center justify-between z-20 pointer-events-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="text-white/80 text-sm">
            {photos.length > 1 && `${currentIndex + 1} / ${photos.length}`}
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/20 h-10 w-10"
              onClick={(e) => {
                e.stopPropagation();
                handleZoomOut();
              }}
              disabled={scale <= 1}
              data-testid="button-zoom-out"
            >
              <ZoomOut className="h-6 w-6" />
            </Button>
            <span className="text-white/80 text-sm min-w-[3rem] text-center">
              {Math.round(scale * 100)}%
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/20 h-10 w-10"
              onClick={(e) => {
                e.stopPropagation();
                handleZoomIn();
              }}
              disabled={scale >= 4}
              data-testid="button-zoom-in"
            >
              <ZoomIn className="h-6 w-6" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-white bg-white/10 hover:bg-white/30 ml-4 h-12 w-12 rounded-full"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              data-testid="button-close-viewer"
            >
              <X className="h-8 w-8" />
            </Button>
          </div>
        </div>

        {photos.length > 1 && currentIndex > 0 && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 text-white bg-black/50 hover:bg-black/70 border-2 border-white/50 z-20 h-12 w-12 sm:h-14 sm:w-14 rounded-full pointer-events-auto shadow-lg"
            onClick={(e) => {
              e.stopPropagation();
              goToPrevious();
            }}
            data-testid="button-previous-photo"
          >
            <ChevronLeft className="h-8 w-8 sm:h-10 sm:w-10" />
          </Button>
        )}

        {photos.length > 1 && currentIndex < photos.length - 1 && (
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 text-white bg-black/50 hover:bg-black/70 border-2 border-white/50 z-20 h-12 w-12 sm:h-14 sm:w-14 rounded-full pointer-events-auto shadow-lg"
            onClick={(e) => {
              e.stopPropagation();
              goToNext();
            }}
            data-testid="button-next-photo"
          >
            <ChevronRight className="h-8 w-8 sm:h-10 sm:w-10" />
          </Button>
        )}

        <motion.div
          className="absolute inset-0 flex items-center justify-center overflow-hidden z-10"
          style={{ touchAction: scale === 1 ? "pan-y" : "none" }}
          drag={scale === 1 ? "x" : true}
          dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
          dragElastic={0.5}
          onDragEnd={handleDragEnd}
          onPan={scale > 1 ? handlePan : undefined}
        >
          <motion.img
            key={currentIndex}
            src={photos[currentIndex]}
            alt={`Photo ${currentIndex + 1}`}
            className="max-w-full max-h-full object-contain select-none pointer-events-none"
            style={{
              scale,
              x: position.x,
              y: position.y,
            }}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.2 }}
            draggable={false}
            data-testid={`photo-image-${currentIndex}`}
          />
        </motion.div>

        {photos.length > 1 && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2">
            {photos.map((_, index) => (
              <button
                key={index}
                className={`w-2 h-2 rounded-full transition-colors ${
                  index === currentIndex ? "bg-white" : "bg-white/40"
                }`}
                onClick={() => {
                  setCurrentIndex(index);
                  setScale(1);
                  setPosition({ x: 0, y: 0 });
                }}
                data-testid={`dot-indicator-${index}`}
              />
            ))}
          </div>
        )}
      </motion.div>
    </AnimatePresence>,
    document.body
  );
}
