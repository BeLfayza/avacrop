"use client";

import Image from "next/image";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import CropCanvas, { type CropCanvasHandle } from "./CropCanvas";
import CropToolbar from "./CropToolbar";
import {
  getInitialCrop,
  moveCrop,
  resizeCrop,
  setCropPosition,
} from "./cropMath";
import { BackIcon, LockIcon } from "./Icons";
import type { CropRect, CropShape, ImageAsset } from "./types";
import styles from "./Editor.module.css";

type EditorScreenProps = {
  error: string | null;
  image: ImageAsset;
  isExporting: boolean;
  isLoading: boolean;
  onBack: () => void;
  onDownload: (crop: CropRect, circular: boolean) => void;
  onFile: (file: File) => void;
  onReplace: () => void;
  onResolutionChange: (size: number) => void;
  remoteOrigin: string | null;
  resolution: number;
};

const PREVIEW_SIZES = [134, 86, 58];

export default function EditorScreen({
  error,
  image,
  isExporting,
  isLoading,
  onBack,
  onDownload,
  onFile,
  onReplace,
  onResolutionChange,
  remoteOrigin,
  resolution,
}: EditorScreenProps) {
  const canvasRef = useRef<CropCanvasHandle>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const dragDepth = useRef(0);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [shape, setShape] = useState<CropShape>("square");
  const [cropToShape, setCropToShape] = useState(false);
  const [crop, setCrop] = useState<CropRect>(() => getInitialCrop(image));
  const [moveStep, setMoveStep] = useState(5);
  const [dockHeight, setDockHeight] = useState<number | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // The image space that stays visible above the floating dock.
  const safeArea = useMemo(
    () => ({
      top: 74,
      right: 24,
      bottom: (dockHeight ?? 158) + 28,
      left: 24,
    }),
    [dockHeight],
  );

  useLayoutEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;

    const measure = () => setDockHeight(dock.getBoundingClientRect().height);
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(dock);

    return () => observer.disconnect();
  }, []);

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current += 1;
    setIsDraggingFile(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setIsDraggingFile(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDraggingFile(false);

    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  }

  function handleFit() {
    canvasRef.current?.fit();
  }

  function handleReset() {
    setCrop(getInitialCrop(image));
    canvasRef.current?.fit();
  }

  function handleNudge(x: number, y: number) {
    setCrop((current) =>
      moveCrop(current, image, x * moveStep, y * moveStep),
    );
  }

  function handleCropSize(size: number) {
    setCrop((current) => resizeCrop(current, image, size));
  }

  function handleCropPosition(x: number, y: number) {
    setCrop((current) => setCropPosition(current, image, x, y));
  }

  function handleShapeChange(next: CropShape) {
    setShape(next);
    if (next !== "circle") setCropToShape(false);
  }

  // Global crop shortcuts: WASD moves the selector, Q/E resizes it around its
  // center. Shift multiplies the step by ten. Text fields keep their keys.
  useEffect(() => {
    function isTypingTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false;
      if (target.isContentEditable) return true;
      if (
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return true;
      }
      if (target instanceof HTMLInputElement) {
        return !["range", "checkbox", "radio", "button", "submit", "reset"].includes(
          target.type,
        );
      }
      return false;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isTypingTarget(event.target)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      const step = event.shiftKey ? 10 : 1;

      if (key === "q" || key === "e") {
        event.preventDefault();
        setCrop((current) =>
          resizeCrop(
            current,
            image,
            current.width + (key === "e" ? step : -step),
          ),
        );
        return;
      }

      const direction = {
        a: { x: -1, y: 0 },
        d: { x: 1, y: 0 },
        s: { x: 0, y: 1 },
        w: { x: 0, y: -1 },
      }[key];

      if (direction) {
        event.preventDefault();
        setCrop((current) =>
          moveCrop(
            current,
            image,
            direction.x * step,
            direction.y * step,
          ),
        );
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [image]);

  return (
    <div
      className={styles.editor}
      onDragEnter={handleDragEnter}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className={styles.backdrop} aria-hidden="true" />

      <CropCanvas
        ref={canvasRef}
        crop={crop}
        image={image}
        onCropChange={setCrop}
        ready={dockHeight !== null}
        safeArea={safeArea}
        shape={shape}
      />

      <div className={styles.topBar}>
        <button
          className={styles.backButton}
          type="button"
          onClick={onBack}
          aria-label="Back to image picker"
        >
          <BackIcon />
          <span>Back</span>
        </button>

        <div className={styles.topChips}>
          {remoteOrigin && (
            <span className={`${styles.chip} ${styles.chipOrigin}`}>
              <span className={styles.dot} aria-hidden="true" />
              via {remoteOrigin}
            </span>
          )}
          <span className={styles.chip}>
            <LockIcon />
            Local only
          </span>
        </div>
      </div>

      <div className={styles.previewBox} aria-hidden="true">
        {PREVIEW_SIZES.map((size) => {
          const scale = size / crop.width;

          return (
            <span
              key={size}
              className={styles.previewItem}
              data-shape={shape}
              style={{ width: size, height: size }}
            >
              <Image
                src={image.url}
                alt=""
                width={image.width}
                height={image.height}
                draggable={false}
                unoptimized
                style={{
                  width: image.width * scale,
                  height: image.height * scale,
                  left: -crop.x * scale,
                  top: -crop.y * scale,
                }}
              />
            </span>
          );
        })}
      </div>

      <CropToolbar
        adjustOpen={adjustOpen}
        crop={crop}
        cropToShape={cropToShape}
        error={error}
        image={image}
        isExporting={isExporting}
        isLoading={isLoading}
        moveStep={moveStep}
        onAdjustToggle={() => setAdjustOpen((open) => !open)}
        onCropPositionChange={handleCropPosition}
        onCropSizeChange={handleCropSize}
        onCropToShapeChange={setCropToShape}
        onDownload={() => onDownload(crop, cropToShape && shape === "circle")}
        onFit={handleFit}
        onMoveStepChange={setMoveStep}
        onNudge={handleNudge}
        onReplace={onReplace}
        onReset={handleReset}
        onResolutionChange={onResolutionChange}
        onShapeChange={handleShapeChange}
        panelRef={dockRef}
        remoteOrigin={remoteOrigin}
        resolution={resolution}
        shape={shape}
      />

      {isDraggingFile && (
        <div className={styles.dropOverlay} aria-hidden="true">
          <span>Drop to replace image</span>
        </div>
      )}

      {isLoading && (
        <div className={styles.loadingOverlay} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          Reading image…
        </div>
      )}
    </div>
  );
}
