#!/usr/bin/env python3
"""Check the internal links of the built site: every link to a page of the wiki must point to an
existing page, and every #anchor to an existing id on that page. External links are not checked.

Usage: check-links.py dist
"""
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids, self.links = set(), []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a" and attrs.get("name"):
            self.ids.add(attrs["name"])
        if tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])
        if tag == "img" and attrs.get("src"):
            self.links.append(attrs["src"])


def target_file(root, page, path):
    """File served for `path` (relative to `page`), or None if there is none."""
    base = root if path.startswith("/") else page.parent
    candidate = (base / path.lstrip("/")).resolve()
    for file in (candidate, candidate / "index.html", candidate.with_suffix(".html")):
        if file.is_file():
            return file
    return None


def main(root):
    root = Path(root).resolve()
    pages = {}
    for html in root.rglob("*.html"):
        parser = Page()
        parser.feed(html.read_text(encoding="utf-8", errors="replace"))
        pages[html] = parser

    errors = 0
    for html, parser in sorted(pages.items()):
        for link in parser.links:
            url = urlsplit(link)
            if url.scheme or url.netloc or link.startswith(("mailto:", "tel:", "javascript:", "data:")):
                continue  # external
            target = target_file(root, html, unquote(url.path)) if url.path else html
            where = "/" + str(html.relative_to(root))
            if target is None:
                print(f"{where}: broken link {link}")
                errors += 1
            elif url.fragment and target.suffix == ".html":
                if unquote(url.fragment) not in pages[target].ids:
                    print(f"{where}: missing anchor {link}")
                    errors += 1

    print(f"{len(pages)} pages checked, {errors} broken link(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "dist"))
