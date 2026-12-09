import { useState } from "react";
import { useI18n } from "../i18n";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { downloadUpdate, shouldShowUpdateBanner } from "../lib/updater";
import { Icon } from "./Icon";

/**
 * Non-modal update prompt shown after the silent startup check.
 * 下载更新（带进度） / 跳过 (remembers the version) / dismiss for this session.
 */
export function UpdateBanner() {
  const { t } = useI18n();
  const info = useUi((s) => s.updateInfo);
  const setUpdateInfo = useUi((s) => s.setUpdateInfo);
  const skipped = useSettings((s) => s.settings.updateSkippedVersion);
  const showToast = useUi((s) => s.showToast);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);

  if (!info) return null;
  if (!shouldShowUpdateBanner(info, skipped)) return null;

  const skip = () => {
    useSettings.getState().setSetting("updateSkippedVersion", info.version);
    setUpdateInfo(null);
  };

  const download = async () => {
    if (busy) return;
    setBusy(true);
    setProgress(0);
    try {
      await downloadUpdate(info, (frac) => setProgress(frac));
      showToast(t("update.downloaded"));
    } catch {
      showToast(t("update.downloadFailed"));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const pct = progress != null ? Math.round(progress * 100) : null;

  return (
    <div className="update-banner" role="status">
      <Icon name="ai" size={14} className="update-banner-icon" />
      <span className="update-banner-text">
        {t("update.found", { version: info.version })}
      </span>
      <button
        type="button"
        className="primary-btn"
        disabled={busy}
        onClick={() => void download()}
      >
        {busy
          ? pct != null
            ? t("update.downloadingPct", { pct })
            : t("update.downloading")
          : t("update.download")}
      </button>
      <button type="button" className="ghost-btn" onClick={skip}>
        {t("update.skip")}
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label={t("update.skip")}
        onClick={skip}
      >
        <Icon name="close" size={13} />
      </button>
      {busy && pct != null && (
        <div className="update-progress" aria-hidden="true">
          <div
            className="update-progress-fill"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}
