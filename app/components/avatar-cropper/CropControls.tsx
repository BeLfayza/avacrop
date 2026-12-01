import { useState, type CSSProperties } from "react";
import {
  MAX_OUTPUT_SIZE,
  MIN_OUTPUT_SIZE,
  MIN_ZOOM,
  OUTPUT_SIZE,
  clampOutputSize,
} from "./cropMath";
import {
  ArrowIcon,
  DownloadIcon,
  ImageIcon,
  LockIcon,
  MinusIcon,
  PlusIcon,
  ReplaceIcon,
  ResetIcon,
} from "./Icons";
import type { ImageAsset } from "./types";
import styles from "./AvatarCropper.module.css";

type CropControlsProps = {
  circularPreview: boolean;
  customResolution: boolean;
  error: string | null;
  extraZoom: boolean;
  image: ImageAsset;
  isExporting: boolean;
  isLoading: boolean;
  maxZoom: number;
  moveStep: number;
  onCircularPreviewChange: (enabled: boolean) => void;
  onCustomResolutionChange: (enabled: boolean) => void;
  onDownload: () => void;
  onExtraZoomChange: (enabled: boolean) => void;
  onMoveStepChange: (step: number) => void;
  onNudge: (x: number, y: number) => void;
  onReplace: () => void;
  onReset: () => void;
  onResolutionChange: (size: number) => void;
  onZoomChange: (zoom: number) => void;
  resolution: number;
  zoom: number;
};

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function progressStyle(value: number) {
  return { "--range-progress": `${value}%` } as CSSProperties;
}

