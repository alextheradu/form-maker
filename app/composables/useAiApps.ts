// AI apps connected to this account over MCP.
export type AiApp = { id: string; name: string; lastUsedAt: string | null; createdAt: string };
export function useAiApps() {
  const data = useState<{ address: string; apps: AiApp[] } | null>("ai-apps", () => null);
  const refresh = async () => void (data.value = await api<{ address: string; apps: AiApp[] }>("/api/me/apps", { toast: false }).catch(() => data.value));
  /** Open while someone is looking at how to connect one. */
  const open = useState("ai-apps-open", () => false);
  return { data, refresh, open };
}
