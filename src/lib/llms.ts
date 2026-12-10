// The site for language models: /llms.txt, an index of the writing in
// Markdown (https://llmstxt.org), and /llms-full.txt, every listed post's
// source in one file.
import { readFile } from "node:fs/promises";
import { SITE } from "../site.ts";
import { isoDate } from "./dates.ts";
import { listedPosts, renderPost, type Post } from "./posts.ts";

const abs = (path: string) => new URL(path, SITE.url).href;
const text = (body: string) => new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });

// What a post is about: its description, or else its opening paragraphs.
export async function postDescription(post: Post): Promise<string> {
  return post.description ?? (await renderPost(post)).summary;
}

const meta = (post: Post) =>
  [`updated ${isoDate(post.lastmod)}`, post.tags.length > 0 && post.tags.join(", ")].filter(Boolean).join("; ");

export async function llmsTxt(): Promise<Response> {
  const rows = await Promise.all(
    (await listedPosts()).map(async (p) => {
      const description = (await postDescription(p)).replace(/\s+/g, " ").trim();
      return `- [${p.title}](${abs(p.sourceUrl)}) (${meta(p)})${description ? `: ${description}` : ""}`;
    }),
  );
  return text(`# ${SITE.title}

> ${SITE.description}

Every post is published as its source next to the page: ${abs("/about")} has its source at ${abs("/about.mdx")} (or ${abs("/about.md")}). Every listed post's source, in one file: ${abs("/llms-full.txt")}. The writing is under the licence at ${abs("/LICENSE")}.

## Pages

Every page, most recently updated first, each linking to its MDX source.

${rows.join("\n")}

## Optional

- [Home](${abs("/")}): who I am and what I'm working on
- [Books](${abs("/books")}): what I've read and am reading
- [Music](${abs("/music")}): what I'm listening to
- [RSS feed](${abs("/index.xml")})
- [Sitemap](${abs("/sitemap.xml")})
`);
}

// A post's source, without its front matter, which the header restates.
async function body(post: Post): Promise<string> {
  const source = await readFile(post.source, "utf8");
  return source.replace(/^---\n[\s\S]*?\n---\n/, "").trim();
}

export async function llmsFullTxt(): Promise<Response> {
  const posts = await listedPosts();
  const parts = await Promise.all(
    posts.map(async (p) => {
      const header = [
        `# ${p.title}`,
        "",
        `URL: ${abs(p.url)}`,
        `Source: ${abs(p.sourceUrl)}`,
        `Authors: ${p.authors.join(", ")}`,
        `Published: ${isoDate(p.date)}`,
        p.lastmod > p.date && `Updated: ${isoDate(p.lastmod)}`,
        p.tags.length > 0 && `Tags: ${p.tags.join(", ")}`,
      ].filter((line) => line !== false);
      return `${header.join("\n")}\n\n${await body(p)}`;
    }),
  );
  return text(`# ${SITE.title}: everything

> ${SITE.description} Every listed post, most recently updated first, as its MDX source. Posts are separated by a line of = signs.

${parts.join("\n\n" + "=".repeat(80) + "\n\n")}
`);
}
