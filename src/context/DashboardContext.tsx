import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { User } from "firebase/auth";
import { activePeople, canOversee, DEFAULT_CONFIG, normalizeEmail } from "../config/defaults";
import { useAuth } from "../hooks/useAuth";
import { errorMessage } from "../lib/actions";
import { plural } from "../lib/format";
import { refreshMyAccess } from "../services/authService";
import { syncYouTubeNow } from "../services/youtubeUpload";
import { buildSampleData, sampleYouTubeStatus } from "../lib/sampleData";
import {
  saveDashboardConfig,
  seedDashboardConfig,
  setSampleMode,
  subscribeAdjustments,
  subscribeConfig,
  subscribeFinance,
  subscribeInspirations,
  subscribePayments,
  subscribeUnclaimedVideos,
  subscribeVideos,
  subscribeYouTubeStatus,
} from "../services/dashboardService";
import { AdjustmentRecord, ChannelFinance, DashboardConfig, InspirationRecord, PaymentRecord, Person, Role, VideoRecord, YouTubeConnectionStatus } from "../types";

type ConfigStatus = "loading" | "ready" | "missing" | "error";

export type ViewAs = "self" | "management_partner" | `editor:${string}`;

export interface LoadingStep {
  id: string;
  label: string;
  done: boolean;
}

interface DashboardContextValue {
  config: DashboardConfig;
  configStatus: ConfigStatus;
  videos: VideoRecord[];
  unclaimedVideos: VideoRecord[];
  inspirations: InspirationRecord[];
  payments: PaymentRecord[];
  adjustments: AdjustmentRecord[];
  youtubeStatus: YouTubeConnectionStatus | null;
  channelFinance: ChannelFinance | null;
  loading: boolean;
  loadingSteps: LoadingStep[];
  error: string | null;
  role: Role;
  actualRole: Role;
  currentEditor: Person | null;
  user: User | null;
  viewAs: ViewAs;
  setViewAs: (next: ViewAs) => void;
  sampleData: boolean;
  setSampleData: (next: boolean) => void;
  testingTools: boolean;
  setTestingTools: (next: boolean) => void;
  testing: boolean;
  saveConfig: (config: DashboardConfig) => Promise<void>;
}

const VIEW_AS_KEY = "ytagent:viewAs";
const SAMPLE_KEY = "ytagent:sampleData";
const TESTING_TOOLS_KEY = "ytagent:testingTools";

const DashboardContext = createContext<DashboardContextValue | undefined>(undefined);

