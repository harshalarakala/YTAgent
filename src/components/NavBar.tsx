import React, { useContext, useState } from "react";
import { toast } from "react-toastify";
import { ROLE_LABELS } from "../config/defaults";
import { AppContext } from "../context/AppContext";
import { useDashboard } from "../context/DashboardContext";
import { trackGlass } from "../lib/glass";
import { signInWithGoogle, signOut } from "../services/authService";

const NavBar: React.FC = () => {
  const app = useContext(AppContext);
  const { config, role, user } = useDashboard();
  const [isOpen, setIsOpen] = useState(false);

  if (!app) throw new Error("NavBar must be used within a SectionProvider");
  const { state, dispatch } = app;

  const items =
    role === "none"
      ? []
      : [
          { id: "overview", label: "Overview" },
          { id: "queue", label: role === "editor" ? "My queue" : "Queues" },
          { id: "videos", label: "Videos" },
          ...(role === "editor" ? [{ id: "submit", label: "Submit" }] : []),
          ...(role === "owner" ? [{ id: "settings", label: "Settings" }] : []),
        ];

  const go = (section: string) => {
    dispatch({ type: "SET_SECTION", payload: section });
    setIsOpen(false);
  };

  const tabClass = (section: string) => {
    const active = state.currentSection === section;
    return `w-full cursor-pointer py-4 text-center lg:w-auto lg:px-4 lg:py-0 ${
      active ? "text-base font-semibold text-gray-900" : "text-base font-medium text-gray-600 hover:text-gray-900"
    }`;
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-50">
      <div className="lg:hidden fixed top-4 right-4 z-50">
        <button
          className="flex h-9 w-9 flex-col items-center justify-center gap-1.5 rounded-md p-1.5 hover:bg-gray-100"
          onClick={() => setIsOpen((open) => !open)}
          aria-label="Toggle menu"
        >
          <span className="h-0.5 w-5 rounded-full bg-gray-900" />
          <span className="h-0.5 w-5 rounded-full bg-gray-900" />
          <span className="h-0.5 w-5 rounded-full bg-gray-900" />
        </button>
      </div>

      <nav
        className={`lg:flex lg:h-16 lg:items-center lg:border-b lg:border-gray-200 lg:bg-white lg:shadow-sm ${
          isOpen ? "flex h-screen w-screen flex-col overflow-y-auto bg-white" : "hidden lg:flex"
        }`}
      >
        <button
          className="px-6 pt-6 text-left text-base font-extrabold text-gray-900 lg:pt-0"
          onClick={() => go("overview")}
        >
          {config.channel.name}
        </button>

        {user ? (
          <ul className="flex w-full flex-col items-center lg:w-auto lg:flex-1 lg:flex-row lg:justify-center">
            {items.map((item) => (
              <li key={item.id} className={tabClass(item.id)} onClick={() => go(item.id)}>
                {item.label}
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex-1" />
        )}

        <div className="flex shrink-0 items-center gap-2 px-4 pb-6 lg:pb-0">
          {!user ? (
            <button
              onClick={() => beginSignIn()}
              onMouseMove={trackGlass}
              className="liquid-glass-button inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-gray-700"
            >
              <span>Sign in</span>
            </button>
          ) : (
            <>
              <span className="hidden max-w-[240px] truncate text-xs text-gray-600 xl:inline">
                {role !== "none" ? `${ROLE_LABELS[role]} · ` : ""}
                {user.email}
              </span>
              <button
                onClick={() => signOut()}
                onMouseMove={trackGlass}
                className="liquid-glass-button inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-gray-700"
              >
                <span>Sign out</span>
              </button>
            </>
          )}
        </div>
      </nav>
    </div>
  );
};

export default NavBar;

async function beginSignIn() {
  try {
    await signInWithGoogle();
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return;
    toast.error(error instanceof Error ? error.message : "Could not sign in");
  }
}
