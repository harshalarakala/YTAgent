import React, { useContext, useEffect } from "react";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import LoadingScreen from "./components/LoadingScreen";
import Money from "./components/Money";
import NavBar from "./components/NavBar";
import Pay from "./components/Pay";
import Overview from "./components/Overview";
import Queue from "./components/Queue";
import Settings from "./components/Settings";
import SignInGate from "./components/SignInGate";
import SubmitCut from "./components/SubmitCut";
import TestingBar from "./components/TestingBar";
import VideoLog from "./components/VideoLog";
import { useYouTubeConnectResult } from "./components/YouTubeConnection";
import { AppContext, SectionProvider } from "./context/AppContext";
import { DashboardProvider, useDashboard } from "./context/DashboardContext";
import { Role } from "./types";

const App: React.FC = () => {
  return (
    <SectionProvider>
      <DashboardProvider>
        <Shell />
      </DashboardProvider>
    </SectionProvider>
  );
};

const Shell: React.FC = () => {
  const dashboard = useDashboard();
  useYouTubeConnectResult();

  useEffect(() => {
    document.title = `${dashboard.config.channel.name} · YTAgent`;
  }, [dashboard.config.channel.name]);

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="App-header">
        <NavBar />
      </header>
      <main className="min-w-0 flex-grow px-4 pb-16 pt-24 sm:px-6">
        <div className="mx-auto w-full min-w-0 max-w-screen-xl">
          {dashboard.loading ? (
            <LoadingScreen channelName={dashboard.config.channel.name} steps={dashboard.loadingSteps} />
          ) : (
            <>
              <TestingBar />
              <SectionBody />
            </>
          )}
          <footer className="mt-16 flex flex-col gap-2 border-t border-gray-200 pt-6 text-sm text-gray-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {dashboard.config.channel.name} ·{" "}
              <a className="font-semibold text-gray-900" href={dashboard.config.channel.url}>
                YouTube
              </a>
            </p>
            <a className="font-semibold text-gray-900" href="https://harshalarakala.com">
              Harshal Arakala
            </a>
          </footer>
        </div>
      </main>
      <ToastContainer position="top-right" />
    </div>
  );
};

const SectionBody: React.FC = () => {
  const app = useContext(AppContext);
  const dashboard = useDashboard();
  if (!app) throw new Error("SectionBody must be used within a SectionProvider");

  if (!dashboard.user) return <SignInGate />;
  if (dashboard.configStatus === "missing" && dashboard.actualRole !== "owner") {
    return (
      <p className="max-w-xl text-gray-700">
        {dashboard.config.channel.name} is not initialized yet. Sign in with the channel owner Google account once so the dashboard can create its settings.
      </p>
    );
  }
  if (dashboard.role === "none") {
    if (dashboard.configStatus === "error" || dashboard.error) {
      return <SetupHelp message={dashboard.error} channelName={dashboard.config.channel.name} />;
    }
    return (
      <p className="max-w-xl text-gray-700">
        {dashboard.user.email} is not on the {dashboard.config.channel.name} allowlist. The owner can add this Google email under Settings.
      </p>
    );
  }

  return (
    <>
      {(dashboard.error || dashboard.configStatus === "error") && (
        <div className="mb-8">
          <SetupHelp message={dashboard.error} channelName={dashboard.config.channel.name} />
        </div>
      )}
      {renderSection(app.state.currentSection, dashboard.role)}
    </>
  );
};

function renderSection(section: string, role: Role) {
  switch (section) {
    case "videos":
      return <VideoLog />;
    case "money":
      return <Money />;
    case "pay":
      return <Pay />;
    case "queue":
      return <Queue />;
    case "submit":
      return role === "editor" ? <SubmitCut /> : <Overview />;
    case "settings":
      return role === "owner" ? <Settings /> : <Overview />;
    default:
      return <Overview />;
  }
}

function SetupHelp({ message, channelName }: { message: string | null; channelName: string }) {
  const denied = !message || /permission|insufficient|unauth/i.test(message);
  return (
    <section className="liquid-glass-card max-w-3xl p-5 text-sm text-gray-700">
      <h2 className="text-lg font-bold text-gray-900">{channelName} needs Firebase access</h2>
      {message ? <p className="mt-2 font-mono text-xs text-gray-500">{message}</p> : null}
      {denied ? (
        <p className="mt-3">
          This app uses the same Firebase project as harshalarakala.com. Publish the YTAgent rules in FIREBASE_SETUP.md, and add ytagent.harshalarakala.com to Authentication authorized domains. Until then, sign-in works but saving does not. To click through every role in the meantime, turn on testing tools in Settings, then Sample data.
        </p>
      ) : (
        <p className="mt-3">Check the browser console and Firebase project personalwebsite-85df2.</p>
      )}
    </section>
  );
}

export default App;
