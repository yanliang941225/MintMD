import { useEffect, useState } from "react";
import { useI18n } from "../i18n";
import { useSettings } from "../stores/settings";
import { useUi } from "../stores/ui";
import { checkForUpdates, downloadUpdate, DEFAULT_GITHUB_REPO } from "../lib/updater";
import { renderAiMarkdown } from "../lib/ai-markdown";

type Status = "idle" | "checking" | "upToDate" | "found" | "error";

/** Settings → 更新: source repo, manual check, install-now. */
export function UpdateSection() {
  const { t } = useI18n();
  const settings = useSettings((s) => s.settings);
  const setSetting = useSettings((s) => s.setSetting);
  const updateInfo = useUi((s) => s.updateInfo);
  const setUpdateInfo = useUi((s) => s.setUpdateInfo);
  const showToast = useUi((s) => s.showToast);
  const [status, setStatus] = useState<Status>("idle");
  const [version, setVersion] = useState("");
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        setVersion(await invoke<string>("app_version"));
      } catch {
        /* browser dev */
      }
    })();
  }, []);

  const repo = settings.updateRepo || DEFAULT_GITHUB_REPO;

  const runCheck = async () => {
    if (status === "checking") return;
    setStatus("checking");
    try {
      const info = await checkForUpdates(repo);
      if (info) {
        setUpdateInfo(info);
        setStatus("found");
      } else {
        setUpdateInfo(null);
        setStatus("upToDate");
      }
    } catch {
      // Manual check is the one place a failure is worth saying out loud.
      setStatus("error");
      showToast(t("update.checkFailed"));
    }
  };

  const installNow = async () => {
    if (!updateInfo) return;
    setProgress(0);
    try {
      const path = await downloadUpdate(updateInfo, (frac) => setProgress(frac));
      if (path) {
        showToast(t("update.downloaded"));
      } else {
        // No installer matched this platform — the release page opened;
        // say so instead of looking like a dead button.
        showToast(t("update.openedRelease"));
      }
    } catch {
      showToast(t("update.downloadFailed"));
    } finally {
      setProgress(null);
    }
  };
  const pct = progress != null ? Math.round(progress * 100) : null;

  return (
    <div className="update-section">
      <div className="about-hl">
        {t("update.currentVersion")}: v{version || "…"}
      </div>

      <div className="update-field">
        <label className="about-section-title" htmlFor="update-repo">
          {t("update.repo")}
        </label>
        <input
          id="update-repo"
          className="model-name"
          value={settings.updateRepo || DEFAULT_GITHUB_REPO}
          placeholder="owner/repo"
          onChange={(e) => setSetting("updateRepo", e.target.value)}
        />
        <div className="update-hint">{t("update.repoHint")}</div>
      </div>

      <div className="about-actions">
        <button
          type="button"
          className="primary-btn"
          disabled={status === "checking"}
          onClick={() => void runCheck()}
        >
          {status === "checking" ? t("update.checking") : t("update.check")}
        </button>
        {updateInfo && (
          <button
            type="button"
            className="ghost-btn"
            onClick={() => void installNow()}
          >
            {pct != null
              ? t("update.downloadingPct", { pct })
              : t("update.install")}
          </button>
        )}
      </div>

      {status === "upToDate" && (
        <div className="update-status is-ok">{t("update.upToDate")}</div>
      )}
      {status === "error" && (
        <div className="update-status is-error">{t("update.checkFailed")}</div>
      )}
      {updateInfo && (
        <div className="update-found">
          <div className="update-found-title">
            {t("update.found", { version: updateInfo.version })}
          </div>
          {updateInfo.notes && (
            <div className="update-notes">
              <div
                className="ai-msg-md"
                dangerouslySetInnerHTML={{ __html: renderAiMarkdown(updateInfo.notes) }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
