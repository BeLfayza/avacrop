"use client";

import { useState, type CSSProperties, type Ref } from "react";
import {
  clampOutputSize,
  MAX_OUTPUT_SIZE,
  MIN_CROP_SIZE,
  MIN_OUTPUT_SIZE,
} from "./cropMath";
import {
  ArrowIcon,
  DownloadIcon,
  ImageIcon,
  MinusIcon,
  PlusIcon,
  ResetIcon,
  SlidersIcon,
} from "./Icons";
import type { CropRect, CropShape, ImageAsset } from "./types";
import styles from "./Editor.module.css";

type CropToolbarProps = {
  adjustOpen: boolean;
  crop: CropRect;
  cropToShape: boolean;
  error: string | null;
  image: ImageAsset;
  isExporting: boolean;
  isLoading: boolean;
  moveStep: number;
  onAdjustToggle: () => void;
  onCropPositionChange: (x: number, y: number) => void;
  onCropSizeChange: (size: number) => void;
  onCropToShapeChange: (enabled: boolean) => void;
  onDownload: () => void;
  onFit: () => void;
  onMoveStepChange: (step: number) => void;
  onNudge: (x: number, y: number) => void;
  onReplace: () => void;
  onReset: () => void;
  onResolutionChange: (size: number) => void;
  onShapeChange: (shape: CropShape) => void;
  panelRef: Ref<HTMLDivElement>;
  remoteOrigin: string | null;
  resolution: number;
  shape: CropShape;
};

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function progressStyle(value: number) {
  const clamped = Math.min(100, Math.max(0, value));
  return { "--range-progress": `${clamped}%` } as CSSProperties;
}

type NumberFieldProps = {
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  suffix?: string;
  value: number;
};

function NumberField({
  label,
  max,
  min,
  onChange,
  suffix,
  value,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(String(value));
  const [syncedValue, setSyncedValue] = useState(value);

  // Keep fields in sync while the crop box is dragged on the canvas.
  if (value !== syncedValue) {
    setSyncedValue(value);
    setDraft(String(value));
  }

  function commit() {
    const parsed = Number.parseInt(draft, 10);
    const next = Number.isFinite(parsed)
      ? Math.min(max, Math.max(min, parsed))
      : value;

    onChange(next);
    setDraft(String(next));
  }

  return (
    <label className={styles.numberField}>
      <span>{label}</span>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={draft}
        aria-label={`Crop ${label.toLowerCase()} in pixels`}
        onChange={(event) =>
          setDraft(event.target.value.replace(/[^0-9]/g, ""))
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
            event.currentTarget.blur();
          }
        }}
      />
      {suffix && <em>{suffix}</em>}
    </label>
  );
}

