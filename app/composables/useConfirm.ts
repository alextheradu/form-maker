import ConfirmDialog from "~/components/ConfirmDialog.vue";

export type ConfirmOptions = {
  title: string;
  body?: string;
  confirm?: string;
  danger?: boolean;
  /** Ask for text too. With `match`, the button unlocks once the text equals it. */
  input?: { label: string; value?: string; placeholder?: string; match?: string };
};

/** Opens a dialog. `ask` resolves to true or false; `prompt` to the text, or null when cancelled. */
export function useConfirm() {
  const overlay = useOverlay();
  const show = (o: ConfirmOptions) => overlay.create(ConfirmDialog, { destroyOnClose: true }).open(o).result;
  return {
    ask: async (o: Omit<ConfirmOptions, "input">) => (await show(o)) === true,
    prompt: async (o: ConfirmOptions & Required<Pick<ConfirmOptions, "input">>) => {
      const v = await show(o);
      return typeof v === "string" ? v : null;
    },
  };
}
