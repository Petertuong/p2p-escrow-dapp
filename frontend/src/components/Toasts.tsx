import { useCallback, useState, type ReactNode } from "react";
import { ToastContext, type Toast } from "../hooks/useToasts";

let nextId = 1;

/** Holds the list of notifications shown in the bottom-right corner. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const remove = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const update = useCallback(
    (id: number, patch: Partial<Omit<Toast, "id">>) => {
      setToasts((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      // Success messages disappear by themselves; errors stay until closed.
      if (patch.kind === "success") setTimeout(() => remove(id), 8000);
    },
    [remove],
  );

  const push = useCallback((t: Omit<Toast, "id">) => {
    const id = nextId++;
    setToasts((all) => [...all, { ...t, id }]);
    return id;
  }, []);

  return (
    <ToastContext.Provider value={{ push, update, remove }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <div className="toast-head">
              <strong>
                {t.kind === "pending" || t.kind === "info" ? <span className="spinner" /> : null}
                {t.title}
              </strong>
              <button className="link" onClick={() => remove(t.id)} aria-label="Close">
                ×
              </button>
            </div>
            <div>{t.text}</div>
            {t.link && (
              <a href={t.link} target="_blank" rel="noreferrer">
                View on Etherscan ↗
              </a>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
