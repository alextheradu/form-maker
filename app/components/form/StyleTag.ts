import { defineComponent, h } from "vue";

/**
 * Renders a <style> element (templates can't contain one directly). Uses innerHTML so the server
 * doesn't HTML-escape quotes inside CSS; the CSS itself is already sanitized (sanitizeCss strips
 * anything that could close the tag, and generated @font-face URLs can't contain quotes).
 */
export default defineComponent({
  name: "FormStyleTag",
  props: { css: { type: String, default: "" } },
  setup(props) {
    return () => (props.css ? h("style", { "data-fw-style": "", innerHTML: props.css.replace(/<\/?\s*style/gi, "") }) : null);
  },
});
