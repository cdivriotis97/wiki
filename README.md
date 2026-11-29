# wiki

Personal technical notes, labs and blog posts, served at https://wiki.cdivriotis97.eu.

Built with [Astro](https://astro.build) + [Starlight](https://starlight.astro.build).
This repo replaces the former MkDocs-Material site (`cdivriotis97/ganymede`).

## Writing

Pages live in `src/content/docs/` (Markdown `.md`, or `.mdx` when a page needs components).
The URL follows the path: `src/content/docs/guides/linux/ssh.md` → `/guides/linux/ssh/`.
Every page needs a `title` in its frontmatter (Starlight renders it as the H1, so do not repeat it with `#`).

```md
---
title: My page
description: Optional, used for SEO and search results
---

## First section
```

New pages must be added to the `sidebar` in `astro.config.mjs` to show up in the menu.

### MkDocs → Starlight cheat sheet

| MkDocs-Material | Starlight |
|---|---|
| `!!! note "Title"` + indented text | `:::note[Title]` … `:::` (also `tip`, `caution`, `danger`) |
| `=== "Tab"` | `<Tabs><TabItem label="Tab">…</TabItem></Tabs>` (`.mdx` only) |
| `[Text](url){ .md-button }` | `<LinkButton href="url">Text</LinkButton>` (`.mdx` only) |
| `{ width="300" }` on an image | wrap in `<div class="img-w300">` (see `src/styles/custom.css`) |
| `/// caption` | `<p class="caption">…</p>` |
| `$x$`, `$$…$$` (arithmatex) | same syntax (remark-math + KaTeX) |
| glightbox | built in: click an image to zoom (starlight-image-zoom) |
| links to `./page.md` | absolute links: `/guides/linux/ssh/` |
| images in `docs/assets/` | `src/assets/`, linked with a relative path (optimized at build) |

Components available in `.mdx`: see https://starlight.astro.build/components/using-components/

## Local preview

Requires Node 22+ (or Docker):

```bash
npm ci
npm run dev        # http://localhost:4321, live reload
npm run build      # static site in dist/
```

Without Node installed:

```bash
docker run --rm -it -p 4321:4321 -v "$PWD":/app -w /app node:24-alpine \
  sh -c 'npm ci && npx astro dev --host'
```

## Deployment

On every push to `main`, GitHub Actions (`.github/workflows/build.yml`) builds a container image
(static site + unprivileged nginx on port 8080) and pushes it to `ghcr.io/cdivriotis97/wiki`.
The k3s cluster runs that image; its manifests live in the `argocd` repo (`workloads/wiki`).
