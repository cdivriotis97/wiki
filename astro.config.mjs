// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import starlightImageZoom from 'starlight-image-zoom';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

// Sidebar groups, in the same order as the old MkDocs `nav:`.
const group = (label, dir, items) => ({
  label,
  collapsed: true,
  items: items.map(([text, slug]) => ({ label: text, slug: `guides/${dir}/${slug}` })),
});

export default defineConfig({
  site: 'https://wiki.cdivriotis97.eu',
  // The "Openshift Cookbook" became the "Kubernetes Cookbook": keep the old URLs working.
  redirects: {
    '/guides/openshift/troubleshooting': '/guides/kubernetes/troubleshooting',
    '/guides/openshift/tekton': '/guides/kubernetes/tekton',
    '/guides/openshift/commands': '/guides/kubernetes/commands',
    // Postfix moved from the Linux Cookbook to the Database Cookbook.
    '/guides/linux/postfix': '/guides/database/postfix',
  },
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
  },
  integrations: [
    starlight({
      title: 'Blog @cdivriotis97',
      description: 'Constantin Divriotis | Playground',
      logo: { src: './src/assets/man.png' },
      favicon: '/favicon.ico',
      pagination: false, // no Previous/Next links at the bottom of pages
      customCss: ['katex/dist/katex.min.css', './src/styles/custom.css'],
      plugins: [starlightImageZoom()], // replaces mkdocs-glightbox
      social: [
        { icon: 'github', label: 'GitHub', href: 'https://github.com/cdivriotis97' },
        { icon: 'mastodon', label: 'Mastodon', href: 'https://mastodon.social/@cdivriotis' },
      ],
      editLink: { baseUrl: 'https://github.com/cdivriotis97/wiki/edit/main/' },
      head: [
        // Favicons generated from src/assets/man.png (Firefox also requests /favicon.ico directly).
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
        group('Miscellaneous', 'miscellaneous', [
          ['My CV', 'cv'],
          ['My Notes', 'notes'],
          ['Quick Review - Logitech MX Keys Mini S & MX Master 3S', 'mx-series'],
        ]),
        group('AIX Cookbook', 'aix', [['Troubleshooting', 'troubleshooting'], ['Useful Commands', 'commands']]),
        group('Solaris Cookbook', 'solaris', [['Useful Commands', 'commands']]),
        group('Linux Cookbook', 'linux', [
          ['Steam on Linux', 'steam'],
          ['CoreOS', 'coreos'],
          ['Podman Quadlet', 'podman-quadlet'],
          ['Troubleshooting', 'troubleshooting'],
          ['Useful Commands', 'commands'],
          ['SSH', 'ssh'],
          ['Systemd', 'systemd'],
          ['KVM-QEMU-Libvirt', 'kvm-qemu-stack'],
          ["Use Let's encrypt with Nginx", 'lets-encrypt'],
          ['SSL-TLS cheatsheet', 'ssl_tls'],
          ['Scripts', 'scripts'],
        ]),
        group('Ansible Cookbook', 'ansible', [
          ['Useful Commands', 'commands'],
          ['Playbooks', 'playbooks'],
        ]),
        group('Storage Cookbook', 'storage', [
          ['Backup Configuration with Ansible', 'backup_with_ansible'],
          ['Troubleshooting', 'troubleshooting'],
        ]),
        group('Monitoring Cookbook', 'monitoring', [['Zabbix', 'zabbix']]),
        group('Network Cookbook', 'network', [
          ['Backup Configuration with Ansible', 'backup_with_ansible'],
          ['Network Cheatsheet', 'network-cheatsheet'],
          ['Brocade SAN Cheatsheet', 'brocade-cheatsheet'],
        ]),
        group('Database Cookbook', 'database', [
          ['InfluxDB', 'influxdb'],
          ['Postfix', 'postfix'],
        ]),
        group('Algorithms Cookbook', 'algorithm', [
          ['AlGoHome', 'algohome'],
          ['Dijkstra', 'dijkstra'],
          ['Decision Tree', 'decision_tree'],
          ['Random Forest', 'random_forest'],
        ]),
        group('Kubernetes Cookbook', 'kubernetes', [
          ['k3s + Argo CD on my VPS', 'k3s-argocd-vps'],
          ['OpenShift Troubleshooting', 'troubleshooting'],
          ['Tekton', 'tekton'],
          ['oc Cheatsheet', 'oc-cheatsheet'],
          ['OpenShift Useful Commands', 'commands'],
        ]),
      ],
    }),
  ],
});
