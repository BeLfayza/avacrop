export type Point = {
  x: number;
  y: number;
};

export type CropRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type CropShape = "square" | "circle";

export type ImageAsset = {
  element: HTMLImageElement;
  fileName: string;
  fileSize: number;
  height: number;
  url: string;
  width: number;
};
