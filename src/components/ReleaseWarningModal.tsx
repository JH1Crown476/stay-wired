import { AlertTriangle, LockOpen, ShieldAlert, X } from "lucide-react";
import { useTimerStore } from "../store/timerStore";
import { useModalTransition } from "../utils/useModalTransition";

interface ReleaseWarningModalProps {
  open: boolean;
  onClose: () => void;
}

export function ReleaseWarningModal({
  open,
  onClose,
}: ReleaseWarningModalProps) {
  const { rendered, closing } = useModalTransition(open);
  const targetSessions = useTimerStore((s) => s.targetSessions);
  const completedInCommitment = useTimerStore((s) => s.completedInCommitment);
  const releaseCommitment = useTimerStore((s) => s.releaseCommitment);

  if (!rendered) return null;

  const remaining = Math.max(0, targetSessions - completedInCommitment);

  return (
    <div
      className={`${closing ? "animate-backdrop-out" : "animate-backdrop-in"} fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm`}
      onClick={onClose}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="release-warning-title"
        className={`${closing ? "animate-modal-out" : "animate-modal-in"} w-full max-w-md overflow-hidden rounded-2xl border border-red-500/30 bg-neutral-950 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-red-500/20 bg-red-500/10 px-5 py-3.5">
          <div className="flex items-center gap-2 text-red-300">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            <h2 id="release-warning-title" className="text-sm font-semibold">
              Release Pomodoro Commitment?
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cancel"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
            <p className="text-xs leading-relaxed text-amber-200">
              You still have{" "}
              <strong className="font-semibold text-amber-100">
                {remaining} of {targetSessions}
              </strong>{" "}
              focus {remaining === 1 ? "session" : "sessions"} remaining.
              Releasing early will immediately lift website and app blocking.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-full bg-neutral-100 px-4 py-2 text-xs font-semibold text-neutral-950 hover:bg-neutral-200"
            >
              Keep Going
            </button>
            <button
              type="button"
              onClick={() => {
                releaseCommitment();
                onClose();
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-full border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-medium text-red-300 hover:bg-red-500/25"
            >
              <LockOpen className="h-3.5 w-3.5" />
              Release &amp; Unblock
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
