import os, json, re

scratch = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/45643674-5095-4be5-8c7f-23184ce750c7/scratch"
site_dir = "/home/antigravity/gem-literature-portal/site"
data_dir = os.path.join(site_dir, "data")
os.makedirs(data_dir, exist_ok=True)

# 1. Load image map + local backup manifest
img_map = json.load(open(os.path.join(scratch, "article_images.json"), encoding="utf-8"))
manifest_p = os.path.join(data_dir, "images_manifest.json")
local_manifest = json.load(open(manifest_p, encoding="utf-8")) if os.path.exists(manifest_p) else {}
print(f"Loaded img_map ({len(img_map)} pages), local_manifest ({len(local_manifest)} backed-up images)")

# 2. Load all 233 translated TC markdown articles
sources = [
    ("02_紅寶石_Ruby", os.path.join(scratch, "phase1_ruby", "tc")),
    ("03_藍寶石_Sapphire", os.path.join(scratch, "sapphire_md", "tc")),
]
other_base = os.path.join(scratch, "all_other_md")
for d in sorted(os.listdir(other_base)):
    tc = os.path.join(other_base, d, "tc")
    if os.path.isdir(tc):
        sources.append((d, tc))

def detect_inst(fn, text):
    prefix = fn.split("_")[0]
    known = {"GIA","SSEF","GUILD","Lotus","AGL","GRS","AIGS","CGL","GIT","DSEF","CISGEM","LMHC","Gem-A","Gübelin","Gubelin","CUG-JoGG"}
    if prefix in known:
        return "Gübelin" if prefix == "Gubelin" else prefix
    m = re.search(r"\*\*機構來源\*\*[：:]\s*([^\n]+)", text)
    if m:
        return m.group(1).strip().split()[0][:16]
    return prefix[:12]

def detect_year(fn, text):
    m = re.search(r"\b(19\d\d|20[0-2]\d)\b", fn)
    if m: return m.group(1)
    m2 = re.search(r"\*\*年份／日期\*\*[：:]\s*(\d{4})", text)
    if m2: return m2.group(1)
    return ""

def extract_title(fn, text):
    for line in text.splitlines():
        ls = line.strip()
        if ls.startswith("# "):
            return ls[2:].strip()
    return fn.replace(".md", "").replace("_", " ")

def extract_url(text):
    m = re.search(r"\*\*原文連結\*\*[：:]\s*(https?://\S+)", text)
    return m.group(1).strip() if m else ""

TAG_RULES = [
    ("產地", r"產地|抹谷|喀什米爾|莫三比克|尚比亞|坦尚尼亞|斯里蘭卡|馬達加斯加|緬甸|哥倫比亞|巴基斯坦|阿富汗|瓜地馬拉|衣索比亞|越南|泰國|塔吉克|俄羅斯|新疆|陝西|阿肯色|諸暨|origin|provenance"),
    ("熱處理／優化", r"熱處理|無燒|有燒|低溫|高溫|鈹擴散|擴散|玻璃充填|鉛玻璃|注油|染色|鍍膜|輻照|PHT|HPHT|處理|優化|heated|unheated|diffusion|oil|coating|irradiation"),
    ("內含物", r"內含物|金紅石|絲狀|針狀|鋯石|方解石|雲母|石墨|尖晶石|磷灰石|黃鐵礦|鉻鐵礦|榍石|矽硼鎂鋁石|鐵橄欖石|氣液|三相|達碧茲|負晶|生長紋|inclusion|silk|trapiche"),
    ("光譜 FTIR/Raman", r"FTIR|紅外|拉曼|Raman|UV-Vis|光致發光|PL|EDXRF|LA-ICP-MS|cm⁻¹|cm-1|3309|3042|3107|nm|螢光|磷光|光譜"),
    ("合成／仿品", r"合成|實驗室培育|CVD|焰熔法|助熔劑|水熱法|仿品|拼合|玻璃|人造|synthetic|lab[- ]grown|assembled|imitation"),
    ("拍賣／市場", r"拍賣|成交|價格|市場|紀錄|歷史|收藏|書籍|報告|auction|market|record|history"),
]

