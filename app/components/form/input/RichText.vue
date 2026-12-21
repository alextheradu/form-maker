<script setup lang="ts">
// Formatted text. Saved as markdown.
import { EditorContent, useEditor } from "@tiptap/vue-3";
import StarterKit from "@tiptap/starter-kit";
import type { FormField } from "#shared/forms/types";
import { renderMarkdown } from "#shared/forms/markdown";
import { toMarkdown } from "../richtext";

const props = defineProps<{ field: FormField; modelValue: unknown; disabled?: boolean; inputId: string; invalid?: boolean; describedBy?: string }>();
const emit = defineEmits<{ "update:modelValue": [string]; blur: [] }>();
let mine = typeof props.modelValue === "string" ? props.modelValue : "";

const editor = useEditor({
  extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, codeBlock: false, horizontalRule: false, underline: false, link: { openOnClick: false, defaultProtocol: "https", protocols: ["http", "https", "mailto"] } })],
  content: renderMarkdown(mine),
  editable: !props.disabled,
  editorProps: { attributes: { id: props.inputId, class: "fw-md", role: "textbox", "aria-multiline": "true", "aria-labelledby": `${props.inputId}-label` } },
  onUpdate: ({ editor: e }) => {
    mine = toMarkdown(e.getJSON());
    emit("update:modelValue", mine);
  },
  onBlur: () => emit("blur"),
});
// Answers can arrive later, from a saved draft.
watch(
  () => props.modelValue,
  (v) => {
    if (typeof v === "string" && v !== mine) {
      mine = v;
      editor.value?.commands.setContent(renderMarkdown(v), { emitUpdate: false });
    }
  },
);

function link() {
  const current = editor.value!.getAttributes("link").href as string | undefined;
  const url = window.prompt("Link", current ?? "https://");
  if (url === null) return;
  const chain = editor.value!.chain().focus().extendMarkRange("link");
  if (/^(https?:\/\/|mailto:)\S+$/.test(url)) chain.setLink({ href: url }).run();
  else chain.unsetLink().run();
}
const tools = [
  { icon: "i-lucide-bold", label: "Bold", on: "bold", run: () => editor.value!.chain().focus().toggleBold().run() },
  { icon: "i-lucide-italic", label: "Italic", on: "italic", run: () => editor.value!.chain().focus().toggleItalic().run() },
  { icon: "i-lucide-strikethrough", label: "Strikethrough", on: "strike", run: () => editor.value!.chain().focus().toggleStrike().run() },
  { icon: "i-lucide-heading", label: "Heading", on: "heading", run: () => editor.value!.chain().focus().toggleHeading({ level: 2 }).run() },
  { icon: "i-lucide-list", label: "Bulleted list", on: "bulletList", run: () => editor.value!.chain().focus().toggleBulletList().run() },
  { icon: "i-lucide-list-ordered", label: "Numbered list", on: "orderedList", run: () => editor.value!.chain().focus().toggleOrderedList().run() },
  { icon: "i-lucide-text-quote", label: "Quote", on: "blockquote", run: () => editor.value!.chain().focus().toggleBlockquote().run() },
  { icon: "i-lucide-link", label: "Link", on: "link", run: link },
];
</script>

<template>
  <div class="fw-input fw-rich" :aria-invalid="invalid">
    <div class="fw-rich-tools" role="toolbar" aria-label="Formatting">
      <button v-for="t in tools" :key="t.on" type="button" :aria-label="t.label" :title="t.label" :aria-pressed="editor?.isActive(t.on) ?? false" :disabled="disabled" @mousedown.prevent @click="t.run()"><UIcon :name="t.icon" /></button>
    </div>
    <EditorContent :editor="editor" class="fw-rich-text" />
  </div>
</template>
