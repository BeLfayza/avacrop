import Image from "next/image";
import type { CropHistoryItem } from "./history";
import { DownloadIcon, TrashIcon } from "./Icons";
import styles from "./AvatarCropper.module.css";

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
    <section className={styles.history} aria-labelledby="history-title">
      <div className={styles.historyHeader}>
        <div>
          <h2 id="history-title">Recent crops</h2>
          <p>Stored on this device only.</p>
        </div>
        <div className={styles.historyActions}>
          <span className={styles.historyCount}>
            {entries.length} / {maxEntries}
          </span>
          <button
            className={styles.clearHistoryButton}
            type="button"
            onClick={onClear}
            disabled={!entries.length}
          >
            Clear all
          </button>
        </div>
      </div>

      {entries.length ? (
        <ul className={styles.historyGrid}>
          {entries.map((entry) => (
            <li className={styles.historyCard} key={entry.id}>
              <button
                className={styles.historyThumb}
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
                <span className={styles.historyThumbOverlay} aria-hidden="true">
                  Edit
                </span>
              </button>

              <div className={styles.historyInfo}>
                <span className={styles.historyName} title={entry.fileName}>
                  {entry.fileName}
                </span>
                <span className={styles.historyMeta}>
                  {entry.resolution} × {entry.resolution} ·{" "}
                  {formatBytes(entry.size)}
                </span>
                <span className={styles.historyMeta}>
                  {formatDate(entry.createdAt)}
                </span>
              </div>

              <div className={styles.historyCardActions}>
                <button
                  className={styles.historyAction}
                  type="button"
                  onClick={() => onDownload(entry)}
                  aria-label={`Download ${entry.fileName}`}
                  title="Download"
                >
                  <DownloadIcon />
                </button>
                <button
                  className={`${styles.historyAction} ${styles.historyActionDanger}`}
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
        <p className={styles.historyEmpty}>
          Downloaded crops are saved here so you can download or edit them again.
        </p>
      )}
    </section>
  );
}
