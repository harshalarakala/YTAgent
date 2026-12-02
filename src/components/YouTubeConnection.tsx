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

  return (
    <Panel
      title="YouTube"
      action={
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
        </div>
      }
    >
      {connected ? (
        <div className="space-y-2 text-sm text-gray-700">
          <p>
            Connected to <span className="font-semibold text-gray-900">{status?.channelTitle || status?.channelId}</span>.{" "}
            {status?.canUpload ? "Queued shorts post automatically." : "Posting is off because upload access wasn't granted. Reconnect to allow it."}
          </p>
          <p>
            Last sync {formatDateTime(status?.lastSyncAt ?? null)}
            {summary ? ` · ${summary.updated} updated${summary.imported ? ` · ${summary.imported} imported` : ""}${summary.linked ? ` · ${summary.linked} linked` : ""}${summary.missing ? ` · ${summary.missing} missing` : ""}` : ""}. Each sync also pulls in the latest 500 Shorts that aren't in the log yet. They're unclaimed until an editor claims one or you assign it. Sync also runs on its own every hour, and whenever the dashboard is opened after 15 minutes.
          </p>
          <p>
            {status?.revenueNote ??
              (status?.canReadRevenue ? "Revenue comes from YouTube Analytics, which runs about 2 days behind." : "Revenue is entered by hand.")}
          </p>
          {status?.lastError ? <p className="rounded-md bg-red-50 px-3 py-2 text-red-700">{status.lastError}</p> : null}
          {manage ? (
            <div className="pt-2">
              <GlassButton tone="danger" disabled={busy !== null} onClick={disconnect}>
                {busy === "disconnect" ? "Disconnecting" : "Disconnect"}
              </GlassButton>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2 text-sm text-gray-600">
          <p>
            {manage
              ? `Connect the ${config.channel.name} channel once. After that, Post to YouTube uploads straight from the queue, and views, likes, comments, links, and revenue sync on their own.`
              : actualRole === "owner"
                ? "Not connected. Connect it in Settings to post from the queue and sync stats."
                : `${config.channel.name} isn't connected to YouTube yet. Stats are entered by hand until the owner connects it.`}
          </p>
          {status?.lastError ? <p className="text-red-700">{status.lastError}</p> : null}
        </div>
      )}
    </Panel>
  );
};

export default YouTubeConnection;
