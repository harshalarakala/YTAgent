import React, { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { useDashboard } from "../context/DashboardContext";
import { formatDateTime } from "../lib/format";
import { callableMessage, connectYouTube, disconnectYouTube, syncYouTubeNow } from "../services/youtubeUpload";
import { GlassButton, Panel } from "./ui";

/** Shows the toast after Google redirects back from the connect flow. */
export function useYouTubeConnectResult(): void {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get("youtube");
    if (!result) return;
    if (result === "connected") toast.success("YouTube connected. Run Sync now to pull stats.");
    else toast.error(params.get("detail") || "YouTube could not be connected.");
    params.delete("youtube");
    params.delete("detail");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
  }, []);
}

const YouTubeConnection: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { youtubeStatus: status, actualRole, sampleData, config } = useDashboard();
  const [busy, setBusy] = useState<"connect" | "sync" | "disconnect" | null>(null);
  const isOwner = actualRole === "owner";

  const run = async (kind: "connect" | "sync" | "disconnect") => {
    if (sampleData) {
      toast.info("Sample data is on, so nothing was sent to YouTube.");
      return;
    }
    setBusy(kind);
    try {
      if (kind === "connect") await connectYouTube();
      if (kind === "disconnect") {
        if (!window.confirm("Disconnect YouTube? Automatic posting and stat syncing stop until you reconnect.")) return;
        await disconnectYouTube();
        toast.success("YouTube disconnected");
      }
      if (kind === "sync") {
        const summary = await syncYouTubeNow();
        const linked = summary.linked ? `, linked ${summary.linked} you posted by hand` : "";
        toast.success(`Updated ${summary.updated} short${summary.updated === 1 ? "" : "s"}${linked}`);
        if (summary.revenueNote) toast.info(summary.revenueNote);
      }
    } catch (error) {
      toast.error(callableMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const connected = status?.connected === true;
  const summary = status?.lastSyncSummary;

  return (
    <Panel
      title="YouTube"
      action={
        <div className="flex flex-wrap gap-2">
          {connected ? (
            <GlassButton type="button" disabled={busy !== null} onClick={() => run("sync")}>
              {busy === "sync" ? "Syncing" : "Sync now"}
            </GlassButton>
          ) : null}
          {isOwner && !compact ? (
            <GlassButton type="button" tone={connected ? "default" : "primary"} disabled={busy !== null} onClick={() => run("connect")}>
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
            {summary ? ` · ${summary.updated} updated${summary.linked ? ` · ${summary.linked} linked` : ""}${summary.missing ? ` · ${summary.missing} missing` : ""}` : ""}. Stats refresh every 3 hours.
          </p>
          <p>
            {status?.revenueNote ??
              (status?.canReadRevenue ? "Revenue comes from YouTube Analytics, which runs about 2 days behind." : "Revenue is entered by hand.")}
          </p>
          {status?.lastError ? <p className="rounded-md bg-red-50 px-3 py-2 text-red-700">{status.lastError}</p> : null}
          {isOwner && !compact ? (
            <GlassButton type="button" tone="danger" disabled={busy !== null} onClick={() => run("disconnect")}>
              Disconnect
            </GlassButton>
          ) : null}
        </div>
      ) : (
        <p className="text-sm text-gray-600">
          {isOwner
            ? `Connect the ${config.channel.name} channel once. After that, Post to YouTube uploads straight from the queue, and views, likes, comments, links, and revenue sync on their own.`
            : `${config.channel.name} isn't connected to YouTube yet. Stats are entered by hand until the owner connects it.`}
          {status?.lastError ? <span className="mt-2 block text-red-700">{status.lastError}</span> : null}
        </p>
      )}
    </Panel>
  );
};

export default YouTubeConnection;
