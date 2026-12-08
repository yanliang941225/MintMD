import { useState } from "react";
import { useI18n } from "../i18n";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { downloadUpdate, isNewer } from "../lib/updater";
import { Icon } from "./Icon";

/**
 * Non-modal update prompt shown after the silent startup check.
 * 下载更新 / 跳过 (remembers the version) / dismiss for this session.
 */
export function UpdateBanner() {
  const { t } = useI18n();
  const info = useUi((s) => s.updateInfo);
  const setUpdateInfo = useUi((s) => s.setUpdateInfo);
  const skipped = useSettings((s) => s.settings.updateSkippedVersion);
  const showToast = useUi((s) => s.showToast);
  const [busy, setBusy] = useState(false);

  if (!info) return null;
  // A version the user already skipped stays hidden until a newer one lands.
  if (skipped && !isNewer(info.version, skipped)) return null;

  const skip = () => {
    useSettings.getState().setSetting("updateSkippedVersion", info.version);
    setUpdateInfo(null);
  };

  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await downloadUpdate(info);
      showToast(t("update.downloaded"));
    } catch {
      showToast(t("update.downloadFailed"));
    } finally {
      setBusy(false);
    }
  };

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
        {busy ? t("update.downloading") : t("update.download")}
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
    </div>
  );
}