export default function CropToolbar({
  adjustOpen,
  crop,
  cropToShape,
  error,
  image,
  isExporting,
  isLoading,
  moveStep,
  onAdjustToggle,
  onCropPositionChange,
  onCropSizeChange,
  onCropToShapeChange,
  onDownload,
  onFit,
  onMoveStepChange,
  onNudge,
  onReplace,
  onReset,
  onResolutionChange,
  onShapeChange,
  panelRef,
  remoteOrigin,
  resolution,
  shape,
}: CropToolbarProps) {
  const [sizeDraft, setSizeDraft] = useState(String(resolution));
  const [syncedResolution, setSyncedResolution] = useState(resolution);
  const [cropDraft, setCropDraft] = useState(String(crop.width));
  const [syncedCropWidth, setSyncedCropWidth] = useState(crop.width);

  // Keep the editable field in sync when the resolution changes elsewhere
  // (for example when a new image is loaded). This is the render-time
  // adjustment React recommends instead of a setState-in-effect.
  if (resolution !== syncedResolution) {
    setSyncedResolution(resolution);
    setSizeDraft(String(resolution));
  }

  if (crop.width !== syncedCropWidth) {
    setSyncedCropWidth(crop.width);
    setCropDraft(String(crop.width));
  }

  const stepProgress = ((moveStep - 1) / 49) * 100;
  const maxCropSize = Math.min(image.width, image.height);
  const minCropSize = Math.min(MIN_CROP_SIZE, maxCropSize);
  const cropSizeProgress =
    maxCropSize > minCropSize
      ? ((crop.width - minCropSize) / (maxCropSize - minCropSize)) * 100
      : 100;

  function stepCropSize(delta: number) {
    onCropSizeChange(crop.width + delta);
  }

  function commitCropSize() {
    const parsed = Number.parseInt(cropDraft, 10);
    const nextSize = Number.isFinite(parsed)
      ? Math.min(maxCropSize, Math.max(minCropSize, parsed))
      : crop.width;

    onCropSizeChange(nextSize);
    setCropDraft(String(nextSize));
  }

  function commitSize() {
    const parsed = Number.parseInt(sizeDraft, 10);
    const nextSize = Number.isFinite(parsed)
      ? clampOutputSize(parsed)
      : resolution;

    onResolutionChange(nextSize);
    setSizeDraft(String(nextSize));
  }

  return (
    <div
      ref={panelRef}
      className={styles.dock}
      role="toolbar"
      aria-label="Crop tools"
    >
      <div className={styles.dockTop}>
        <div className={styles.dockTopLeft}>
          <div className={styles.fileChip}>
            <span className={styles.fileIcon}>
              <ImageIcon />
            </span>
            <span className={styles.fileMeta}>
              <span className={styles.fileName} title={image.fileName}>
                {image.fileName}
              </span>
              <span className={styles.fileSub}>
                {image.width} × {image.height} · {formatBytes(image.fileSize)}
                {remoteOrigin ? ` · via ${remoteOrigin}` : ""}
              </span>
            </span>
          </div>

          <button
            className={styles.changeButton}
            type="button"
            onClick={onReplace}
            disabled={isLoading}
            aria-label="Choose a different image"
          >
            Change Image
          </button>
        </div>

        <div className={styles.dockActions}>
          <button
            className={styles.toolButton}
            type="button"
            aria-expanded={adjustOpen}
            aria-controls={adjustOpen ? "crop-adjust-panel" : undefined}
            onClick={onAdjustToggle}
          >
            <SlidersIcon />
            <span>Adjust</span>
          </button>
          <button className={styles.toolButton} type="button" onClick={onFit}>
            Fit
          </button>
          <button
            className={`${styles.toolButton} ${styles.iconButton}`}
            type="button"
            onClick={onReset}
            aria-label="Fit image and reset crop"
            title="Reset crop"
          >
            <ResetIcon />
          </button>
        </div>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.dockMain}>
        <div className={`${styles.toolGroup} ${styles.cropSizeGroup}`}>
          <label className={styles.groupLabel} htmlFor="crop-size-range">
            Crop Size
          </label>
          <div className={styles.stepper}>
            <button
              className={styles.stepButton}
              type="button"
              onClick={() => stepCropSize(-10)}
              disabled={crop.width <= minCropSize}
              aria-label="Decrease crop size"
            >
              <MinusIcon />
            </button>
            <input
              id="crop-size-range"
              className={styles.slider}
              type="range"
              min={minCropSize}
              max={maxCropSize}
              step="1"
              value={crop.width}
              style={progressStyle(cropSizeProgress)}
              onChange={(event) => onCropSizeChange(Number(event.target.value))}
            />
            <button
              className={styles.stepButton}
              type="button"
              onClick={() => stepCropSize(10)}
              disabled={crop.width >= maxCropSize}
              aria-label="Increase crop size"
            >
              <PlusIcon />
            </button>
            <span className={styles.sizeField}>
              <input
                className={styles.sizeInput}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={cropDraft}
                aria-label={`Crop size in pixels, ${minCropSize} to ${maxCropSize}`}
                title={`${minCropSize}–${maxCropSize} px`}
                onChange={(event) =>
                  setCropDraft(event.target.value.replace(/[^0-9]/g, ""))
                }
                onBlur={commitCropSize}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitCropSize();
                    event.currentTarget.blur();
                  }
                }}
              />
              <span aria-hidden="true">px</span>
            </span>
          </div>
        </div>

        <span className={styles.divider} aria-hidden="true" />

        <div className={styles.toolGroup}>
          <span className={styles.groupLabel} id="crop-shape-label">
            Shape
          </span>
          <div
            className={styles.segmented}
            role="group"
            aria-labelledby="crop-shape-label"
          >
            <button
              type="button"
              aria-pressed={shape === "square"}
              onClick={() => onShapeChange("square")}
            >
              <span className={styles.squareGlyph} aria-hidden="true" />
              Square
            </button>
            <button
              type="button"
              aria-pressed={shape === "circle"}
              onClick={() => onShapeChange("circle")}
            >
              <span className={styles.circleGlyph} aria-hidden="true" />
              Circle
            </button>
          </div>
        </div>

        <span className={styles.divider} aria-hidden="true" />

        <div className={styles.toolGroup}>
          <label className={styles.groupLabel} htmlFor="crop-output-size">
            Output
          </label>
          <span className={styles.sizeField}>
            <input
              id="crop-output-size"
              className={styles.sizeInput}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={sizeDraft}
              aria-label={`Output size in pixels, ${MIN_OUTPUT_SIZE} to ${MAX_OUTPUT_SIZE}`}
              title={`${MIN_OUTPUT_SIZE}–${MAX_OUTPUT_SIZE} px`}
              onChange={(event) =>
                setSizeDraft(event.target.value.replace(/[^0-9]/g, ""))
              }
              onBlur={commitSize}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  commitSize();
                  event.currentTarget.blur();
                }
              }}
            />
            <span aria-hidden="true">px</span>
          </span>
        </div>

        <button
          className={styles.downloadButton}
          type="button"
          onClick={onDownload}
          disabled={isExporting || isLoading}
          aria-label="Download PNG"
        >
          <span className={styles.downloadLabel}>
            {isExporting ? "Preparing…" : "Download PNG"}
          </span>
          <DownloadIcon />
        </button>
      </div>

      {adjustOpen && (
        <div
          className={styles.adjustPanel}
          id="crop-adjust-panel"
          role="group"
          aria-label="Fine adjustment"
        >
          <div className={styles.toolGroup}>
            <span className={styles.groupLabel}>Position</span>
            <div className={styles.dpad} role="group" aria-label="Move crop">
              <button
                className={styles.moveUp}
                type="button"
                onClick={() => onNudge(0, -1)}
                aria-label={`Move crop up ${moveStep} pixels`}
              >
                <ArrowIcon />
              </button>
              <button
                className={styles.moveLeft}
                type="button"
                onClick={() => onNudge(-1, 0)}
                aria-label={`Move crop left ${moveStep} pixels`}
              >
                <ArrowIcon />
              </button>
              <span className={styles.center} aria-hidden="true" />
              <button
                className={styles.moveRight}
                type="button"
                onClick={() => onNudge(1, 0)}
                aria-label={`Move crop right ${moveStep} pixels`}
              >
                <ArrowIcon />
              </button>
              <button
                className={styles.moveDown}
                type="button"
                onClick={() => onNudge(0, 1)}
                aria-label={`Move crop down ${moveStep} pixels`}
              >
                <ArrowIcon />
              </button>
            </div>
          </div>

          <div className={styles.stepGroup}>
            <div className={styles.stepLabel}>
              <label htmlFor="crop-move-step">Nudge per press</label>
              <output htmlFor="crop-move-step">{moveStep}px</output>
            </div>
            <input
              id="crop-move-step"
              className={styles.slider}
              type="range"
              min="1"
              max="50"
              step="1"
              value={moveStep}
              style={progressStyle(stepProgress)}
              onChange={(event) => onMoveStepChange(Number(event.target.value))}
            />
          </div>

          <span className={styles.divider} aria-hidden="true" />

          <div className={styles.cropFields}>
            <span className={styles.groupLabel}>Crop</span>
            <div className={styles.numberRow}>
              <NumberField
                label="Size"
                min={minCropSize}
                max={maxCropSize}
                value={crop.width}
                suffix="px"
                onChange={onCropSizeChange}
              />
              <NumberField
                label="X"
                min={0}
                max={image.width - crop.width}
                value={crop.x}
                onChange={(x) => onCropPositionChange(x, crop.y)}
              />
              <NumberField
                label="Y"
                min={0}
                max={image.height - crop.height}
                value={crop.y}
                onChange={(y) => onCropPositionChange(crop.x, y)}
              />
            </div>
          </div>

          <label
            className={styles.switch}
            title="Make the exported PNG transparent outside the circle"
          >
            <input
              type="checkbox"
              checked={cropToShape}
              disabled={shape !== "circle"}
              onChange={(event) => onCropToShapeChange(event.target.checked)}
            />
            <span className={styles.switchTrack} aria-hidden="true">
              <span />
            </span>
            <span>Crop to shape</span>
          </label>

          <p className={styles.adjustHint}>
            WASD move · Q/E crop size · arrows nudge · drag to move/resize ·
            scroll to zoom
          </p>
        </div>
      )}
    </div>
  );
}
