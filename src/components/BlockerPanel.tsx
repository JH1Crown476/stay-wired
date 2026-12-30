import { useEffect, useState } from "react";
import {
  AlertTriangle,
  AppWindow,
  Globe,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  X,
} from "lucide-react";
import type { BlockMode } from "../db";
import { useBlockerStore } from "../store/blockerStore";
import { useTimerStore } from "../store/timerStore";
import {
  isTauri,
  listRunningApps,
  type RunningAppInfo,
} from "../utils/platform";
import { useModalTransition } from "../utils/useModalTransition";

interface BlockerPanelProps {
  open: boolean;
  onClose: () => void;
}

const MODE_OPTIONS: { value: BlockMode; label: string; hint: string }[] = [
  {
    value: "proxy",
    label: "Local Proxy",
    hint: "No admin needed",
  },
  {
    value: "hosts",
    label: "Hosts File",
    hint: "Requires admin",
  },
  {
    value: "both",
    label: "Both",
    hint: "Proxy + Hosts",
  },
];

export function BlockerPanel({ open, onClose }: BlockerPanelProps) {
  const { rendered, closing } = useModalTransition(open);
  const enabled = useBlockerStore((s) => s.enabled);
  const blockMode = useBlockerStore((s) => s.mode);
  const domains = useBlockerStore((s) => s.domains);
  const apps = useBlockerStore((s) => s.apps);
  const status = useBlockerStore((s) => s.status);
  const error = useBlockerStore((s) => s.error);
  const setEnabled = useBlockerStore((s) => s.setEnabled);
  const setBlockMode = useBlockerStore((s) => s.setBlockMode);
  const addDomain = useBlockerStore((s) => s.addDomain);
  const removeDomain = useBlockerStore((s) => s.removeDomain);
  const addApp = useBlockerStore((s) => s.addApp);
  const removeApp = useBlockerStore((s) => s.removeApp);

  const commitmentActive = useTimerStore((s) => s.commitmentActive);
  const locked = commitmentActive;

  const [domainInput, setDomainInput] = useState("");
  const [appInput, setAppInput] = useState("");
  const [runningApps, setRunningApps] = useState<RunningAppInfo[]>([]);
  const [loadingApps, setLoadingApps] = useState(false);

  const desktop = isTauri();

  const fetchRunningApps = async () => {
    if (!desktop) return;
    setLoadingApps(true);
    try {
      const list = await listRunningApps();
      setRunningApps(list);
    } finally {
      setLoadingApps(false);
    }
  };

  useEffect(() => {
    if (open && desktop) {
      void fetchRunningApps();
    }
  }, [open, desktop]);

  if (!rendered) return null;

  return (
    <div
      className={`${closing ? "animate-backdrop-out" : "animate-backdrop-in"} fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm`}
      onClick={onClose}
    >
      <div
        className={`${closing ? "animate-modal-out" : "animate-modal-in"} flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border bg-neutral-950 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-neutral-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            {status?.active ? (
              <ShieldCheck className="h-4 w-4 text-amber-400" />
            ) : (
              <Shield className="h-4 w-4 text-neutral-400" />
            )}
            <h2 className="text-sm font-semibold text-neutral-100">
              Focus Blocker
            </h2>
            {status?.active && (
              <span className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                Active
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close blocker settings"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-900 hover:text-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {!desktop && (
            <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3 text-xs text-neutral-400">
              System-wide website &amp; app blocking is active in the Windows
              desktop app. Preferences here are saved locally.
            </div>
          )}

          {locked && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                Commitment active — blocker settings cannot be weakened or
                disabled until you complete or release your Pomodoro session.
              </span>
            </div>
          )}

          {/* Enable toggle */}
          <div className="flex items-center justify-between rounded-xl border border-neutral-800/80 bg-neutral-900/50 px-4 py-3">
            <div>
              <p className="text-xs font-medium text-neutral-200">
                Block distractions during commitment
              </p>
              <p className="text-[11px] text-neutral-500">
                Stays locked across breaks until released or completed
              </p>
            </div>
            <button
              type="button"
              role="switch"
              disabled={locked}
              aria-checked={enabled}
              onClick={() => void setEnabled(!enabled, locked)}
              className={`relative h-5 w-9 rounded-full transition-colors ${
                locked ? "cursor-not-allowed opacity-50" : "cursor-pointer"
              } ${enabled ? "bg-amber-400" : "bg-neutral-700"}`}
            >
              <span
                className={`block h-3.5 w-3.5 rounded-full bg-neutral-950 transition-transform ${
                  enabled ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Blocking mode */}
          <div>
            <p className="mb-2 text-[11px] font-medium tracking-wider text-neutral-500 uppercase">
              Website Blocking Method
            </p>
            <div className="grid grid-cols-3 gap-2">
              {MODE_OPTIONS.map((opt) => {
                const selected = blockMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={locked}
                    onClick={() => void setBlockMode(opt.value, locked)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors ${
                      locked ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                    } ${
                      selected
                        ? "border-amber-400/60 bg-amber-400/10 text-neutral-100"
                        : "border-neutral-800 bg-neutral-900/40 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200"
                    }`}
                  >
                    <div className="text-xs font-medium">{opt.label}</div>
                    <div className="text-[10px] text-neutral-500">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {(error || status?.hostsError) && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>{error || status?.hostsError}</span>
            </div>
          )}

          {/* Blocked Websites */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-neutral-500 uppercase">
                <Globe className="h-3.5 w-3.5" />
                Blocked Websites ({domains.length})
              </span>
              {status && status.blockedAttempts > 0 && (
                <span className="text-[11px] text-amber-400">
                  {status.blockedAttempts} blocked
                </span>
              )}
            </div>

            <form
              className="mb-2.5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addDomain(domainInput, locked);
                setDomainInput("");
              }}
            >
              <input
                type="text"
                value={domainInput}
                onChange={(e) => setDomainInput(e.target.value)}
                placeholder="e.g. youtube.com"
                className="flex-1 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-100 placeholder-neutral-600 outline-none focus:border-amber-400/60"
              />
              <button
                type="submit"
                className="flex cursor-pointer items-center gap-1 rounded-lg bg-neutral-100 px-3 py-1.5 text-xs font-medium text-neutral-950 hover:bg-neutral-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {domains.map((domain) => (
                <span
                  key={domain}
                  className="inline-flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-900/80 px-2.5 py-1 text-xs text-neutral-300"
                >
                  {domain}
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => void removeDomain(domain, locked)}
                      aria-label={`Remove ${domain}`}
                      className="cursor-pointer text-neutral-500 hover:text-neutral-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Blocked Apps / Games */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-neutral-500 uppercase">
                <AppWindow className="h-3.5 w-3.5" />
                Blocked Apps &amp; Games ({apps.length})
              </span>
              {status && status.killedApps > 0 && (
                <span className="text-[11px] text-amber-400">
                  {status.killedApps} closed
                </span>
              )}
            </div>

            <form
              className="mb-2.5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void addApp(appInput, locked);
                setAppInput("");
              }}
            >
              <input
                type="text"
                value={appInput}
                onChange={(e) => setAppInput(e.target.value)}
                placeholder="e.g. steam.exe, SystemSettings.exe"
                className="flex-1 rounded-lg border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-100 placeholder-neutral-600 outline-none focus:border-amber-400/60"
              />
              <button
                type="submit"
                className="flex cursor-pointer items-center gap-1 rounded-lg bg-neutral-100 px-3 py-1.5 text-xs font-medium text-neutral-950 hover:bg-neutral-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>

            {desktop && (
              <div className="mb-2.5 flex items-center gap-2">
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      void addApp(e.target.value, locked);
                      e.target.value = "";
                    }
                  }}
                  className="flex-1 rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-xs text-neutral-300 outline-none focus:border-amber-400/60"
                >
                  <option value="" disabled>
                    {loadingApps
                      ? "Scanning running apps..."
                      : "Pick a running app to block..."}
                  </option>
                  {runningApps.map((a) => (
                    <option key={a.pid} value={a.name}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void fetchRunningApps()}
                  title="Refresh running apps"
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-neutral-800 bg-neutral-900 text-neutral-400 hover:text-neutral-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {apps.map((app) => (
                <span
                  key={app}
                  className="inline-flex items-center gap-1.5 rounded-full border border-neutral-800 bg-neutral-900/80 px-2.5 py-1 text-xs text-neutral-300"
                >
                  {app}
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => void removeApp(app, locked)}
                      aria-label={`Remove ${app}`}
                      className="cursor-pointer text-neutral-500 hover:text-neutral-200"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
