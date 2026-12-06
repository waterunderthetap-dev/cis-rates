#!/usr/bin/env python3
"""CIS Rates: официальные курсы ЦБ + мировые пары + крипта. Без API-ключей."""
import json, os, re, time, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta

def raw(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; cis-rates/1.0)"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode()
def get(url): return json.loads(raw(url))

COUNTRIES = {  # код: (флаг, название, валюта, символ)
 "UZ":("🇺🇿","Узбекистан","UZS","сум"), "RU":("🇷🇺","Россия","RUB","₽"),
 "KZ":("🇰🇿","Казахстан","KZT","₸"),  "UA":("🇺🇦","Украина","UAH","₴"),
 "BY":("🇧🇾","Беларусь","BYN","Br"),  "AM":("🇦🇲","Армения","AMD","֏"),
 "AZ":("🇦🇿","Азербайджан","AZN","₼"),"GE":("🇬🇪","Грузия","GEL","₾"),
 "KG":("🇰🇬","Кыргызстан","KGS","сом"),"TJ":("🇹🇯","Таджикистан","TJS","сомони"),
 "MD":("🇲🇩","Молдова","MDL","лей"),  "TM":("🇹🇲","Туркменистан","TMT","манат"),
}
EUROPE = {  # Европа (EU = еврозона)
 "EU":("🇪🇺","Еврозона","EUR","€"), "PL":("🇵🇱","Польша","PLN","zł"), "CZ":("🇨🇿","Чехия","CZK","Kč"),
 "HU":("🇭🇺","Венгрия","HUF","Ft"), "RO":("🇷🇴","Румыния","RON","lei"), "BG":("🇧🇬","Болгария","BGN","лв"),
 "CH":("🇨🇭","Швейцария","CHF","Fr"), "GB":("🇬🇧","Британия","GBP","£"), "SE":("🇸🇪","Швеция","SEK","kr"),
 "NO":("🇳🇴","Норвегия","NOK","kr"), "DK":("🇩🇰","Дания","DKK","kr"), "RS":("🇷🇸","Сербия","RSD","дин"),
}
REGION = {k:"cis" for k in COUNTRIES}; REGION.update({k:"eu" for k in EUROPE}); COUNTRIES.update(EUROPE)
EXTRA = ["USD","EUR","CNY","TRY","AED","GBP","PLN","CZK","HUF","RON","BGN","CHF","SEK","NOK","DKK","RSD","JPY","KRW"]
out = {"updated": datetime.now(timezone.utc).isoformat(), "countries": {k:{"flag":v[0],"name":v[1],"cur":v[2],"sym":v[3],"region":REGION[k]} for k,v in COUNTRIES.items()},
       "world": {}, "official": {}, "crypto": []}

# 1. Мировые курсы (USD base) — основа для всех стран
try:
    w = get("https://open.er-api.com/v6/latest/USD")["rates"]
    keep = {v[2] for v in COUNTRIES.values()} | set(EXTRA)
    out["world"] = {k: round(v, 6) for k, v in w.items() if k in keep}
except Exception as e: print("world:", e)

# 2. Официальные курсы центробанков: валюта -> курс к местной валюте страны
def safe(name, fn):
    try: out["official"][name] = fn()
    except Exception as e: print(name, "error:", e)

CBU_CUR = ("USD","EUR","RUB","KZT","CNY","TRY","GBP","AED")

def _cbu_parse(items):
    d = {}
    for c in items:
        if c.get("Ccy") in CBU_CUR:
            n = float(c.get("Nominal") or 1) or 1
            d[c["Ccy"]] = {"rate": float(c["Rate"])/n, "diff": float(c.get("Diff") or 0)/n}
    if not d.get("USD"): raise ValueError("в ответе нет USD")
    return d

def _cbu_direct():
    return _cbu_parse(get("https://cbu.uz/ru/arkhiv-kursov-valyut/json/"))

def _cbu_proxy():
    # cbu.uz режет зарубежные IP (GitHub Actions), читаем через текстовый прокси
    t = raw("https://r.jina.ai/https://cbu.uz/ru/arkhiv-kursov-valyut/json/", timeout=25)
    i = t.find("[{")
    if i < 0: raise ValueError("прокси не вернул JSON")
    items, _ = json.JSONDecoder().raw_decode(t[i:])
    return _cbu_parse(items)

def _cbu_cross():
    # последний резерв: официальный курс ЦБ РФ даёт UZS/RUB, получаем кросс-курс к USD
    j = get("https://www.cbr-xml-daily.ru/daily_json.js")["Valute"]
    usd = j["USD"]["Value"]/j["USD"]["Nominal"]
    uzs = j["UZS"]["Value"]/j["UZS"]["Nominal"]          # рублей за 1 сум
    d = {"USD": {"rate": usd/uzs, "diff": 0}}
    for c in ("EUR","CNY","GBP","KZT","TRY","AED"):
        if c in j:
            d[c] = {"rate": (j[c]["Value"]/j[c]["Nominal"])/uzs, "diff": 0}
    return d

