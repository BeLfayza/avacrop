import type { CropRect, ImageAsset } from "./types";

/** Display scale limits: 10% to 800% of the image's natural pixel size. */
export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 8;
export const OUTPUT_SIZE = 1024;
export const MIN_OUTPUT_SIZE = 64;
export const MAX_OUTPUT_SIZE = 4096;
export const MIN_CROP_SIZE = 10;

export function clampZoom(zoom: number, maxZoom = MAX_ZOOM) {
  return Math.min(maxZoom, Math.max(MIN_ZOOM, zoom));
}

export function clampOutputSize(size: number) {
  return Math.min(MAX_OUTPUT_SIZE, Math.max(MIN_OUTPUT_SIZE, Math.round(size)));
}

export function getInitialCrop(
  image: Pick<ImageAsset, "width" | "height">,
): CropRect {
  const maxSize = Math.min(image.width, image.height);
  const minimum = Math.min(MIN_CROP_SIZE, maxSize);

  let size = Math.floor(maxSize * 0.5);
  if (size > 100) size -= size % 10;
  size = Math.max(minimum, Math.min(size, maxSize));

  return {
    x: Math.round((image.width - size) / 2),
    y: Math.round((image.height - size) / 2),
    width: size,
    height: size,
  };
}

/**
 * Keep a square crop inside the image. `width` is treated as the source of
 * truth for the square so the selector can never drift out of shape.
 */
export function clampCrop(
  crop: CropRect,
  image: Pick<ImageAsset, "width" | "height">,
): CropRect {
  const maxSize = Math.min(image.width, image.height);
  const minimum = Math.min(MIN_CROP_SIZE, maxSize);
  const size = Math.min(
    maxSize,
    Math.max(minimum, Math.round(crop.width || crop.height || minimum)),
  );

  return {
    x: Math.min(Math.max(0, Math.round(crop.x)), image.width - size),
    y: Math.min(Math.max(0, Math.round(crop.y)), image.height - size),
    width: size,
    height: size,
  };
}

export function moveCrop(
  crop: CropRect,
  image: Pick<ImageAsset, "width" | "height">,
  dx: number,
  dy: number,
): CropRect {
  return clampCrop({ ...crop, x: crop.x + dx, y: crop.y + dy }, image);
}

/** Resize the square crop around its center. */
export function resizeCrop(
  crop: CropRect,
  image: Pick<ImageAsset, "width" | "height">,
  size: number,
): CropRect {
  const next = clampCrop({ ...crop, width: size, height: size }, image);
  const x = crop.x + (crop.width - next.width) / 2;
  const y = crop.y + (crop.height - next.height) / 2;

  return clampCrop({ ...next, x, y }, image);
}

export function setCropPosition(
  crop: CropRect,
  image: Pick<ImageAsset, "width" | "height">,
  x: number,
  y: number,
): CropRect {
  return clampCrop({ ...crop, x, y }, image);
}
