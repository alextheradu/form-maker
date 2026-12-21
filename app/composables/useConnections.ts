// Accounts this form is connected to, shared by the Integrate tab and field settings.
import type { IntegrationType, IntegrationView } from "#shared/integrations";

export function useConnections(formId: string) {
  const all = useState<IntegrationView[] | null>(`connections-${formId}`, () => null);
  const refresh = async () => void (all.value = (await api<{ integrations: IntegrationView[] }>(`/api/forms/${formId}/integrations`, { toast: false })).integrations);
  const of = (type: IntegrationType) => (all.value ?? []).filter((i) => i.type === type);
  return { all, of, refresh };
}
