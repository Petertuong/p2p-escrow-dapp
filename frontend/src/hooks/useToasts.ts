import { createContext, useContext } from "react";

export type ToastKind = "info" | "pending" | "success" | "error";
export type Toast = { id: number; kind: ToastKind; title: string; text: string; link?: string };

export type ToastApi = {
  push: (t: Omit<Toast, "id">) => number;
  update: (id: number, t: Partial<Omit<Toast, "id">>) => void;
  remove: (id: number) => void;
};

export const ToastContext = createContext<ToastApi | null>(null);

export function useToasts(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToasts must be used inside <ToastProvider>");
  return ctx;
}
