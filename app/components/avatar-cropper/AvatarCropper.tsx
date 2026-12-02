"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import EditorScreen from "./EditorScreen";
import PickerScreen from "./PickerScreen";
import { clampOutputSize, OUTPUT_SIZE } from "./cropMath";
import {
  MAX_HISTORY_ENTRIES,
  clearCropHistory,
  deleteCropHistory,
  readCropHistory,
  saveCropHistory,
  type CropHistoryItem,
  type StoredCrop,
} from "./history";
import type { CropRect, ImageAsset } from "./types";
import styles from "./Picker.module.css";

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const MAX_REMOTE_URL_LENGTH = 4096;
const IMAGE_QUERY_PARAM = "image";
const SOURCE_QUERY_PARAM = "source";

const REMOTE_SOURCE_LABELS: Record<string, string> = {
  nimekdex: "NimekDex",
};

type RemoteStatus = "idle" | "loading" | "loaded" | "error";

class RemoteImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RemoteImageError";
  }
}

function parseRemoteImageUrl(rawUrl: string): URL | null {
  const value = rawUrl.trim();
  if (!value || value.length > MAX_REMOTE_URL_LENGTH) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function fileNameFromUrl(url: URL) {
  const segment = url.pathname.split("/").filter(Boolean).pop() || "";
  let name = segment;
  try {
    name = decodeURIComponent(segment);
  } catch {
    // Keep the raw path segment when it is not valid percent-encoding.
  }
  return name.slice(0, 120) || "remote-image";
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new window.Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image could not be decoded"));
    image.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Canvas export failed"));
    }, "image/png");
  });
}

