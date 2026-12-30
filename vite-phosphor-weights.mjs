/** The icon weights the app draws (`weight="..."` in src/, "regular" when absent). */
export const ICON_WEIGHTS = ["bold", "fill", "light", "regular"];

const ICON_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']@phosphor-icons\/react["'];?/g;
const WEIGHT_ENTRY = /\[\s*"(thin|light|regular|bold|fill|duotone)",[\s\S]*?\n {2}\](?:,|(?=\s*\]))/g;

/**
 * Production build only. A Phosphor icon module carries the drawings of all six
 * weights, and the package's entry point lists its 1,500 icons: this imports
 * each icon from its own file and leaves the weights nobody asks for out.
 */
export function phosphorWeights({ weights = ICON_WEIGHTS } = {}) {
  return {
    name: "wardrobe-phosphor-weights",
    apply: "build",
    enforce: "pre",
    transform(code, id) {
      const file = id.replaceAll("\\", "/").split("?")[0];
      if (file.includes("/@phosphor-icons/react/dist/defs/")) {
        return { code: code.replace(WEIGHT_ENTRY, (entry, weight) => (weights.includes(weight) ? entry : "")), map: null };
      }
      if (file.includes("/node_modules/") || !/\.jsx?$/.test(file) || !code.includes("@phosphor-icons/react")) return null;
      return {
        code: code.replace(ICON_IMPORT, (_, names) => names.split(",").map((name) => name.trim()).filter(Boolean)
          .map((name) => { const [icon] = name.split(/\s+as\s+/); return `import { ${name} } from "@phosphor-icons/react/dist/csr/${icon.replace(/Icon$/, "")}";`; }).join(" ")),
        map: null,
      };
    },
  };
}