export const DashboardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const auth = useAuth();
  const [config, setConfig] = useState<DashboardConfig>(DEFAULT_CONFIG);
  const [configStatus, setConfigStatus] = useState<ConfigStatus>("loading");
  const [liveVideos, setLiveVideos] = useState<VideoRecord[]>([]);
  const [unclaimedLive, setUnclaimedLive] = useState<VideoRecord[]>([]);
  const [liveInspirations, setLiveInspirations] = useState<InspirationRecord[]>([]);
  const [livePayments, setLivePayments] = useState<PaymentRecord[]>([]);
  const [liveAdjustments, setLiveAdjustments] = useState<AdjustmentRecord[]>([]);
  const [videosReady, setVideosReady] = useState(false);
  const [inspirationsReady, setInspirationsReady] = useState(false);
  const [liveYouTubeStatus, setLiveYouTubeStatus] = useState<YouTubeConnectionStatus | null>(null);
  const [liveFinance, setLiveFinance] = useState<ChannelFinance | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);
  const [viewAs, setViewAsState] = useState<ViewAs>(() => (localStorage.getItem(VIEW_AS_KEY) as ViewAs | null) ?? "self");
  const [sampleData, setSampleDataState] = useState(() => localStorage.getItem(SAMPLE_KEY) === "1");
  const [testingTools, setTestingToolsState] = useState(() => localStorage.getItem(TESTING_TOOLS_KEY) === "1");
  const email = auth.user?.email?.toLowerCase() ?? "";

  useEffect(() => {
    if (!auth.isAuthenticated) {
      setConfigStatus("loading");
      return undefined;
    }
    const unsubscribe = subscribeConfig(
      (next) => {
        if (next) {
          setConfig(next);
          setConfigStatus("ready");
          setError(null);
          return;
        }
        if (auth.isOwner && !seeded) {
          setSeeded(true);
          seedDashboardConfig().catch((seedError: Error) => {
            setConfigStatus("error");
            setError(seedError.message);
          });
          return;
        }
        setConfigStatus("missing");
      },
      (message) => {
        setConfigStatus("error");
        setError(message);
      }
    );
    return () => unsubscribe();
  }, [auth.isAuthenticated, auth.isOwner, seeded]);

  useEffect(() => {
    if (!auth.isAuthenticated || configStatus !== "loading") return undefined;
    const timer = window.setTimeout(() => {
      setConfigStatus("error");
      setError(
        "Couldn't reach the RPM Trivia database after 15 seconds. An ad blocker, privacy extension, or network filter is usually the cause: allow firestore.googleapis.com, then reload."
      );
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [auth.isAuthenticated, configStatus]);

  const actualRole = useMemo<Role>(() => {
    if (!email) return "none";
    if (auth.isOwner || email === config.ownerEmail.toLowerCase()) return "owner";
    if (config.managementPartnerEmails.includes(email)) return "management_partner";
    if (config.editorEmails.includes(email)) return "editor";
    return "none";
  }, [auth.isOwner, config.editorEmails, config.managementPartnerEmails, config.ownerEmail, email]);

  const isOwner = actualRole === "owner";
  const toolsOn = isOwner && testingTools;
  const useSample = toolsOn && sampleData;

  useEffect(() => {
    setSampleMode(useSample);
  }, [useSample]);

  useEffect(() => {
    setLiveVideos([]);
    setLiveInspirations([]);
    setVideosReady(false);
    setInspirationsReady(false);
    if (useSample || actualRole === "none" || configStatus !== "ready") return undefined;
    const stopVideos = subscribeVideos(
      actualRole,
      email,
      (next) => {
        setLiveVideos(next);
        setVideosReady(true);
      },
      (message) => {
        setError(message);
        setVideosReady(true);
      }
    );
    const stopInspirations = subscribeInspirations(
      actualRole,
      email,
      (next) => {
        setLiveInspirations(next);
        setInspirationsReady(true);
      },
      (message) => {
        setError(message);
        setInspirationsReady(true);
      }
    );
    return () => {
      stopVideos();
      stopInspirations();
    };
  }, [actualRole, configStatus, email, useSample]);

  useEffect(() => {
    setUnclaimedLive([]);
    if (useSample || actualRole !== "editor" || configStatus !== "ready") return undefined;
    return subscribeUnclaimedVideos(setUnclaimedLive, () => setUnclaimedLive([]));
  }, [actualRole, configStatus, useSample]);

  useEffect(() => {
    setLivePayments([]);
    setLiveAdjustments([]);
    if (useSample || actualRole === "none" || configStatus !== "ready") return undefined;
    const stopPayments = subscribePayments(actualRole, email, setLivePayments, (message) => setError(message));
    const stopAdjustments = subscribeAdjustments(actualRole, email, setLiveAdjustments, (message) => setError(message));
    return () => {
      stopPayments();
      stopAdjustments();
    };
  }, [actualRole, configStatus, email, useSample]);

  useEffect(() => {
    if (configStatus === "ready" && actualRole !== "none") refreshMyAccess();
  }, [actualRole, configStatus, email]);

  const autoSyncing = useRef(false);
  useEffect(() => {
    if (autoSyncing.current || useSample || !canOversee(actualRole) || liveYouTubeStatus?.connected !== true) return;
    const last = liveYouTubeStatus.lastSyncAt ? Date.parse(liveYouTubeStatus.lastSyncAt) : 0;
    if (last && Date.now() - last < 15 * 60 * 1000) return;
    autoSyncing.current = true;
    syncYouTubeNow()
      .then((summary) => {
        if (summary.imported) toast.success(`Imported ${plural(summary.imported, "short")} from YouTube. Assign them under Videos.`);
      })
      .catch((error) => toast.error(errorMessage(error, "YouTube sync failed.")))
      .finally(() => {
        autoSyncing.current = false;
      });
  }, [actualRole, liveYouTubeStatus?.connected, liveYouTubeStatus?.lastSyncAt, useSample]);

  useEffect(() => {
    setLiveYouTubeStatus(null);
    setLiveFinance(null);
    if (useSample || !canOversee(actualRole)) return undefined;
    const stopStatus = subscribeYouTubeStatus(setLiveYouTubeStatus, () => setLiveYouTubeStatus(null));
    const stopFinance = subscribeFinance(setLiveFinance, () => setLiveFinance(null));
    return () => {
      stopStatus();
      stopFinance();
    };
  }, [actualRole, useSample]);

  const editors = activePeople(config.editors);
  const viewedEditor = toolsOn && viewAs.startsWith("editor:") ? editors.find((editor) => `editor:${editor.id}` === viewAs) ?? null : null;
  const effectiveViewAs: ViewAs = !toolsOn || (viewAs.startsWith("editor:") && !viewedEditor) ? "self" : viewAs;

  const role: Role = effectiveViewAs === "management_partner" ? "management_partner" : viewedEditor ? "editor" : actualRole;
  const currentEditor =
    viewedEditor ?? (actualRole === "editor" ? editors.find((editor) => normalizeEmail(editor.email) === email) ?? null : null);

  const sample = useMemo(() => (useSample ? buildSampleData(config) : null), [config, useSample]);
  const allVideos = useMemo(
    () => (sample ? sample.videos : actualRole === "editor" ? [...liveVideos, ...unclaimedLive] : liveVideos),
    [actualRole, liveVideos, sample, unclaimedLive]
  );
  const allInspirations = sample ? sample.inspirations : liveInspirations;
  const unclaimedVideos = useMemo(() => allVideos.filter((video) => !video.editorEmail), [allVideos]);
  const videos = useMemo(
    () => (role === "editor" ? allVideos.filter((video) => video.editorId === currentEditor?.id) : allVideos),
    [allVideos, currentEditor?.id, role]
  );
  const inspirations = useMemo(
    () => (role === "editor" ? allInspirations.filter((item) => item.editorId === currentEditor?.id) : allInspirations),
    [allInspirations, currentEditor?.id, role]
  );
  const allPayments = sample ? sample.payments : livePayments;
  const allAdjustments = sample ? sample.adjustments : liveAdjustments;
  const payments = useMemo(
    () => (role === "editor" ? allPayments.filter((item) => item.editorId === currentEditor?.id) : allPayments),
    [allPayments, currentEditor?.id, role]
  );
  const adjustments = useMemo(
    () => (role === "editor" ? allAdjustments.filter((item) => item.editorId === currentEditor?.id) : allAdjustments),
    [allAdjustments, currentEditor?.id, role]
  );

  const setViewAs = (next: ViewAs) => {
    localStorage.setItem(VIEW_AS_KEY, next);
    setViewAsState(next);
  };

  const setSampleData = (next: boolean) => {
    localStorage.setItem(SAMPLE_KEY, next ? "1" : "0");
    setSampleDataState(next);
  };

  const setTestingTools = (next: boolean) => {
    localStorage.setItem(TESTING_TOOLS_KEY, next ? "1" : "0");
    setTestingToolsState(next);
    if (!next) {
      setViewAs("self");
      setSampleData(false);
    }
  };

  const configSettled = useSample || configStatus !== "loading";
  const skipData = useSample || actualRole === "none" || (configSettled && configStatus !== "ready");
  const loadingSteps: LoadingStep[] = auth.isAuthenticated || auth.isLoading
    ? [
        { id: "auth", label: "Checking your Google sign-in", done: !auth.isLoading },
        { id: "config", label: `Loading ${config.channel.name} settings`, done: configSettled },
        { id: "videos", label: "Loading shorts, views, and revenue", done: skipData || videosReady },
        { id: "queue", label: "Loading editor queues", done: skipData || inspirationsReady },
      ]
    : [];

  const value: DashboardContextValue = {
    config,
    configStatus: useSample ? "ready" : configStatus,
    videos,
    unclaimedVideos,
    inspirations,
    payments,
    adjustments,
    youtubeStatus: useSample ? sampleYouTubeStatus(config) : liveYouTubeStatus,
    channelFinance: useSample ? null : liveFinance,
    loading: loadingSteps.some((step) => !step.done),
    loadingSteps,
    error: useSample ? null : error,
    role,
    actualRole,
    currentEditor,
    user: auth.user,
    viewAs: effectiveViewAs,
    setViewAs,
    sampleData: useSample,
    setSampleData,
    testingTools: toolsOn,
    setTestingTools,
    testing: toolsOn && (effectiveViewAs !== "self" || useSample),
    saveConfig: saveDashboardConfig,
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};

export function useDashboard(): DashboardContextValue {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("useDashboard must be used within a DashboardProvider");
  return context;
}
