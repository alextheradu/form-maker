export default defineAppConfig({
  ui: {
    colors: { primary: "blue", neutral: "zinc" },
    button: { slots: { base: "font-medium cursor-pointer" }, defaultVariants: { size: "md" } },
    formField: { slots: { label: "font-medium text-default", description: "text-muted text-xs", help: "text-xs" }, defaultVariants: { size: "sm" } },
    input: { slots: { root: "w-full" }, defaultVariants: { size: "md" } },
    textarea: { slots: { root: "w-full" } },
    select: { slots: { base: "w-full" } },
    selectMenu: { slots: { base: "w-full" } },
    inputNumber: { slots: { root: "w-full" } },
    inputTags: { slots: { root: "w-full" } },
    // The selected pill is white on gray, not black.
    tabs: { compoundVariants: [{ color: "neutral", variant: "pill", class: { indicator: "bg-default shadow-xs", trigger: "data-[state=active]:text-highlighted" } }] },
    modal: { slots: { title: "text-base" } },
    slideover: { slots: { title: "text-base" } },
  },
});
