"use client";

import {
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import BrandHeader from "./BrandHeader";
import CropHistory from "./CropHistory";
import { LockIcon, UploadIcon } from "./Icons";
import type { CropHistoryItem } from "./history";
import styles from "./Picker.module.css";

type PickerScreenProps = {
  error: string | null;
  history: CropHistoryItem[];
  isLoading: boolean;
  loadingMessage?: string;
  maxHistoryEntries: number;
  onBrowse: () => void;
  onClearHistory: () => void;
  onDeleteHistory: (id: string) => void;
  onDownloadHistory: (entry: CropHistoryItem) => void;
  onFile: (file: File) => void;
  onOpenHistory: (entry: CropHistoryItem) => void;
};

export default function PickerScreen({
  error,
  history,
  isLoading,
  loadingMessage = "Reading your image…",
  maxHistoryEntries,
  onBrowse,
  onClearHistory,
  onDeleteHistory,
  onDownloadHistory,
  onFile,
  onOpenHistory,
}: PickerScreenProps) {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepth = useRef(0);

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (isLoading) return;
    dragDepth.current += 1;
    setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current -= 1;

    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setIsDragging(false);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    dragDepth.current = 0;
    setIsDragging(false);

    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isLoading) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onBrowse();
    }
  }

  return (
    <div className={styles.page} id="top">
      <BrandHeader />

      <main className={styles.main}>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>Private avatar cropper</p>
          <h1 className={styles.title}>
            Square, circle,
            <br />
            <span>perfectly framed.</span>
          </h1>
          <p className={styles.lede}>
            Pick a photo and shape it into a clean avatar. Everything runs in
            your browser — nothing is uploaded, ever.
          </p>
        </section>

        <div className={styles.layout}>
          <section
            className={styles.panel}
            aria-labelledby="upload-panel-title"
          >
            <div className={styles.panelHead}>
              <div>
                <span className={styles.stepLabel}>01 — Source</span>
                <h2 id="upload-panel-title">Choose an image</h2>
                <p>JPG, PNG, WEBP or AVIF · up to 25 MB</p>
              </div>
            </div>

            <div
              className={`${styles.dropzone} ${
                isDragging ? styles.dropzoneActive : ""
              } ${isLoading ? styles.dropzoneLoading : ""}`}
              role="button"
              tabIndex={0}
              aria-describedby="upload-formats"
              aria-disabled={isLoading}
              onClick={isLoading ? undefined : onBrowse}
              onKeyDown={handleKeyDown}
              onDragEnter={handleDragEnter}
              onDragOver={(event) => event.preventDefault()}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className={styles.uploadBadge}>
                {isLoading ? (
                  <span className={styles.spinner} aria-hidden="true" />
                ) : (
                  <UploadIcon />
                )}
              </div>

              <div className={styles.uploadCopy}>
                <h3>
                  {isLoading
                    ? loadingMessage
                    : isDragging
                      ? "Drop it here"
                      : "Drop your photo here"}
                </h3>
                <p>
                  {isLoading
                    ? "Hang tight while the image is decoded on your device."
                    : "Click to browse, or drag a file into this box."}
                </p>
              </div>

              <span className={styles.chooseButton}>
                {isLoading ? "Working…" : "Choose image"}
              </span>

              <p id="upload-formats" className={styles.formats}>
                Maximum file size: 25 MB
              </p>
            </div>

            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </section>

          <CropHistory
            entries={history}
            maxEntries={maxHistoryEntries}
            onClear={onClearHistory}
            onDelete={onDeleteHistory}
            onDownload={onDownloadHistory}
            onOpen={onOpenHistory}
          />
        </div>
      </main>

      <footer className={styles.footer}>
        <span>
          <LockIcon />
        </span>
        <span>On-device processing</span>
        <span>No uploads</span>
        <span>No accounts</span>
      </footer>
    </div>
  );
}
