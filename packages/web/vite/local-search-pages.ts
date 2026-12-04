import type { Plugin, ResolvedConfig } from "vite";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { localSearchPages } from "../src/web/lib/local-search-copy";

const origin = "https://www.in360view.co.uk";
const escape = (text: string) => text.replace(/[&<>"']/g, c =>
  ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]!)
);

export function localSearchPagesPlugin(): Plugin {
  let config: ResolvedConfig;
  return {
    name: "in360view-local-search-pages",
    apply: "build",
    configResolved(value) { config = value; },
    async closeBundle() {
      if (config.build.ssr) return;
      const out = resolve(config.root, config.build.outDir);
      const index = await readFile(resolve(out, "index.html"), "utf8");
      const folder = resolve(out, "_local");
      await mkdir(folder, { recursive: true });
      await Promise.all(Object.entries(localSearchPages).map(async ([slug, data]) => {
        const title = escape(data.title + " | In360View");
        const description = escape(data.description);
        const canonical = origin + "/areas/" + slug;
        const html = index
          .replace(/<title>[^<]*<\/title>/, () => '<title>' + title + '</title>\n<link rel="canonical" href="' + canonical + '">')
          .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/, (_, start) => start + description)
          .replace(/(<meta (?:name|property)="(?:og:title|twitter:title)" content=")[^"]*/, (_, start) => start + title)
          .replace(/(<meta property="og:url" content=")[^"]*/, (_, start) => start + canonical)
          .replace('<div id="root"></div>', () => '<div id="root"><main><h1>' + escape(data.title)
            + '</h1><p>' + description + '</p><p>' + escape(data.agencyNote)
            + '</p><p><a href="/prices">Get an instant estimate</a> · <a href="/sample-reports">View sample reports</a>'
            + ' · <a href="/letting-agents">Services for letting agents</a></p></main></div>');
        if (!html.includes('<h1>') || !html.includes('href="' + canonical + '"')) {
          throw new Error("Could not generate local search page for " + slug);
        }
        await writeFile(resolve(folder, slug + ".html"), html);
      }));
    },
  };
}
