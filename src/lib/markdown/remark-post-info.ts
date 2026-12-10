// Notes in the front matter what the layout needs to know about a post's
// text: whether it starts with a letter (`startsWithLetter`, for the drop
// cap, whose font only has A to Z), whether it has maths (`hasMath`, for the
// KaTeX stylesheet), and a plain-text summary (`summary`, for feeds and the
// description): the opening paragraphs, up to about SUMMARY_WORDS words.
// Also the site's pages it links to (`links`).
import type { Root } from "mdast";
import type { Node, Parent } from "unist";
import { toString } from "mdast-util-to-string";
import { visit } from "unist-util-visit";
import type { VFile } from "vfile";

const SUMMARY_WORDS = 70;

// A node's text as a reader sees it. Components render nothing here, so an
// <Age born="…" /> (src/components/Age.astro) is counted out to its number.
function text(node: Node): string {
  if (node.type === "mdxJsxTextElement" && (node as { name?: string }).name === "Age") {
    const attr = (node as unknown as { attributes: { name?: string; value?: unknown }[] }).attributes.find((a) => a.name === "born");
    const [y, m, d] = String(attr?.value ?? "").split("-").map(Number);
    const today = new Date();
    const had = today.getMonth() + 1 > m || (today.getMonth() + 1 === m && today.getDate() >= d);
    return String(today.getFullYear() - y - (had ? 0 : 1));
  }
  if ("children" in node) return (node as Parent).children.map(text).join("");
  return toString(node);
}

export default function remarkPostInfo() {
  return (tree: Root, file: VFile) => {
    const frontmatter = (file.data.astro as { frontmatter?: Record<string, unknown> } | undefined)?.frontmatter;
    if (!frontmatter) return;

    // Everything a reader sees, which leaves out imports and exports.
    const shown = tree.children.filter((n) => !["mdxjsEsm", "yaml"].includes(n.type));
    frontmatter.startsWithLetter = /^\s*[A-Za-z]/.test(shown.map((n) => toString(n)).join(" "));

    let hasMath = false;
    visit(tree, ["math", "inlineMath"], () => {
      hasMath = true;
    });
    frontmatter.hasMath = hasMath;

    const paragraphs: string[] = [];
    let words = 0;
    for (const node of shown) {
      if (node.type !== "paragraph") continue;
      const plain = text(node).replace(/\s+/g, " ").trim();
      if (!plain) continue;
      paragraphs.push(plain);
      words += plain.split(" ").length;
      if (words >= SUMMARY_WORDS) break;
    }
    frontmatter.summary = paragraphs.join(" ");

    // The pages on the site it links to, for backlinks() in src/lib/posts.ts.
    const links = new Set<string>();
    visit(tree, "link", (node) => {
      if (node.url.startsWith("/")) links.add(node.url.replace(/[?#].*$/, "").replace(/(.)\/$/, "$1"));
    });
    frontmatter.links = [...links];
  };
}
