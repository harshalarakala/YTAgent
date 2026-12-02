import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { User } from "firebase/auth";
import { DEFAULT_CONFIG, OWNER_EMAIL } from "../config/defaults";
import { useAuth } from "../hooks/useAuth";
import {
  saveDashboardConfig,
  seedDashboardConfig,
  subscribeConfig,
  subscribeInspirations,
  subscribeVideos,
} from "../services/dashboardService";
import { DashboardConfig, InspirationRecord, Role, VideoRecord } from "../types";

type ConfigStatus = "loading" | "ready" | "missing" | "error";

interface DashboardContextValue {
  config: DashboardConfig;
  configStatus: ConfigStatus;
  videos: VideoRecord[];
  inspirations: InspirationRecord[];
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
  const [inspirations, setInspirations] = useState<InspirationRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);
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

  const role = useMemo<Role>(() => {
    if (!email) return "none";
    if (auth.isOwner || email === config.ownerEmail.toLowerCase() || email === OWNER_EMAIL) return "owner";
    if (config.managementPartnerEmails.includes(email)) return "management_partner";
    if (config.editorEmails.includes(email)) return "editor";
    return "none";
  }, [auth.isOwner, config.editorEmails, config.managementPartnerEmails, config.ownerEmail, email]);

  useEffect(() => {
    setVideos([]);
    setInspirations([]);
    if (role === "none" || configStatus !== "ready") return undefined;
    const stopVideos = subscribeVideos(role, email, setVideos, setError);
    const stopInspirations = subscribeInspirations(role, email, setInspirations, setError);
    return () => {
      stopVideos();
      stopInspirations();
    };
  }, [configStatus, email, role]);

  const value: DashboardContextValue = {
    config,
    configStatus,
    videos,
    inspirations,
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
