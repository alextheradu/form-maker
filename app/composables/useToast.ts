type Toast = { id: number; kind: "info" | "success" | "error"; text: string; action?: { label: string; run: () => void } };

let next = 1;
export function useToast() {
  const toasts = useState<Toast[]>("toasts", () => []);
  const push = (kind: Toast["kind"], text: string, opts: { action?: Toast["action"]; ms?: number } = {}) => {
    const id = next++;
    toasts.value = [...toasts.value.slice(-4), { id, kind, text, action: opts.action }];
    setTimeout(() => dismiss(id), opts.ms ?? (opts.action ? 7000 : kind === "error" ? 6000 : 3500));
    return id;
  };
  const dismiss = (id: number) => (toasts.value = toasts.value.filter((t) => t.id !== id));
  return {
    toasts,
    dismiss,
    info: (t: string, o?: { action?: Toast["action"]; ms?: number }) => push("info", t, o),
    success: (t: string, o?: { action?: Toast["action"]; ms?: number }) => push("success", t, o),
    error: (t: string, o?: { action?: Toast["action"]; ms?: number }) => push("error", t, o),
  };
}
