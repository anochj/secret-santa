// Prompt files are imported as text: `import p from "./x.md" with { type: "text" }`.
declare module "*.md" {
  const content: string;
  export default content;
}
