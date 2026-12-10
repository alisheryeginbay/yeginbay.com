// [[Wikilinks]] between pages. In MDX:
//
//   [[fsrs]]                       links to /fsrs, and reads as its title
//   [[Keeping My Attention]]       a page's title works too, in any case
//   [[fsrs|spaced repetition]]     reads as the text after the bar
//   [[fsrs#Stability]]             goes to a heading on the page
//
// A link to a page that doesn't exist, or to one that isn't built
// (`draft: true`) from one that is, fails the build. Inside a table, the bar
// must be written \|. They become ordinary links, which is how pages find
// what links to them (backlinks() in src/lib/posts.ts).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { slug } from "github-slugger";
import type { Link, PhrasingContent, Root } from "mdast";
import { SKIP, visit } from "unist-util-visit";
import type { VFile } from "vfile";
import { parse } from "yaml";
import { PAGES } from "../../site.ts";

const POSTS = path.join(process.cwd(), "content", "posts");

type Page = { url: string; title: string; draft: boolean };

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, "-");

// Every page, by its name and by its title. Read afresh for each file that
// has a wikilink, so that a page added while `astro dev` runs can be linked
// to at once. A post is content/posts/<name>.mdx or <name>/index.mdx.
function pages(): Map<string, Page> {
  const byKey = new Map<string, Page>();
  const add = (name: string, page: Page) => {
    byKey.set(key(name), page);
    byKey.set(key(page.title), page);
  };
  for (const { path: url, title } of PAGES) add(url.slice(1), { url, title, draft: false });
  for (const name of readdirSync(POSTS)) {
    const file = name.endsWith(".mdx") ? path.join(POSTS, name) : path.join(POSTS, name, "index.mdx");
    if (!existsSync(file)) continue;
    const id = name.replace(/\.mdx$/, "");
    const fm = parse(readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "") ?? {};
    add(id, { url: `/${id}`, title: String(fm.title ?? id), draft: fm.draft === true });
  }
  return byKey;
}

const WIKILINK = /\[\[([^[\]|#]+)(?:#([^[\]|]*))?(?:\|([^[\]]+))?\]\]/g;

export default function remarkWikilinks() {
  return (tree: Root, file: VFile) => {
    let all: Map<string, Page> | undefined;
    const fromDraft = (file.data.astro as { frontmatter?: { draft?: boolean } } | undefined)?.frontmatter?.draft === true;

    visit(tree, "text", (node, index, parent) => {
      if (!parent || index === undefined || parent.type === "link" || !node.value.includes("[[")) return;

      const parts: PhrasingContent[] = [];
      let last = 0;
      for (const match of node.value.matchAll(WIKILINK)) {
        const [whole, target, heading, label] = match;
        all ??= pages();
        const page = all.get(key(target));
        if (!page) throw new Error(`${file.path}: [[${target}]] links to no page`);
        if (page.draft && !fromDraft) throw new Error(`${file.path}: [[${target}]] links to a draft, which isn't built`);

        if (match.index > last) parts.push({ type: "text", value: node.value.slice(last, match.index) });
        const link: Link = {
          type: "link",
          url: heading ? `${page.url}#${slug(heading)}` : page.url,
          children: [{ type: "text", value: label?.trim() ?? page.title }],
        };
        parts.push(link);
        last = match.index + whole.length;
      }
      if (!parts.length) return;
      if (last < node.value.length) parts.push({ type: "text", value: node.value.slice(last) });
      parent.children.splice(index, 1, ...parts);
      return [SKIP, index + parts.length];
    });
  };
}
