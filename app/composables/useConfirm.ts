type Ask = { title: string; body?: string; confirm?: string; danger?: boolean; input?: { label: string; value?: string; placeholder?: string } };
type Pending = Ask & { resolve: (v: string | boolean | null) => void };

/** `await confirm({...})` → true/false, or the typed text when `input` is given (null if cancelled). */
export function useConfirm() {
  const pending = useState<Pending | null>("confirm", () => null);
  const confirm = (ask: Ask) => new Promise<string | boolean | null>((resolve) => (pending.value = { ...ask, resolve }));
  return { pending, confirm };
}
