# wiki

Personal technical notes, labs and blog posts, served at https://wiki.cdivriotis97.eu.

Built with [Astro Starlight](https://starlight.astro.build). This repo replaces the former MkDocs-Material site (`cdivriotis97/ganymede`).

## Conventions

- Pages live in `src/content/docs/guides/<cookbook>/`. The sidebar is generated from the folders:
  set `sidebar.order` in the frontmatter (Useful Commands first, Troubleshooting last at `99`).
- Every page has a `title` (Title Case) and a `description`.
- Headings start at `##`, go down one level at a time, are not numbered, not bold, no trailing colon.
- Moving or renaming a page: add a redirect in `astro.config.mjs`.

Checked on every pull request by `.github/workflows/lint.yml`: heading rules (markdownlint,
`.markdownlint-cli2.jsonc`) and internal links and anchors of the built site (`.github/scripts/check-links.py`).