def cbu():
    errs = []
    for name, fn in (("direct", _cbu_direct), ("proxy", _cbu_proxy), ("cbr-cross", _cbu_cross)):
        try:
            d = fn()
            if name != "direct":
                print("UZ: cbu.uz недоступен, курс взят через", name)
            src = "ЦБ Узбекистана" if name != "cbr-cross" else "ЦБ Узбекистана (кросс ЦБ РФ)"
            return {"cur":"UZS","src":src,"rates":d}
        except Exception as e:
            errs.append("%s: %s" % (name, str(e)[:70]))
    raise RuntimeError(" | ".join(errs))
def cbr():
    j = get("https://www.cbr-xml-daily.ru/daily_json.js")["Valute"]
    d = {c:{"rate":j[c]["Value"]/j[c]["Nominal"],"diff":(j[c]["Value"]-j[c]["Previous"])/j[c]["Nominal"]} for c in ("USD","EUR","CNY","TRY","KZT","UAH","BYN","AED","GBP") if c in j}
    return {"cur":"RUB","src":"ЦБ России","rates":d}
def nbu():
    d = {}
    for c in get("https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json"):
        if c["cc"] in ("USD","EUR","GBP","CNY","TRY","PLN"): d[c["cc"]] = {"rate": c["rate"], "diff": 0}
    return {"cur":"UAH","src":"НБУ","rates":d}
def nbrb():
    d = {}
    for c in get("https://api.nbrb.by/exrates/rates?periodicity=0"):
        if c["Cur_Abbreviation"] in ("USD","EUR","RUB","CNY","TRY","GBP","UAH"):
            d[c["Cur_Abbreviation"]] = {"rate": c["Cur_OfficialRate"]/c["Cur_Scale"], "diff": 0}
    return {"cur":"BYN","src":"НБ Беларуси","rates":d}
def nbk():
    dt = (datetime.now(timezone.utc)+timedelta(hours=5)).strftime("%d.%m.%Y")
    root = ET.fromstring(raw(f"https://nationalbank.kz/rss/get_rates.cfm?fdate={dt}"))
    d = {}
    for it in root.iter("item"):
        t = it.findtext("title"); q = float(it.findtext("quant") or 1); r = float(it.findtext("description"))
        ch = it.findtext("change"); diff = float(ch)/q if ch else 0
        if t in ("USD","EUR","RUB","CNY","TRY","GBP","AED"): d[t] = {"rate": r/q, "diff": diff}
    return {"cur":"KZT","src":"Нацбанк Казахстана","rates":d}
for n, f in (("UZ",cbu),("RU",cbr),("UA",nbu),("BY",nbrb),("KZ",nbk)): safe(n, f)

# 2b. Ещё 16 центробанков (Армения, Грузия, Кыргызстан, Таджикистан, Молдова, Польша, Чехия, Румыния, Болгария,
#     Сербия, ЕЦБ, Англия, Швеция, Норвегия, Дания, Венгрия). Любой сбой = страна остаётся на рыночном курсе.
try:
    import cb_more
    for _cc, _blk in cb_more.fetch_all(log=lambda m: print(m)).items():
        if _cc not in out["official"]: out["official"][_cc] = _blk
except Exception as e: print("cb_more:", type(e).__name__, str(e)[:80])

# 3. Крипта: топ-20 по капитализации, USD + локальные цены считаются на сайте/в боте
try:
    d = get("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=false&price_change_percentage=1h,24h,7d")
    skip = {"usdc","usds","wbt","figr_heloc","steth","wsteth","weth","wbtc","usde","bsc-usd"}
    for x in d:
        if x["symbol"].lower() in skip: continue
        out["crypto"].append({"sym":x["symbol"].upper(),"name":x["name"],"usd":x["current_price"],
            "ch1h":round(x.get("price_change_percentage_1h_in_currency") or 0,2),
            "ch24h":round(x.get("price_change_percentage_24h_in_currency") or 0,2),
            "ch7d":round(x.get("price_change_percentage_7d_in_currency") or 0,2),
            "cap":x["market_cap"],"vol":x["total_volume"],"img":x["image"]})
    # GRAM (бывший TON) отдельно, если не попал в топ
    if not any(c["sym"] in ("GRAM","TON") for c in out["crypto"]):
        _t = get("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=the-open-network&price_change_percentage=1h,24h,7d")
        t = _t[0] if _t else None
        if t: out["crypto"].insert(3, {"sym":t["symbol"].upper(),"name":t["name"],"usd":t["current_price"],"ch1h":round(t.get("price_change_percentage_1h_in_currency") or 0,2),
            "ch24h":round(t.get("price_change_percentage_24h_in_currency") or 0,2),"ch7d":round(t.get("price_change_percentage_7d_in_currency") or 0,2),
            "cap":t["market_cap"],"vol":t["total_volume"],"img":t["image"]})
    out["crypto"] = out["crypto"][:20]
except Exception as e: print("crypto:", e)

# Если ЦБ не ответил, сохраняем прошлые значения
prev = {}
try: prev = json.load(open("data/rates.json", encoding="utf-8"))
except Exception: pass

