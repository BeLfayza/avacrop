"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  MIN_CROP_SIZE,
  clampCrop,
  clampZoom,
  moveCrop,
  resizeCrop,
} from "./cropMath";
import type { CropRect, CropShape, ImageAsset } from "./types";
import styles from "./Editor.module.css";

export type SafeArea = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type CropCanvasHandle = {
  fit: () => void;
};

type View = {
  scale: number;
  x: number;
  y: number;
};

type CropCanvasProps = {
  crop: CropRect;
  image: ImageAsset;
  onCropChange: (crop: CropRect) => void;
  ready: boolean;
  safeArea: SafeArea;
  shape: CropShape;
};

type DragMode = "pan" | "move" | "resize";

type DragState = {
  fromLeft: boolean;
  fromTop: boolean;
  mode: DragMode;
  pointerId: number;
  startCrop: CropRect;
  startView: View;
  startX: number;
  startY: number;
};

type PinchState = {
  distance: number;
  midX: number;
  midY: number;
  scale: number;
  view: View;
};

function pointerDistance(
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isPointInRect(
  x: number,
  y: number,
  rect: { x: number; y: number; width: number; height: number },
) {
  return (
    x >= rect.x &&
    x <= rect.x + rect.width &&
    y >= rect.y &&
    y <= rect.y + rect.height
  );
}

const CropCanvas = forwardRef<CropCanvasHandle, CropCanvasProps>(
  function CropCanvas({ crop, image, onCropChange, ready, safeArea, shape }, ref) {
    const stageRef = useRef<HTMLDivElement>(null);
    const imageCanvasRef = useRef<HTMLCanvasElement>(null);
    const overlayRef = useRef<HTMLCanvasElement>(null);
    const viewRef = useRef<View | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const pinchRef = useRef<PinchState | null>(null);
    const pointersRef = useRef(new Map<number, { x: number; y: number }>());
    const interactedRef = useRef(false);
    const fittedRef = useRef(false);
    const lastSizeRef = useRef<{ height: number; width: number } | null>(null);

    const [view, setViewState] = useState<View | null>(null);
    const [layout, setLayout] = useState({ width: 0, height: 0 });

    const setView = useCallback((next: View) => {
      viewRef.current = next;
      setViewState(next);
    }, []);

    const fit = useCallback(() => {
      const stage = stageRef.current;
      if (!stage) return;

      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const availableWidth = Math.max(
        32,
        width - safeArea.left - safeArea.right,
      );
      const availableHeight = Math.max(
        32,
        height - safeArea.top - safeArea.bottom,
      );
      const scale = clampZoom(
        Math.min(availableWidth / image.width, availableHeight / image.height),
      );

      const next = {
        scale,
        x: safeArea.left + (availableWidth - image.width * scale) / 2,
        y: safeArea.top + (availableHeight - image.height * scale) / 2,
      };

      setView(next);
      interactedRef.current = false;
    }, [image.height, image.width, safeArea, setView]);

    useImperativeHandle(ref, () => ({ fit }), [fit]);

    // Track the stage size so fit() and the overlay canvas stay accurate.
    useLayoutEffect(() => {
      const stage = stageRef.current;
      if (!stage) return;

      const update = () =>
        setLayout({ width: stage.clientWidth, height: stage.clientHeight });

      update();
      const observer = new ResizeObserver(update);
      observer.observe(stage);

      return () => observer.disconnect();
    }, []);

    // Fit once the dock has been measured, then only react to real viewport
    // resizes. Opening the Adjust panel changes the dock height, but must not
    // move the image around.
    useLayoutEffect(() => {
      if (!ready || !layout.width || !layout.height) return;

      const last = lastSizeRef.current;
      lastSizeRef.current = { height: layout.height, width: layout.width };
      const sizeChanged =
        !last || last.width !== layout.width || last.height !== layout.height;

      if (!fittedRef.current) {
        fittedRef.current = true;
        fit();
        return;
      }

      if (!sizeChanged) return;

      if (!interactedRef.current) {
        fit();
        return;
      }

      const current = viewRef.current;
      if (!current || !last) return;

      // Keep the image where it was relative to the window center.
      setView({
        ...current,
        x: current.x + (layout.width - last.width) / 2,
        y: current.y + (layout.height - last.height) / 2,
      });
    }, [fit, layout, ready, setView]);

    // Draw the source image once into its own canvas. It is moved and scaled
    // with CSS, so panning never re-draws the full-resolution bitmap.
    useLayoutEffect(() => {
      const canvas = imageCanvasRef.current;
      if (!canvas) return;

      const maxDimension = 4096;
      const ratio = Math.min(
        1,
        maxDimension / Math.max(image.width, image.height),
      );
      const width = Math.max(1, Math.round(image.width * ratio));
      const height = Math.max(1, Math.round(image.height * ratio));

      canvas.width = width;
      canvas.height = height;

      const context = canvas.getContext("2d");
      if (!context) return;

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(image.element, 0, 0, width, height);
    }, [image]);

    // Repaint the dimming mask, selector outline, guides and corner handles.
    useEffect(() => {
      const canvas = overlayRef.current;
      if (!canvas || !view || !layout.width || !layout.height) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(layout.width * dpr));
      const pixelHeight = Math.max(1, Math.round(layout.height * dpr));

      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

      const context = canvas.getContext("2d");
      if (!context) return;

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, layout.width, layout.height);

      const left = view.x + crop.x * view.scale;
      const top = view.y + crop.y * view.scale;
      const width = crop.width * view.scale;
      const height = crop.height * view.scale;
      const centerX = left + width / 2;
      const centerY = top + height / 2;

      // Dim everything outside the selection.
      context.fillStyle = "rgba(2, 4, 7, 0.64)";
      context.fillRect(0, 0, layout.width, layout.height);

      context.globalCompositeOperation = "destination-out";
      context.beginPath();
      if (shape === "circle") {
        context.ellipse(
          centerX,
          centerY,
          width / 2,
          height / 2,
          0,
          0,
          Math.PI * 2,
        );
      } else {
        context.rect(left, top, width, height);
      }
      context.fill();

      // Outside the crop the image is dimmed; the selected area is untouched.
      context.globalCompositeOperation = "source-over";

      if (shape === "circle") {
        context.strokeStyle = "rgba(255, 255, 255, 0.24)";
        context.lineWidth = 1;
        context.setLineDash([4, 5]);
        context.strokeRect(left, top, width, height);
        context.setLineDash([]);
      }

      context.strokeStyle = "rgba(255, 255, 255, 0.94)";
      context.lineWidth = 1.5;
      context.beginPath();
      if (shape === "circle") {
        context.ellipse(
          centerX,
          centerY,
          width / 2,
          height / 2,
          0,
          0,
          Math.PI * 2,
        );
      } else {
        context.rect(left, top, width, height);
      }
      context.stroke();

      // Center guides, like the reference cropper.
      context.strokeStyle = "rgba(255, 255, 255, 0.32)";
      context.lineWidth = 1;
      context.setLineDash([5, 5]);
      context.beginPath();
      context.moveTo(centerX, top);
      context.lineTo(centerX, top + height);
      context.moveTo(left, centerY);
      context.lineTo(left + width, centerY);
      context.stroke();
      context.setLineDash([]);

      // Corner brackets double as resize affordances.
      const bracket = Math.max(10, Math.min(20, width * 0.12));
      context.strokeStyle = "#ffffff";
      context.lineWidth = 2.5;
      context.lineCap = "square";
      context.beginPath();
      // top-left
      context.moveTo(left, top + bracket);
      context.lineTo(left, top);
      context.lineTo(left + bracket, top);
      // top-right
      context.moveTo(left + width - bracket, top);
      context.lineTo(left + width, top);
      context.lineTo(left + width, top + bracket);
      // bottom-right
      context.moveTo(left + width, top + height - bracket);
      context.lineTo(left + width, top + height);
      context.lineTo(left + width - bracket, top + height);
      // bottom-left
      context.moveTo(left + bracket, top + height);
      context.lineTo(left, top + height);
      context.lineTo(left, top + height - bracket);
      context.stroke();
    }, [crop, layout, shape, view]);

    const hitTest = useCallback(
      (clientX: number, clientY: number) => {
        const stage = stageRef.current;
        const current = viewRef.current;
        if (!stage || !current) return null;

        const rect = stage.getBoundingClientRect();
        const left = current.x + crop.x * current.scale;
        const top = current.y + crop.y * current.scale;
        const width = crop.width * current.scale;
        const height = crop.height * current.scale;
        const x = clientX - rect.left;
        const y = clientY - rect.top;

        if (!isPointInRect(x, y, { x: left, y: top, width, height })) {
          return { mode: "pan" as DragMode, fromLeft: false, fromTop: false };
        }

        const centerX = left + width / 2;
        const centerY = top + height / 2;
        const insideCircle =
          Math.hypot(x - centerX, y - centerY) <= width / 2;

        if (insideCircle) {
          return { mode: "move" as DragMode, fromLeft: false, fromTop: false };
        }

        return {
          mode: "resize" as DragMode,
          fromLeft: x < centerX,
          fromTop: y < centerY,
        };
      },
      [crop],
    );

    const updateCursor = useCallback(
      (clientX: number, clientY: number) => {
        const stage = stageRef.current;
        if (!stage) return;

        const hit = hitTest(clientX, clientY);
        if (!hit || hit.mode === "pan") stage.style.cursor = "grab";
        else if (hit.mode === "move") stage.style.cursor = "move";
        else
          stage.style.cursor =
            hit.fromLeft === hit.fromTop ? "nwse-resize" : "nesw-resize";
      },
      [hitTest],
    );

    function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.pointerType === "mouse" && event.button !== 0) return;

      const stage = stageRef.current;
      if (!stage) return;

      stage.focus({ preventScroll: true });
      stage.setPointerCapture(event.pointerId);
      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      const current = viewRef.current;
      if (pointersRef.current.size === 2 && current) {
        const [first, second] = Array.from(pointersRef.current.values());
        pinchRef.current = {
          distance: pointerDistance(first, second),
          midX: (first.x + second.x) / 2,
          midY: (first.y + second.y) / 2,
          scale: current.scale,
          view: current,
        };
        dragRef.current = null;
        stage.style.cursor = "grabbing";
        return;
      }

      if (pointersRef.current.size !== 1) return;

      const hit = hitTest(event.clientX, event.clientY);
      if (!hit) return;

      dragRef.current = {
        fromLeft: hit.fromLeft,
        fromTop: hit.fromTop,
        mode: hit.mode,
        pointerId: event.pointerId,
        startCrop: crop,
        startView: current ?? { scale: 1, x: 0, y: 0 },
        startX: event.clientX,
        startY: event.clientY,
      };
      stage.style.cursor = hit.mode === "pan" ? "grabbing" : stage.style.cursor;
    }

    function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
      if (!pointersRef.current.has(event.pointerId)) {
        updateCursor(event.clientX, event.clientY);
        return;
      }

      pointersRef.current.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      });

      const pinch = pinchRef.current;
      if (pinch && pointersRef.current.size >= 2) {
        const stage = stageRef.current;
        if (!stage) return;

        const [first, second] = Array.from(pointersRef.current.values());
        const distance = pointerDistance(first, second);
        if (!distance || !pinch.distance) return;

        const rect = stage.getBoundingClientRect();
        const nextScale = clampZoom(pinch.scale * (distance / pinch.distance));
        const imageX =
          (pinch.midX - rect.left - pinch.view.x) / pinch.view.scale;
        const imageY =
          (pinch.midY - rect.top - pinch.view.y) / pinch.view.scale;
        const midX = (first.x + second.x) / 2 - rect.left;
        const midY = (first.y + second.y) / 2 - rect.top;

        setView({
          scale: nextScale,
          x: midX - imageX * nextScale,
          y: midY - imageY * nextScale,
        });
        interactedRef.current = true;
        return;
      }

      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        updateCursor(event.clientX, event.clientY);
        return;
      }

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (drag.mode === "pan") {
        const stage = stageRef.current;
        if (!stage) return;

        const imageWidth = image.width * drag.startView.scale;
        const imageHeight = image.height * drag.startView.scale;
        const minVisible = 48;
        const nextX = Math.min(
          stage.clientWidth - minVisible,
          Math.max(minVisible - imageWidth, drag.startView.x + dx),
        );
        const nextY = Math.min(
          stage.clientHeight - minVisible,
          Math.max(minVisible - imageHeight, drag.startView.y + dy),
        );

        setView({ ...drag.startView, x: nextX, y: nextY });
        interactedRef.current = true;
        return;
      }

      if (drag.mode === "move") {
        onCropChange(
          moveCrop(
            drag.startCrop,
            image,
            dx / drag.startView.scale,
            dy / drag.startView.scale,
          ),
        );
        return;
      }

      const scale = drag.startView.scale;
      const signX = drag.fromLeft ? -1 : 1;
      const signY = drag.fromTop ? -1 : 1;
      const screenDelta =
        Math.abs(dx) > Math.abs(dy) ? dx * signX : dy * signY;
      const anchorX = drag.fromLeft
        ? drag.startCrop.x + drag.startCrop.width
        : drag.startCrop.x;
      const anchorY = drag.fromTop
        ? drag.startCrop.y + drag.startCrop.height
        : drag.startCrop.y;
      const maximumX = drag.fromLeft ? anchorX : image.width - anchorX;
      const maximumY = drag.fromTop ? anchorY : image.height - anchorY;
      const maximumSize = Math.max(
        1,
        Math.min(maximumX, maximumY, Math.min(image.width, image.height)),
      );
      const minimumSize = Math.min(MIN_CROP_SIZE, maximumSize);
      const size = Math.min(
        maximumSize,
        Math.max(minimumSize, drag.startCrop.width + screenDelta / scale),
      );

      const next = clampCrop(
        {
          width: size,
          height: size,
          x: drag.fromLeft ? anchorX - size : anchorX,
          y: drag.fromTop ? anchorY - size : anchorY,
        },
        image,
      );

      onCropChange(next);
    }

    function endPointer(event: PointerEvent<HTMLDivElement>) {
      pointersRef.current.delete(event.pointerId);

      if (pinchRef.current && pointersRef.current.size < 2) {
        pinchRef.current = null;
      }

      if (dragRef.current?.pointerId === event.pointerId) {
        dragRef.current = null;
      }

      if (pointersRef.current.size === 0) {
        updateCursor(event.clientX, event.clientY);
      }
    }

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
      const direction = {
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        ArrowUp: { x: 0, y: -1 },
      }[event.key];

      if (!direction) return;

      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;

      if (event.ctrlKey || event.metaKey) {
        onCropChange(
          resizeCrop(
            crop,
            image,
            crop.width + (direction.x + direction.y) * step,
          ),
        );
        return;
      }

      onCropChange(
        moveCrop(crop, image, direction.x * step, direction.y * step),
      );
    }

    // Wheel zoom must be non-passive to prevent the page from scrolling.
    useEffect(() => {
      const stage = stageRef.current;
      if (!stage) return;

      function handleWheel(event: WheelEvent) {
        const current = viewRef.current;
        if (!current || !stage) return;

        event.preventDefault();

        const rect = stage.getBoundingClientRect();
        const factor = Math.exp(-event.deltaY * 0.0015);
        const nextScale = clampZoom(current.scale * factor);
        const ax = event.clientX - rect.left;
        const ay = event.clientY - rect.top;
        const imageX = (ax - current.x) / current.scale;
        const imageY = (ay - current.y) / current.scale;

        setView({
          scale: nextScale,
          x: ax - imageX * nextScale,
          y: ay - imageY * nextScale,
        });
        interactedRef.current = true;
      }

      stage.addEventListener("wheel", handleWheel, { passive: false });
      return () => stage.removeEventListener("wheel", handleWheel);
    }, [setView]);

    return (
      <div
        ref={stageRef}
        className={styles.stage}
        role="application"
        tabIndex={0}
        aria-label="Crop canvas. Drag the crop box to move it, drag a corner to resize it, drag outside the box to pan, use the mouse wheel to zoom, W A S D to move the crop and Q E to resize it."
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onPointerLeave={() => {
          if (!dragRef.current && !pinchRef.current && stageRef.current) {
            stageRef.current.style.cursor = "grab";
          }
        }}
      >
        <canvas
          ref={imageCanvasRef}
          className={styles.imageCanvas}
          aria-hidden="true"
          style={
            view
              ? {
                  width: image.width * view.scale,
                  height: image.height * view.scale,
                  transform: `translate3d(${view.x}px, ${view.y}px, 0)`,
                }
              : { opacity: 0 }
          }
        />
        <canvas
          ref={overlayRef}
          className={styles.overlayCanvas}
          aria-hidden="true"
        />
      </div>
    );
  },
);

export default CropCanvas;
