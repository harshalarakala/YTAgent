import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { FiCheck } from "react-icons/fi";
import { LoadingStep } from "../context/DashboardContext";

const SLOW_AFTER_SECONDS = 8;

const LoadingScreen: React.FC<{ channelName: string; steps: LoadingStep[] }> = ({ channelName, steps }) => {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const done = steps.filter((step) => step.done).length;
  const percent = steps.length ? Math.round((done / steps.length) * 100) : 0;
  const currentIndex = steps.findIndex((step) => !step.done);

  return (
    <section className="liquid-glass-card mx-auto mt-6 max-w-lg p-6" aria-busy="true" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <h1 className="text-xl font-extrabold text-gray-900">Loading {channelName}</h1>
        <span className="text-sm font-semibold tabular-nums text-gray-500">{percent}%</span>
      </div>

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
        <motion.div
          className="h-full rounded-full bg-gray-900"
          initial={false}
          animate={{ width: `${Math.max(percent, 4)}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>

      <ol className="mt-5 space-y-3">
        {steps.map((step, index) => {
          const active = index === currentIndex;
          return (
            <li key={step.id} className="flex items-center gap-3 text-sm">
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                  step.done ? "bg-gray-900 text-white" : active ? "border-2 border-gray-900 border-t-transparent animate-spin" : "border-2 border-gray-200"
                }`}
              >
                {step.done ? <FiCheck className="h-3 w-3" /> : null}
              </span>
              <span className={step.done ? "text-gray-500" : active ? "font-semibold text-gray-900" : "text-gray-400"}>{step.label}</span>
            </li>
          );
        })}
      </ol>

      <p className="mt-5 text-xs tabular-nums text-gray-500">
        {seconds}s
        {seconds >= SLOW_AFTER_SECONDS && currentIndex >= 0
          ? ` · Still waiting on "${steps[currentIndex].label.toLowerCase()}". An ad blocker or privacy extension can stall this; after 15 seconds you'll see what to do.`
          : ""}
      </p>
    </section>
  );
};

export default LoadingScreen;
