// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightImageZoom from 'starlight-image-zoom';
import starlightThemeNord from 'starlight-theme-nord';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

// Sidebar groups: pages come from each folder, sorted by `sidebar.order` in their frontmatter,
// labelled with their title (or `sidebar.label`). A new page shows up without touching this file.
const group = (label, dir) => ({ label, collapsed: true, items: [{ autogenerate: { directory: `guides/${dir}` } }] });

export default defineConfig({
  site: 'https://wiki.cdivriotis97.eu',
  // The "Openshift Cookbook" became the "Kubernetes Cookbook": keep the old URLs working.
  redirects: {
    '/guides/openshift/troubleshooting': '/guides/kubernetes/troubleshooting',
    '/guides/openshift/tekton': '/guides/kubernetes/tekton',
    '/guides/openshift/commands': '/guides/kubernetes/commands',
    // Postfix moved from the Linux Cookbook to the Database Cookbook.
    '/guides/linux/postfix': '/guides/database/postfix',
    // The backup pages moved to the Ansible Cookbook.
    '/guides/network/backup_with_ansible': '/guides/ansible/network-backup',
    '/guides/storage/backup_with_ansible': '/guides/ansible/storage-backup',
  },
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  },
  integrations: [
    starlight({
      title: 'Wiki @cdivriotis97',
      description: 'Constantin Divriotis | Playground',
      logo: { src: './src/assets/logo.png' },
      favicon: '/favicon.ico',
      pagination: false, // no Previous/Next links at the bottom of pages
      customCss: ['katex/dist/katex.min.css', './src/styles/custom.css'],
      // Nord theme (colors + Nord code highlighting), image zoom (replaces mkdocs-glightbox)
      plugins: [starlightThemeNord(), starlightImageZoom()],
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/cdivriotis97' },
        { icon: 'mastodon', label: 'Mastodon', href: 'https://mastodon.social/@cdivriotis' },
      ],
      editLink: { baseUrl: 'https://github.com/cdivriotis97/wiki/edit/main/' },
      lastUpdated: true, // date of the last git commit of each page (needs the git history in the build)
      head: [
        // Favicons generated from src/assets/logo.png (Firefox also requests /favicon.ico directly).
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' } },
        { tag: 'link', attrs: { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icon-192.png' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
        // Fonts: Inter + JetBrains Mono from Bunny Fonts (GDPR-friendly Google Fonts mirror)
        { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.bunny.net' } },
        {
          tag: 'link',
          attrs: { rel: 'stylesheet', href: 'https://fonts.bunny.net/css?family=inter:400,500,600,700|jetbrains-mono:400,600&display=swap' },
        },
        // GoatCounter analytics (was in overrides/main.html)
        {
          tag: 'script',
          attrs: { 'data-goatcounter': 'https://cdivriotis97.goatcounter.com/count', async: true, src: 'https://gc.zgo.at/count.js' },
        },
      ],
      components: { Footer: './src/components/Footer.astro' },
      sidebar: [
        { label: 'Home', slug: 'index' },
        group('Miscellaneous', 'miscellaneous'),
        group('AIX Cookbook', 'aix'),
        group('Solaris Cookbook', 'solaris'),
        group('Linux Cookbook', 'linux'),
        group('Ansible Cookbook', 'ansible'),
        group('Storage Cookbook', 'storage'),
        group('Monitoring Cookbook', 'monitoring'),
        group('Network Cookbook', 'network'),
        group('Database Cookbook', 'database'),
        group('Algorithms Cookbook', 'algorithm'),
        group('Kubernetes Cookbook', 'kubernetes'),
      ],
    }),
  ],
});
