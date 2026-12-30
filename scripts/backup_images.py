import os, json, hashlib, io, time, urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image

scratch = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/45643674-5095-4be5-8c7f-23184ce750c7/scratch"
img_map_path = os.path.join(scratch, "article_images.json")
out_dir = "/home/antigravity/gem-literature-portal/site/images"
manifest_path = "/home/antigravity/gem-literature-portal/site/data/images_manifest.json"
os.makedirs(out_dir, exist_ok=True)
os.makedirs(os.path.dirname(manifest_path), exist_ok=True)

img_map = json.load(open(img_map_path, encoding="utf-8"))
unique_urls = {}
for page_url, imgs in img_map.items():
    for im in imgs:
        u = im["src"]
        if u not in unique_urls:
            unique_urls[u] = im.get("alt", "")

print("Total unique image URLs:", len(unique_urls))

def fetch_one(item):
    url, alt = item
    h = hashlib.md5(url.encode("utf-8")).hexdigest()[:12]
    fn = f"{h}.jpg"
    dst = os.path.join(out_dir, fn)
    if os.path.exists(dst) and os.path.getsize(dst) > 2000:
        try:
            with Image.open(dst) as im:
                return url, {"local": f"images/{fn}", "orig": url, "alt": alt, "w": im.width, "h": im.height, "kb": round(os.path.getsize(dst)/1024, 1)}
        except Exception:
            pass
    try:
        req = urllib.request.Request(url, headers={
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
            "Referer": "https://www.google.com/"
        })
        with urllib.request.urlopen(req, timeout=15) as r:
            raw = r.read()
        if len(raw) < 1500:
            return url, None
        im = Image.open(io.BytesIO(raw))
        # Skip tiny icons / banners / spacers
        if im.width < 140 or im.height < 100:
            return url, None
        if im.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", im.size, (255, 255, 255))
            if im.mode == "P":
                im = im.convert("RGBA")
            bg.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
            im = bg
        elif im.mode != "RGB":
            im = im.convert("RGB")
        if im.width > 960:
            nh = int(im.height * 960 / im.width)
            im = im.resize((960, nh), Image.LANCZOS)
        im.save(dst, "JPEG", quality=76, optimize=True)
        return url, {"local": f"images/{fn}", "orig": url, "alt": alt, "w": im.width, "h": im.height, "kb": round(os.path.getsize(dst)/1024, 1)}
    except Exception:
        return url, None

manifest = {}
ok, skipped = 0, 0
with ThreadPoolExecutor(max_workers=6) as ex:
    futs = [ex.submit(fetch_one, it) for it in unique_urls.items()]
    for i, fut in enumerate(as_completed(futs), 1):
        u, res = fut.result()
        if res:
            manifest[u] = res
            ok += 1
        else:
            skipped += 1
        if i % 150 == 0 or i == len(futs):
            print(f"Progress {i}/{len(futs)} | saved={ok} | skipped/small={skipped}")

with open(manifest_path, "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

total_mb = sum(v["kb"] for v in manifest.values()) / 1024
print(f"DONE! Saved {ok} images ({total_mb:.1f} MB) -> {manifest_path}")