# --- Защита от мусора: значение, которое резко отличается от прошлого или нулевое, считаем сбоем источника ---
def sane(new, old, lim):
    if not isinstance(new, (int, float)) or new <= 0: return False
    return not old or abs(new / old - 1) <= lim
rejected = []
for cur, v in list(out["world"].items()):                       # фиат: скачок >40% за минуту невозможен
    o = prev.get("world", {}).get(cur)
    if not sane(v, o, 0.40): rejected.append(f"world:{cur}={v} (было {o})"); out["world"][cur] = o if o else v
for cc, blk in list(out["official"].items()):
    for code, r in (blk.get("rates") or {}).items():
        o = ((prev.get("official", {}).get(cc) or {}).get("rates") or {}).get(code)
        if not sane(r.get("rate"), o and o.get("rate"), 0.40):
            rejected.append(f"{cc}:{code}={r.get('rate')} (было {o and o.get('rate')})")
            if o: blk["rates"][code] = o
pc = {c["sym"]: c["usd"] for c in prev.get("crypto", [])}
for c in out["crypto"]:                                          # крипта: >60% за минуту = сбой источника
    if not sane(c["usd"], pc.get(c["sym"]), 0.60):
        rejected.append(f"{c['sym']}={c['usd']} (было {pc.get(c['sym'])})")
        if pc.get(c["sym"]): c["usd"] = pc[c["sym"]]
# монеты и валюты с нулевой/пустой ценой, для которых нет прежнего значения, убираем совсем (лучше без строки, чем «$0»)
out["crypto"] = [c for c in out["crypto"] if isinstance(c.get("usd"), (int, float)) and c["usd"] > 0]
out["world"] = {k: v for k, v in out["world"].items() if isinstance(v, (int, float)) and v > 0}
if rejected: print("ОТБРОШЕНО как мусор:", rejected)

# --- Честная метка свежести: если НИ ОДИН источник не ответил, время не обновляем ---
fresh = bool(out["official"]) or bool(out["crypto"]) or bool(out["world"])
got_new = any([bool(out["crypto"]), bool(out["world"]), any(k not in prev.get("official", {}) or True for k in out["official"])])
for k, v in prev.get("official", {}).items(): out["official"].setdefault(k, v)
if not out["crypto"]: out["crypto"] = prev.get("crypto", []); crypto_stale = True
else: crypto_stale = False
if not out["world"]: out["world"] = prev.get("world", {}); world_stale = True
else: world_stale = False
if crypto_stale and world_stale and prev.get("updated"):
    out["updated"] = prev["updated"]                                # все ключевые источники упали: показываем реальный возраст данных
    print("ВНИМАНИЕ: крипта и мировые курсы не получены, метка времени сохранена прежней")
out["health"] = {"crypto_ok": not crypto_stale, "world_ok": not world_stale, "official_ok": sorted(k for k in COUNTRIES if k in out["official"])}

# 2b. Свежесть курсов ЦБ: помним, когда курс каждого банка в последний раз ИЗМЕНИЛСЯ (по значению, не по формату даты банка).
# ЦБ публикуют раз в рабочий день; если курс не менялся больше 4 суток (выходные и праздники не в счёт), помечаем его устаревшим.
try:
    sp = "data/cb_state.json"
    try: st = json.load(open(sp, encoding="utf-8"))
    except Exception: st = {}
    now_iso = out["updated"]; stale = []
    for cc, o in out["official"].items():
        fp = round(sum(v["rate"] for v in o["rates"].values()), 6)
        rec = st.get(cc) or {}
        if rec.get("fp") != fp: rec = {"fp": fp, "changed": now_iso}
        st[cc] = rec
        age_h = (datetime.fromisoformat(now_iso) - datetime.fromisoformat(rec["changed"])).total_seconds() / 3600
        o["changed"] = rec["changed"]                        # когда банк в последний раз изменил курс
        if age_h > 96: stale.append(cc)
    json.dump(st, open(sp, "w"), separators=(",", ":"))
    out["health"]["official_stale"] = sorted(stale)
except Exception as e: print("cb_state:", e)

os.makedirs("data", exist_ok=True)
json.dump(out, open("data/rates.json","w",encoding="utf-8"), ensure_ascii=False, separators=(",",":"))

# История (до 600 точек): USD в местных валютах + крипта
hp = "data/history.json"; hist = []
try: hist = json.load(open(hp, encoding="utf-8"))
except Exception: pass
pt = {"t": int(time.time())}
for k,(f,n,cur,s) in COUNTRIES.items():
    if k in EUROPE and k not in ("EU","GB","PL"): continue
    o = out["official"].get(k,{}).get("rates",{}).get("USD")
    pt[cur] = round(o["rate"],4) if o else (round(out["world"].get(cur,0),4) or None)
for c in out["crypto"]:
    if c["sym"] in ("BTC","ETH","TON","GRAM","SOL"): pt[c["sym"]] = c["usd"]
hist.append(pt); json.dump(hist[-600:], open(hp,"w"), separators=(",",":"))
print("ok", out["updated"], "official:", list(out["official"]), "crypto:", len(out["crypto"]))
