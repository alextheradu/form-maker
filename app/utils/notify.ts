// Toasts from anywhere, including after an await, where composables can't normally be used.
const toast = () => useNuxtApp().vueApp.runWithContext(() => useToast());

export const notifySuccess = (title: string) => toast().add({ title, color: "success", icon: "i-lucide-check" });
export const notifyInfo = (title: string) => toast().add({ title, color: "neutral", icon: "i-lucide-info" });
export const notifyError = (title: string) => toast().add({ title, color: "error", icon: "i-lucide-circle-alert", duration: 7000 });
