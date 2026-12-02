import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import { DEFAULT_CONFIG, OWNER_EMAIL } from "../config/defaults";
import { useAuth } from "../hooks/useAuth";
import {
  saveDashboardConfig,
  seedDashboardConfig,
  subscribeConfig,
  subscribeVideos,
} from "../services/dashboardService";
import { DashboardConfig, Role, VideoRecord } from "../types";

type ConfigStatus = "loading" | "ready" | "missing" | "error";

interface DashboardContextValue {
  config: DashboardConfig;
  configStatus: ConfigStatus;
  videos: VideoRecord[];
  visibleVideos: VideoRecord[];
  loading: boolean;
  error: string | null;
  role: Role;
  user: User | null;
  saveConfig: (config: DashboardConfig) => Promise<void>;
}

const DashboardContext = createContext<DashboardContextValue | undefined>(undefined);

export const DashboardProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const auth = useAuth();
  const [config, setConfig] = useState<DashboardConfig>(DEFAULT_CONFIG);
  const [configStatus, setConfigStatus] = useState<ConfigStatus>("loading");
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);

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
    if (!auth.isAuthenticated) return undefined;
    return subscribeVideos(setVideos, setError);
  }, [auth.isAuthenticated]);

  const role = useMemo<Role>(() => {
    const email = auth.user?.email?.toLowerCase();
    if (!email) return "none";
    if (auth.isOwner || email === config.ownerEmail.toLowerCase() || email === OWNER_EMAIL) return "owner";
    if (config.editorEmails.includes(email)) return "editor";
    if (config.partnerEmails.includes(email)) return "partner";
    return "none";
  }, [auth.isOwner, auth.user?.email, config.editorEmails, config.ownerEmail, config.partnerEmails]);

  const visibleVideos = useMemo(() => {
    const email = auth.user?.email?.toLowerCase() ?? "";
    if (role === "owner") return videos;
    if (role === "editor") return videos.filter((video) => video.editorEmail === email);
    if (role === "partner") return videos.filter((video) => video.partnerEmail === email);
    return [];
  }, [auth.user?.email, role, videos]);

  const value: DashboardContextValue = {
    config,
    configStatus,
    videos,
    visibleVideos,
    loading: auth.isLoading || (auth.isAuthenticated && configStatus === "loading"),
    error,
    role,
    user: auth.user,
    saveConfig: saveDashboardConfig,
  };

  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
};

export function useDashboard(): DashboardContextValue {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("useDashboard must be used within a DashboardProvider");
  return context;
}
