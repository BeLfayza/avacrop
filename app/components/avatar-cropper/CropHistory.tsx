import Image from "next/image";
import type { CropHistoryItem } from "./history";
import { DownloadIcon, ImageIcon, TrashIcon } from "./Icons";
import styles from "./Picker.module.css";

type CropHistoryProps = {
  entries: CropHistoryItem[];
  maxEntries: number;
  onClear: () => void;
  onDelete: (id: string) => void;
  onDownload: (entry: CropHistoryItem) => void;
  onOpen: (entry: CropHistoryItem) => void;
};

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(createdAt: number) {
  return new Date(createdAt).toLocaleString(undefined, {
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    month: "short",
  });
}

export default function CropHistory({
  entries,
  maxEntries,
  onClear,
  onDelete,
  onDownload,
  onOpen,
}: CropHistoryProps) {
  return (
    <section className={styles.panel} aria-labelledby="history-title">
      <div className={styles.panelHead}>
        <div>
          <span className={styles.stepLabel}>02 — Library</span>
          <h2 id="history-title">Recent crops</h2>
          <p>Stored on this device only.</p>
        </div>
        <div className={styles.historyActions}>
          <span className={styles.historyCount}>
            {entries.length} / {maxEntries}
          </span>
          <button
            className={styles.clearButton}
            type="button"
            onClick={onClear}
            disabled={!entries.length}
          >
            Clear all
          </button>
        </div>
      </div>

      {entries.length ? (
        <ul className={styles.historyList}>
          {entries.map((entry) => (
            <li className={styles.historyCard} key={entry.id}>
              <button
                className={styles.thumb}
                type="button"
                onClick={() => onOpen(entry)}
                aria-label={`Open ${entry.fileName} in the editor`}
                title="Open in editor"
              >
                <Image
                  src={entry.url}
                  alt=""
                  width={entry.resolution}
                  height={entry.resolution}
                  unoptimized
                  draggable={false}
                />
                <span className={styles.thumbOverlay} aria-hidden="true">
                  Edit
                </span>
              </button>

              <div className={styles.info}>
                <span className={styles.name} title={entry.fileName}>
                  {entry.fileName}
                </span>
                <span className={styles.meta}>
                  {entry.resolution} × {entry.resolution} ·{" "}
                  {formatBytes(entry.size)}
                </span>
                <span className={styles.meta}>
                  {formatDate(entry.createdAt)}
                </span>
              </div>

              <div className={styles.cardActions}>
                <button
                  className={styles.actionButton}
                  type="button"
                  onClick={() => onDownload(entry)}
                  aria-label={`Download ${entry.fileName}`}
                  title="Download"
                >
                  <DownloadIcon />
                </button>
                <button
                  className={`${styles.actionButton} ${styles.actionDanger}`}
                  type="button"
                  onClick={() => onDelete(entry.id)}
                  aria-label={`Delete ${entry.fileName}`}
                  title="Delete"
                >
                  <TrashIcon />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.historyEmpty}>
          <div className={styles.emptyInner}>
            <span className={styles.emptyIcon}>
              <ImageIcon />
            </span>
            <strong>Nothing here yet</strong>
            <p>
              Downloaded crops are kept here so you can download or edit them
              again.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