export default function AvatarCropper() {
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const loadRequestRef = useRef(0);
  const [image, setImage] = useState<ImageAsset | null>(null);
  const [resolution, setResolution] = useState(OUTPUT_SIZE);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [remoteStatus, setRemoteStatus] = useState<RemoteStatus>("idle");
  const [remoteOrigin, setRemoteOrigin] = useState<string | null>(null);
  const remoteAbortRef = useRef<AbortController | null>(null);
  const [history, setHistory] = useState<CropHistoryItem[]>([]);
  const historyUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const active = new Set(history.map((item) => item.url));

    historyUrlsRef.current.forEach((url) => {
      if (!active.has(url)) URL.revokeObjectURL(url);
    });
    historyUrlsRef.current = [...active];
  }, [history]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      remoteAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const stored = await readCropHistory();
        if (cancelled) return;

        setHistory(
          stored.map((item) => ({
            ...item,
            url: URL.createObjectURL(item.blob),
          })),
        );
      } catch {
        // History is optional; the cropper keeps working without it.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const commitImage = useCallback(
    (
      element: HTMLImageElement,
      url: string,
      fileName: string,
      fileSize: number,
    ) => {
      if (objectUrlRef.current && objectUrlRef.current !== url) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = url;

      const nextImage: ImageAsset = {
        element,
        fileName,
        fileSize,
        height: element.naturalHeight,
        url,
        width: element.naturalWidth,
      };

      setImage(nextImage);
    },
    [],
  );

  const addHistoryEntry = useCallback((stored: StoredCrop) => {
    const entry: CropHistoryItem = {
      ...stored,
      url: URL.createObjectURL(stored.blob),
    };

    setHistory((current) =>
      [entry, ...current].slice(0, MAX_HISTORY_ENTRIES),
    );
  }, []);

  const closeEditor = useCallback(() => {
    loadRequestRef.current += 1;
    remoteAbortRef.current?.abort();
    remoteAbortRef.current = null;

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }

    setImage(null);
    setError(null);
    setIsLoading(false);
    setRemoteStatus("idle");
    setRemoteOrigin(null);
  }, []);

  useEffect(() => {
    if (!image) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeEditor();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [image, closeEditor]);

  useEffect(() => {
    if (!image) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [image]);

  const handleFile = useCallback(async (file: File) => {
    setError(null);
    setRemoteStatus("idle");
    setRemoteOrigin(null);
    remoteAbortRef.current?.abort();

    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      setError("That image is over 25 MB. Please choose a smaller file.");
      return;
    }

    const requestId = ++loadRequestRef.current;
    const nextUrl = URL.createObjectURL(file);
    setIsLoading(true);

    try {
      const element = await loadImage(nextUrl);

      if (requestId !== loadRequestRef.current) {
        URL.revokeObjectURL(nextUrl);
        return;
      }

      if (!element.naturalWidth || !element.naturalHeight) {
        throw new Error("Image has no dimensions");
      }

      commitImage(element, nextUrl, file.name || "Untitled image", file.size);
    } catch {
      URL.revokeObjectURL(nextUrl);
      if (requestId === loadRequestRef.current) {
        setError("This image could not be opened. Try a JPG, PNG, WEBP, or AVIF.");
      }
    } finally {
      if (requestId === loadRequestRef.current) setIsLoading(false);
    }
  }, [commitImage]);

  const loadRemoteImage = useCallback(
    async (rawUrl: string, originLabel: string | null) => {
      setError(null);

      const parsedUrl = parseRemoteImageUrl(rawUrl);
      if (!parsedUrl) {
        setRemoteStatus("error");
        setError(
          "That image link is not a valid http(s) URL. Please upload the image instead.",
        );
        return;
      }

      remoteAbortRef.current?.abort();
      const controller = new AbortController();
      remoteAbortRef.current = controller;
      const requestId = ++loadRequestRef.current;
      setRemoteStatus("loading");
      setIsLoading(true);

      try {
        // Fetch as a blob so the image is same-origin and the crop canvas stays
        // untainted. Servers without CORS headers reject this and fall through
        // to the message below instead of silently producing a broken export.
        const response = await fetch(parsedUrl.toString(), {
          mode: "cors",
          credentials: "omit",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new RemoteImageError(
            `The image link returned an error (HTTP ${response.status}). Please upload the image instead.`,
          );
        }

        const contentType = (
          response.headers.get("content-type") || ""
        ).toLowerCase();
        if (contentType && !contentType.startsWith("image/")) {
          throw new RemoteImageError(
            "That link does not point to an image file. Please upload the image instead.",
          );
        }

        const contentLength = Number(response.headers.get("content-length"));
        if (Number.isFinite(contentLength) && contentLength > MAX_FILE_SIZE) {
          throw new RemoteImageError(
            "That image is over 25 MB. Please choose a smaller image.",
          );
        }

        const blob = await response.blob();
        if (!blob.size) {
          throw new RemoteImageError(
            "That link returned an empty file. Please upload the image instead.",
          );
        }
        if (blob.size > MAX_FILE_SIZE) {
          throw new RemoteImageError(
            "That image is over 25 MB. Please choose a smaller image.",
          );
        }
        if (blob.type && !blob.type.startsWith("image/")) {
          throw new RemoteImageError(
            "That link does not point to an image file. Please upload the image instead.",
          );
        }

        const nextUrl = URL.createObjectURL(blob);
        let element: HTMLImageElement;
        try {
          element = await loadImage(nextUrl);
        } catch {
          URL.revokeObjectURL(nextUrl);
          throw new RemoteImageError(
            "This image could not be opened. Try a JPG, PNG, WEBP, or AVIF.",
          );
        }

        if (requestId !== loadRequestRef.current) {
          URL.revokeObjectURL(nextUrl);
          return;
        }

        if (!element.naturalWidth || !element.naturalHeight) {
          URL.revokeObjectURL(nextUrl);
          throw new RemoteImageError(
            "This image could not be opened. Try a JPG, PNG, WEBP, or AVIF.",
          );
        }

        commitImage(element, nextUrl, fileNameFromUrl(parsedUrl), blob.size);
        setRemoteStatus("loaded");
        setRemoteOrigin(originLabel || "the provided link");
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") {
          return;
        }
        if (requestId !== loadRequestRef.current) return;

        setRemoteStatus("error");
        setError(
          loadError instanceof RemoteImageError
            ? loadError.message
            : "This image cannot be loaded from its link because the site blocks cross-origin access (CORS). Download the image, then upload it here.",
        );
      } finally {
        if (requestId === loadRequestRef.current) setIsLoading(false);
        if (remoteAbortRef.current === controller) {
          remoteAbortRef.current = null;
        }
      }
    },
    [commitImage],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rawImage = params.get(IMAGE_QUERY_PARAM);
    if (!rawImage) return;

    const source = params.get(SOURCE_QUERY_PARAM)?.toLowerCase() || "";
    const originLabel = REMOTE_SOURCE_LABELS[source] || null;
    let cancelled = false;

    // Start after mount so the initial render has already painted the picker;
    // this also keeps the effect free of synchronous state updates.
    queueMicrotask(() => {
      if (!cancelled) void loadRemoteImage(rawImage, originLabel);
    });

    return () => {
      cancelled = true;
      remoteAbortRef.current?.abort();
    };
  }, [loadRemoteImage]);

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void handleFile(file);
  }

  function openFileDialog() {
    inputRef.current?.click();
  }

  function handleResolutionChange(size: number) {
    setResolution(clampOutputSize(size));
  }

  async function downloadCrop(crop: CropRect, circular = false) {
    if (!image) return;

    setError(null);
    setIsExporting(true);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = resolution;
      canvas.height = resolution;

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas is unavailable");

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        image.element,
        crop.x,
        crop.y,
        crop.width,
        crop.height,
        0,
        0,
        resolution,
        resolution,
      );

      if (circular) {
        context.globalCompositeOperation = "destination-in";
        context.beginPath();
        context.ellipse(
          resolution / 2,
          resolution / 2,
          resolution / 2,
          resolution / 2,
          0,
          0,
          Math.PI * 2,
        );
        context.fillStyle = "#ffffff";
        context.fill();
        context.globalCompositeOperation = "source-over";
      }

      const blob = await canvasToBlob(canvas);
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const baseName = image.fileName.replace(/\.[^.]+$/, "") || "avatar";
      const downloadName = `${baseName}-crop.png`;
      link.href = downloadUrl;
      link.download = downloadName;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 0);

      void (async () => {
        try {
          addHistoryEntry(await saveCropHistory(blob, downloadName, resolution));
        } catch {
          // Saving history is best-effort; the download already started.
        }
      })();
    } catch {
      setError("The crop could not be exported. Please try again.");
    } finally {
      setIsExporting(false);
    }
  }

  async function openHistoryEntry(entry: CropHistoryItem) {
    setError(null);
    setRemoteStatus("idle");
    setRemoteOrigin(null);
    remoteAbortRef.current?.abort();

    const requestId = ++loadRequestRef.current;
    const nextUrl = URL.createObjectURL(entry.blob);
    setIsLoading(true);

    try {
      const element = await loadImage(nextUrl);

      if (requestId !== loadRequestRef.current) {
        URL.revokeObjectURL(nextUrl);
        return;
      }

      commitImage(element, nextUrl, entry.fileName, entry.size);
    } catch {
      URL.revokeObjectURL(nextUrl);
      if (requestId === loadRequestRef.current) {
        setError("This saved crop could not be reopened. Please try again.");
      }
    } finally {
      if (requestId === loadRequestRef.current) setIsLoading(false);
    }
  }

  function downloadHistoryEntry(entry: CropHistoryItem) {
    const link = document.createElement("a");
    link.href = entry.url;
    link.download = entry.fileName;
    link.click();
  }

  function removeHistoryEntry(id: string) {
    setHistory((current) => current.filter((item) => item.id !== id));
    void deleteCropHistory(id);
  }

  function clearHistory() {
    setHistory([]);
    void clearCropHistory();
  }

  return (
    <>
      <input
        ref={inputRef}
        className={styles.hiddenInput}
        type="file"
        accept="image/*"
        aria-label="Choose image to crop"
        tabIndex={-1}
        onChange={handleInputChange}
      />

      {image ? (
        <EditorScreen
          key={image.url}
          error={error}
          image={image}
          isExporting={isExporting}
          isLoading={isLoading}
          onBack={closeEditor}
          onDownload={(crop, circular) => void downloadCrop(crop, circular)}
          onFile={(file) => void handleFile(file)}
          onReplace={openFileDialog}
          onResolutionChange={handleResolutionChange}
          remoteOrigin={remoteOrigin}
          resolution={resolution}
        />
      ) : (
        <PickerScreen
          error={error}
          history={history}
          isLoading={isLoading}
          loadingMessage={
            remoteStatus === "loading" ? "Loading image from link…" : undefined
          }
          maxHistoryEntries={MAX_HISTORY_ENTRIES}
          onBrowse={openFileDialog}
          onClearHistory={clearHistory}
          onDeleteHistory={removeHistoryEntry}
          onDownloadHistory={downloadHistoryEntry}
          onFile={(file) => void handleFile(file)}
          onOpenHistory={(entry) => void openHistoryEntry(entry)}
        />
      )}
    </>
  );
}