articles = []
for var, p in sources:
    for fn in sorted(os.listdir(p)):
        if not fn.endswith(".md"): continue
        fp = os.path.join(p, fn)
        txt = open(fp, encoding="utf-8", errors="replace").read()
        url = extract_url(txt)
        raw_imgs = img_map.get(url, []) if url else []
        # Attach local backup path when available
        imgs = []
        for im in raw_imgs:
            src = im["src"]
            lm = local_manifest.get(src)
            if lm:
                imgs.append({"local": lm["local"], "orig": src, "alt": im.get("alt", "")})
            elif not local_manifest:
                imgs.append({"local": "", "orig": src, "alt": im.get("alt", "")})
        # Extract snippet
        body_lines = []
        for ln in txt.splitlines():
            s = ln.strip()
            if not s or s.startswith("#") or s.startswith("- **") or s == "---" or s.startswith("!["):
                continue
            body_lines.append(re.sub(r"[*`]", "", s))
            if len(" ".join(body_lines)) > 160:
                break
        articles.append({
            "id": len(articles),
            "v": var,
            "vs": var.split("_", 1)[1].split("_")[0] if "_" in var else var,
            "fn": fn,
            "t": extract_title(fn, txt),
            "i": detect_inst(fn, txt),
            "y": detect_year(fn, txt),
            "u": url,
            "tags": [tn for tn, pat in TAG_RULES if re.search(pat, txt, re.I)],
            "sz": os.path.getsize(fp),
            "sn": " ".join(body_lines)[:150],
            "imgs": imgs,
            "md": txt,
        })

full_count = sum(1 for a in articles if a["sz"] >= 3072)
img_mb = round(sum(v.get("kb", 0) for v in local_manifest.values()) / 1024, 1)
with open(os.path.join(data_dir, "articles.json"), "w", encoding="utf-8") as f:
    json.dump({
        "articles": articles,
        "full_count": full_count,
        "local_img_count": len(local_manifest),
        "img_mb": img_mb
    }, f, ensure_ascii=False)

# 3. Cheat sheets (extract cleanly from build_unified_hub.py or embed directly)
hub_py = open(os.path.join(scratch, "build_unified_hub.py"), encoding="utf-8").read()
ns = {"os": os, "json": json, "re": re, "base64": __import__("base64"), "html_lib": __import__("html")}
# Extract cheat_sheets & mislabeled blocks directly via regex eval
cs_m = re.search(r"cheat_sheets\s*=\s*(\[[\s\S]*?\n\])\n\nmislabeled", hub_py)
cheat_sheets = eval(cs_m.group(1)) if cs_m else []
with open(os.path.join(data_dir, "cheats.json"), "w", encoding="utf-8") as f:
    json.dump(cheat_sheets, f, ensure_ascii=False, indent=2)

# 4. Deep-translated 3 long-form PDFs (referencing site/deep_crops/*.jpg)
deep_dir = os.path.join(scratch, "deep_pdfs")
deep_papers = [
    {"id": "longido", "title": "坦尚尼亞 Longido 紅寶石完整深度研究（23 頁）",
     "subtitle": "Longido Ruby Deposit, Tanzania — Geological Background, Inclusions, Spectroscopy & Chemistry",
     "md": open(os.path.join(deep_dir, "2024_longido_tc.md"), encoding="utf-8").read(),
     "imgs": [{"src": "deep_crops/longido_p1.jpg", "cap": "原頁 1：Longido 紅寶石論文首頁"},
              {"src": "deep_crops/longido_p12.jpg", "cap": "原頁 12：內含物顯微特徵"},
              {"src": "deep_crops/longido_p15.jpg", "cap": "原頁 15：光譜與數據圖表"}]},
    {"id": "batakundi", "title": "GIA 曼谷：巴基斯坦 Batakundi/Basil 區紫粉紅藍寶石研究（34 頁）",
     "subtitle": "Sapphires Reportedly from Batakundi/Basil area — Preliminary Examination & Central Asia Comparison",
     "md": open(os.path.join(deep_dir, "gia_batakundi_tc.md"), encoding="utf-8").read(),
     "imgs": [{"src": "deep_crops/batakundi_p1.jpg", "cap": "原頁 1：Batakundi-Basil 樣本總覽"},
              {"src": "deep_crops/batakundi_p11.jpg", "cap": "原頁 11：內含物對照影像"},
              {"src": "deep_crops/batakundi_p21.jpg", "cap": "原頁 21：光譜與化學比較"}]},
    {"id": "petrol", "title": "「石油水晶」高解析度 X 光 micro-CT、紅外與拉曼專題（8 頁）",
     "subtitle": "Characterisation of Inclusions in ‘Petroleum Quartz’ with X-ray micro-CT, IR and Raman",
     "md": open(os.path.join(deep_dir, "petroleum_quartz_tc.md"), encoding="utf-8").read(),
     "imgs": [{"src": "deep_crops/petrol_p1.jpg", "cap": "原頁 1：JoG 39(6) 專題論文首頁"},
              {"src": "deep_crops/petrol_p4.jpg", "cap": "原頁 4：micro-CT 三維影像"},
              {"src": "deep_crops/petrol_p6.jpg", "cap": "原頁 6：FTIR / 拉曼特徵圖譜"}]},
]
with open(os.path.join(data_dir, "deep.json"), "w", encoding="utf-8") as f:
    json.dump(deep_papers, f, ensure_ascii=False)

