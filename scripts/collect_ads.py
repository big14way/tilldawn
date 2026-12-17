#!/usr/bin/env python3
"""Collect public solar-package ads from Jiji.ng search pages.

Writes dev/ads-raw.json (not committed: the ad text belongs to the sellers).
Only reads public pages, one at a time, with a pause between requests.

    python3 scripts/collect_ads.py            # about 3 minutes
"""
import html
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

BASE = "https://jiji.ng"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
QUERIES = [
    "solar package", "solar system installation", "inverter lithium battery package",
    "solar inverter complete setup", "5kva solar", "3kva solar",
]
OUT = Path(__file__).resolve().parent.parent / "dev" / "ads-raw.json"


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8", errors="replace")


def strip_tags(s: str) -> str:
    s = re.sub(r"<br\s*/?>|</p>|</li>|</div>", "\n", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    return re.sub(r"[ \t]*\n\s*", "\n", re.sub(r"[ \t]+", " ", s)).strip()


def parse_ad(url: str, page: str) -> dict:
    title = html.unescape((re.search(r"<title>([^<]*)", page) or [None, ""])[1]).strip()
    price = re.search(r"Price:\s*₦\s*([\d,]+)", title)
    place = re.search(r"\[([^\]]+)\]\s*$", title)
    body = re.search(r'class="qa-description-text"[^>]*>(.*?)</(?:span|div)>\s*(?:<|$)', page, re.S)
    if not body:
        body = re.search(r'b-advert__description-text"[^>]*>(.*?)</div>', page, re.S)
    name = re.split(r"\s+-\s+[^-]*▷|\s*▷", title)[0].strip()
    return {
        "url": url,
        "title": name,
        "price_ngn": int(price[1].replace(",", "")) if price else None,
        "place": place[1] if place else None,
        "text": strip_tags(body[1]) if body else "",
        "read_on": date.today().isoformat(),
    }


def is_package(ad: dict) -> bool:
    t = ad["title"] + " " + ad["text"]
    return bool(
        ad["price_ngn"]
        and len(ad["text"]) > 150
        and re.search(r"inverter|kva|\bkw\b", t, re.I)
        and re.search(r"batter|kwh|\d\s*ah\b", ad["text"], re.I)
        and re.search(r"power|run|support|load|freezer|fan|tv|television", ad["text"], re.I)
    )


def main() -> None:
    links: list[str] = []
    for q in QUERIES:
        page = get(f"{BASE}/power-equipments?query={urllib.parse.quote(q)}")
        for href in re.findall(r'href="(/[^"?#]+\.html)', page):
            u = BASE + href
            if u not in links:
                links.append(u)
        print(f"{q!r}: {len(links)} links so far", file=sys.stderr)
        time.sleep(1)

    ads, seen = [], set()
    for i, u in enumerate(links, 1):
        try:
            ad = parse_ad(u, get(u))
        except Exception as e:  # one bad page must not stop the run
            print(f"skip {u}: {e}", file=sys.stderr)
            continue
        key = ad["text"][:120].lower()
        if is_package(ad) and key not in seen:
            seen.add(key)
            ads.append(ad)
        if i % 10 == 0:
            print(f"{i}/{len(links)} read, {len(ads)} packages", file=sys.stderr)
        time.sleep(0.7)

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(ads, ensure_ascii=False, indent=1))
    print(f"{len(ads)} package ads from {len(links)} links -> {OUT}")


if __name__ == "__main__":
    main()
