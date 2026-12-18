"""Extend Quarto's sitemap after the standalone tools have been copied."""

import os
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote
from xml.etree import ElementTree as ET

NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
SITE = Path(os.environ.get("QUARTO_PROJECT_OUTPUT_DIR", "_site"))
# These public routes are served separately from Quarto on the same domain.
EXTRA_ROUTES = ("kmapgameee/", "exercises", "dailydie/")


class RobotsMeta(HTMLParser):
    noindex = False

    def handle_starttag(self, tag, attrs):
        if tag == "meta":
            meta = dict(attrs)
            if (meta.get("name") or "").lower() == "robots":
                rules = (meta.get("content") or "").lower().replace(",", " ").split()
                if "noindex" in rules or "none" in rules:
                    self.noindex = True


def indexable(page):
    if not page.is_file():
        return False
    if page.suffix == ".html":
        # Some simulators embed large fonts and scripts. Parse only candidate heads.
        with page.open("rb") as html:
            head = bytearray()
            for line in html:
                head.extend(line)
                if b"</head>" in line.lower():
                    break
        if b"robots" not in head.lower():
            return True
        parser = RobotsMeta()
        parser.feed(head.decode("utf-8", errors="replace"))
        return not parser.noindex
    return True


def main():
    sitemap = SITE / "sitemap.xml"
    robots = (SITE / "robots.txt").read_text(encoding="utf-8")
    base = next(line.split(":", 1)[1].strip() for line in robots.splitlines()
                if line.lower().startswith("sitemap:")).removesuffix("sitemap.xml")
    entries = {}

    def add(relative, lastmod=None):
        if indexable(SITE / relative):
            path = relative.as_posix()
            if relative.name == "index.html":
                path = path.removesuffix("index.html")
            entries[base + quote(path)] = lastmod

    # Start with Quarto's published pages, respecting drafts and review-only pages.
    for entry in ET.parse(sitemap).iter(f"{{{NS}}}url"):
        url = entry.findtext(f"{{{NS}}}loc")
        if not url.startswith(base):
            raise ValueError(f"Check site-url and robots.txt: unexpected URL {url}")
        path = unquote(url[len(base):])
        if not path or path.endswith("/"):
            path += "index.html"
        if path.endswith((".html", ".pdf")) and path != "404.html":
            add(Path(path), entry.findtext(f"{{{NS}}}lastmod"))

    # Match deployed files to their sources, excluding verification and embed HTML.
    for source in Path("static_apps").glob("*.html"):
        add(Path(source.name))
    for source in Path("static_apps").glob("*/index.html"):
        add(source.relative_to("static_apps"))
    for pdf in (SITE / "pages").rglob("*.pdf"):
        add(pdf.relative_to(SITE))
    for route in EXTRA_ROUTES:
        entries[base + route] = None

    root = ET.Element("urlset", xmlns=NS)
    for url, lastmod in sorted(entries.items()):
        entry = ET.SubElement(root, "url")
        ET.SubElement(entry, "loc").text = url
        if lastmod:
            ET.SubElement(entry, "lastmod").text = lastmod
    ET.indent(root)
    ET.ElementTree(root).write(sitemap, encoding="utf-8", xml_declaration=True)
    print(f"Published {len(entries)} URLs in {sitemap}")


if __name__ == "__main__":
    main()