export default function CropControls({
  circularPreview,
  customResolution,
  error,
  extraZoom,
  image,
  isExporting,
  isLoading,
  maxZoom,
  moveStep,
  onCircularPreviewChange,
  onCustomResolutionChange,
  onDownload,
  onExtraZoomChange,
  onMoveStepChange,
  onNudge,
  onReplace,
  onReset,
  onResolutionChange,
  onZoomChange,
  resolution,
  zoom,
}: CropControlsProps) {
  const [resolutionDraft, setResolutionDraft] = useState(String(resolution));

  const effectiveSize = customResolution ? resolution : OUTPUT_SIZE;
  const zoomProgress = ((zoom - MIN_ZOOM) / (maxZoom - MIN_ZOOM)) * 100;
  const moveProgress = ((moveStep - 1) / 49) * 100;

  function commitResolution() {
    const parsed = Number.parseInt(resolutionDraft, 10);
    const nextSize = Number.isFinite(parsed)
      ? clampOutputSize(parsed)
      : resolution;

    onResolutionChange(nextSize);
    setResolutionDraft(String(nextSize));
  }

  return (
    <aside className={styles.controls} aria-label="Crop controls">
      <div className={styles.controlsHeader}>
        <h2>Controls</h2>
        <button className={styles.resetButton} type="button" onClick={onReset}>
          <ResetIcon />
          Reset
        </button>
      </div>

      <div className={styles.fileCard}>
        <span className={styles.fileIcon}>
          <ImageIcon />
        </span>
        <span className={styles.fileDetails}>
          <strong title={image.fileName}>{image.fileName}</strong>
          <span>
            {image.width} × {image.height} · {formatBytes(image.fileSize)}
          </span>
        </span>
        <button
          className={styles.replaceButton}
          type="button"
          onClick={onReplace}
          disabled={isLoading}
          aria-label="Choose a different image"
        >
          <ReplaceIcon />
        </button>
      </div>

      <section className={styles.controlSection} aria-labelledby="zoom-label">
        <div className={styles.controlLabel}>
          <label id="zoom-label" htmlFor="crop-zoom">Zoom</label>
          <output htmlFor="crop-zoom">{Math.round(zoom * 100)}%</output>
        </div>

        <div className={styles.sliderRow}>
          <button
            type="button"
            onClick={() => onZoomChange(zoom - 0.1)}
            disabled={zoom <= MIN_ZOOM}
            aria-label="Zoom out"
          >
            <MinusIcon />
          </button>
          <input
            id="crop-zoom"
            className={styles.slider}
            type="range"
            min={MIN_ZOOM}
            max={maxZoom}
            step="0.01"
            value={zoom}
            style={progressStyle(zoomProgress)}
            onChange={(event) => onZoomChange(Number(event.target.value))}
          />
          <button
            type="button"
            onClick={() => onZoomChange(zoom + 0.1)}
            disabled={zoom >= maxZoom}
            aria-label="Zoom in"
          >
            <PlusIcon />
          </button>
        </div>

        <div className={styles.inlineControlRow}>
          <button
            className={styles.inlineSwitch}
            type="button"
            role="switch"
            aria-checked={extraZoom}
            onClick={() => onExtraZoomChange(!extraZoom)}
          >
            <span>Extra zoom</span>
            <span
              className={`${styles.switchTrack} ${extraZoom ? styles.switchTrackOn : ""}`}
              aria-hidden="true"
            >
              <span />
            </span>
          </button>
          <span className={styles.controlValue}>
            Up to {Math.round(maxZoom * 100)}%
          </span>
        </div>
      </section>

      <section className={styles.controlSection} aria-labelledby="position-label">
        <div className={styles.controlLabel}>
          <span id="position-label">Position</span>
          <span className={styles.controlValue}>{moveStep} px / press</span>
        </div>

        <div className={styles.positionControls}>
          <div className={styles.dpad} role="group" aria-label="Move image">
            <button
              className={styles.moveUp}
              type="button"
              onClick={() => onNudge(0, -1)}
              aria-label={`Move image up ${moveStep} pixels`}
            >
              <ArrowIcon />
            </button>
            <button
              className={styles.moveLeft}
              type="button"
              onClick={() => onNudge(-1, 0)}
              aria-label={`Move image left ${moveStep} pixels`}
            >
              <ArrowIcon />
            </button>
            <span className={styles.dpadCenter} aria-hidden="true" />
            <button
              className={styles.moveRight}
              type="button"
              onClick={() => onNudge(1, 0)}
              aria-label={`Move image right ${moveStep} pixels`}
            >
              <ArrowIcon />
            </button>
            <button
              className={styles.moveDown}
              type="button"
              onClick={() => onNudge(0, 1)}
              aria-label={`Move image down ${moveStep} pixels`}
            >
              <ArrowIcon />
            </button>
          </div>

          <div className={styles.stepControl}>
            <div className={styles.stepLabel}>
              <label htmlFor="move-step">Move per press</label>
              <output htmlFor="move-step">{moveStep}px</output>
            </div>
            <input
              id="move-step"
              className={styles.slider}
              type="range"
              min="1"
              max="50"
              step="1"
              value={moveStep}
              style={progressStyle(moveProgress)}
              onChange={(event) => onMoveStepChange(Number(event.target.value))}
            />
            <div className={styles.rangeEnds} aria-hidden="true">
              <span>1px</span>
              <span>50px</span>
            </div>
          </div>
        </div>
        <p className={styles.positionHint}>
          Arrow keys use the same step size. Hold Shift for 5×.
        </p>
      </section>

      <section className={styles.controlSection} aria-labelledby="shape-label">
        <div className={styles.controlLabel}>
          <span id="shape-label">Avatar preview</span>
          <span className={styles.controlValue}>
            {circularPreview ? "Circle" : "Square"}
          </span>
        </div>

        <button
          className={styles.shapeToggle}
          type="button"
          role="switch"
          aria-checked={circularPreview}
          onClick={() => onCircularPreviewChange(!circularPreview)}
        >
          <span className={styles.squareGlyph} aria-hidden="true" />
          <span>Square</span>
          <span
            className={`${styles.switchTrack} ${circularPreview ? styles.switchTrackOn : ""}`}
            aria-hidden="true"
          >
            <span />
          </span>
          <span>Circle</span>
          <span className={styles.circleGlyph} aria-hidden="true" />
        </button>
      </section>

      <section
        className={styles.controlSection}
        aria-labelledby="resolution-label"
      >
        <div className={styles.controlLabel}>
          <span id="resolution-label">Output size</span>
          <span className={styles.controlValue}>
            {effectiveSize} × {effectiveSize}
          </span>
        </div>

        <div className={styles.inlineControlRow}>
          <button
            className={styles.inlineSwitch}
            type="button"
            role="switch"
            aria-checked={customResolution}
            onClick={() => onCustomResolutionChange(!customResolution)}
          >
            <span>Custom resolution</span>
            <span
              className={`${styles.switchTrack} ${customResolution ? styles.switchTrackOn : ""}`}
              aria-hidden="true"
            >
              <span />
            </span>
          </button>
        </div>

        {customResolution && (
          <div className={styles.resolutionRow}>
            <span className={styles.resolutionField}>
              <input
                className={styles.resolutionInput}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={resolutionDraft}
                aria-label="Output resolution in pixels"
                onChange={(event) =>
                  setResolutionDraft(event.target.value.replace(/[^0-9]/g, ""))
                }
                onBlur={commitResolution}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    commitResolution();
                  }
                }}
              />
              <span aria-hidden="true">px</span>
            </span>
            <span className={styles.resolutionHint}>
              {MIN_OUTPUT_SIZE}–{MAX_OUTPUT_SIZE} px
            </span>
          </div>
        )}
      </section>

      <div className={styles.exportSection}>
        {error && (
          <p className={styles.inlineError} role="alert">
            {error}
          </p>
        )}
        <button
          className={styles.downloadButton}
          type="button"
          onClick={onDownload}
          disabled={isExporting || isLoading}
        >
          <span>{isExporting ? "Preparing PNG…" : "Download PNG"}</span>
          <DownloadIcon />
        </button>
        <div className={styles.exportMeta}>
          <span>
            {effectiveSize} × {effectiveSize}
          </span>
          <span>Square crop</span>
        </div>
      </div>

      <div className={styles.privacyNote}>
        <LockIcon />
        <span>Processed entirely on your device</span>
      </div>
    </aside>
  );
}