# 5. 165 Journals + 6 GUILD Chinese annual reports + 5 Mislabeled PDFs
audit = json.load(open(os.path.join(scratch, "remaining_pdf_audit.json"), encoding="utf-8"))
journals = []
seen_j = set()
for p in audit["16_綜合期刊與通論_General"]["pdfs"]:
    name = p["name"]
    key = (name, p["mb"])
    if key in seen_j: continue
    seen_j.add(key)
    ym = re.search(r"^(20\d\d)", name)
    year = ym.group(1) if ym else ""
    if "Gem-A" in name and "JoG" in name: inst = "Gem-A《寶石學期刊》JoG"
    elif "Gem-A" in name: inst = "Gem-A《Gems & Jewellery》"
    elif "GIA" in name: inst = "GIA《G&G》"
    elif "SSEF" in name: inst = "SSEF"
    elif "GUILD" in name or "吉尔德" in name: inst = "GUILD 市場報告"
    else: inst = "其他研究文獻"
    journals.append({"id": p["id"], "name": name, "year": year, "inst": inst, "mb": p["mb"]})
journals.sort(key=lambda x: (x["year"], x["inst"], x["name"]), reverse=True)

guild_reports = [
    {"year": "2023", "cat": "彩寶市場報告（40p）", "name": "2024_2023年吉尔德中国宝石市场报告.pdf", "mb": 19.14, "id": "1ey_DRUHEe9ZQXoRgm-MPPSgYp4EWNeuG"},
    {"year": "2024", "cat": "彩寶市場報告（39p）", "name": "2025_2024年GUILD中国彩色宝石市场报告.pdf", "mb": 25.47, "id": "1e6wqiOiN8IfjmntMj1f5EujAWSgAqFSd"},
    {"year": "2025", "cat": "彩寶市場報告（88p）", "name": "2026_2025年GUILD中国彩色宝石市场报告.pdf", "mb": 28.32, "id": "1ir9neYOWG3PH-dtBwF-MpJxVlJ_JlaR7"},
    {"year": "2023", "cat": "珍珠市場報告", "name": "2024_2023年吉尔德中国珍珠市场报告.pdf", "mb": 27.19, "id": "1YCvcikbTZjv0nwTaTYEDH0EQXgVfM4Un"},
    {"year": "2024", "cat": "珍珠市場報告", "name": "2025_2024年GUILD中国珍珠市场报告.pdf", "mb": 32.01, "id": "1gnMVPxDaJnJQnfthP1ajR82rKu_4T0bp"},
    {"year": "2025", "cat": "珍珠市場報告", "name": "2026_2025年GUILD中国珍珠市场报告.pdf", "mb": 19.76, "id": "1UPB0KEtqOhVEKAuVfz0RukTbWD9UQHwt"},
]

mis_m = re.search(r"mislabeled\s*=\s*(\[[\s\S]*?\n\])", hub_py)
mislabeled = eval(mis_m.group(1)) if mis_m else []

with open(os.path.join(data_dir, "journals.json"), "w", encoding="utf-8") as f:
    json.dump({"journals": journals, "guild_reports": guild_reports, "mislabeled": mislabeled}, f, ensure_ascii=False, indent=2)

print(f"BUILT DATA: articles={len(articles)} (full={full_count}), cheats={len(cheat_sheets)}, deep={len(deep_papers)}, journals={len(journals)} (deduped from 165)")
