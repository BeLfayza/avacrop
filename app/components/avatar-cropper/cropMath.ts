import type { ImageAsset, Point } from "./types";

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3;
export const EXTRA_MAX_ZOOM = 8;
export const OUTPUT_SIZE = 1024;
export const MIN_OUTPUT_SIZE = 64;
export const MAX_OUTPUT_SIZE = 4096;

export function getCropSize(
  image: Pick<ImageAsset, "width" | "height">,
  zoom: number,
) {
  return Math.min(image.width, image.height) / zoom;
}

export function clampCenter(
  center: Point,
  image: Pick<ImageAsset, "width" | "height">,
  zoom: number,
): Point {
  const cropSize = getCropSize(image, zoom);
  const halfCrop = cropSize / 2;

  return {
    x: Math.min(
      image.width - halfCrop,
      Math.max(halfCrop, center.x),
    ),
    y: Math.min(
      image.height - halfCrop,
      Math.max(halfCrop, center.y),
    ),
  };
}

export function clampZoom(zoom: number, maxZoom = MAX_ZOOM) {
  return Math.min(maxZoom, Math.max(MIN_ZOOM, zoom));
}

export function clampOutputSize(size: number) {
  return Math.min(MAX_OUTPUT_SIZE, Math.max(MIN_OUTPUT_SIZE, Math.round(size)));
}
