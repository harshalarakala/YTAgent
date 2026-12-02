import React, { useEffect } from "react";
import { toast } from "react-toastify";
import { useDashboard } from "../context/DashboardContext";
import { useAsyncAction } from "../lib/actions";
import { formatDateTime, plural } from "../lib/format";
import { connectYouTube, disconnectYouTube, OAUTH_PENDING_KEY, syncYouTubeNow } from "../services/youtubeUpload";
import { GlassButton, Panel } from "./ui";

/** Shows the toast after Google redirects back from a connect flow started in this tab; crafted links are ignored. */
export function useYouTubeConnectResult(): void {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("youtube");
    if (!result) return;
    const pending = sessionStorage.getItem(OAUTH_PENDING_KEY) === "1";
    sessionStorage.removeItem(OAUTH_PENDING_KEY);
    if (pending && result === "connected") toast.success("YouTube connected. Your shorts will sync in a moment.");
    else if (pending) toast.error(params.get("detail") || "YouTube could not be connected.");
    params.delete("youtube");
    params.delete("detail");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, []);
}

const YouTubeConnection: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { youtubeStatus: status, actualRole, sampleData, config } = useDashboard();
  const { busy, run } = useAsyncAction();
  const manage = actualRole === "owner" && !compact;

  const guarded = (action: () => void) => {
    if (sampleData) toast.info("Sample data is on, so nothing was sent to YouTube.");
    else action();
  };

  const sync = () =>
    guarded(() =>
      run(
        "sync",
        async () => {
          const summary = await syncYouTubeNow();
          if (summary.revenueNote) toast.info(summary.revenueNote);
          return summary;
        },
        (summary) =>
          `Updated ${plural(summary.updated, "short")}${summary.imported ? `, imported ${summary.imported} new` : ""}${summary.linked ? `, linked ${summary.linked} you posted by hand` : ""}`
      )
    );

  const connect = () => guarded(() => run("connect", connectYouTube));

  const disconnect = () =>
    guarded(() => {
      if (window.confirm("Disconnect YouTube? Automatic posting and stat syncing stop until you reconnect.")) {
        run("disconnect", disconnectYouTube, "YouTube disconnected");
      }
    });

  const connected = status?.connected === true;
  const summary = status?.lastSyncSummary;
  const name = status?.channelTitle || status?.channelId || "YouTube";
  const syncBits = [`Last sync ${formatDateTime(status?.lastSyncAt ?? null)}`];
  if (summary) {
    syncBits.push(`${summary.updated} updated`);
    if (summary.imported) syncBits.push(`${summary.imported} imported`);
    if (summary.linked) syncBits.push(`${summary.linked} linked`);
    if (summary.missing) syncBits.push(`${summary.missing} missing`);
  }
  const line = connected
    ? `Connected to ${name}.${status && !status.canUpload ? " Upload access not granted." : ""} ${syncBits.join(" · ")}.`
    : actualRole === "owner" && compact
      ? "Not connected. Connect it in Settings."
      : "Not connected.";

  const actions = (
    <div className="flex flex-wrap gap-2">
      {connected ? (
        <GlassButton disabled={busy !== null} onClick={sync}>
          {busy === "sync" ? "Syncing" : "Sync now"}
        </GlassButton>
      ) : null}
      {manage ? (
        <GlassButton tone={connected ? "default" : "primary"} disabled={busy !== null} onClick={connect}>
          {busy === "connect" ? "Opening Google" : connected ? "Reconnect" : `Connect ${config.channel.name}`}
        </GlassButton>
      ) : null}
      {connected && manage ? (
        <GlassButton tone="danger" disabled={busy !== null} onClick={disconnect}>
          {busy === "disconnect" ? "Disconnecting" : "Disconnect"}
        </GlassButton>
      ) : null}
    </div>
  );

  const statusLine = (
    <p className="text-sm text-gray-700">
      {line}
      {status?.lastError ? <span className="text-red-700"> {status.lastError}</span> : null}
    </p>
  );

  if (compact) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {statusLine}
        {actions}
      </div>
    );
  }

  return (
    <Panel title="YouTube" action={actions}>
      {statusLine}
    </Panel>
  );
};

export default YouTubeConnection;
