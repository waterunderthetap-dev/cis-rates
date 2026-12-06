// Сбор курсов прямо внутри бота: без GitHub, без Base44 и без платных сервисов.
// Порядок источников для каждой страны выстроен так, чтобы падение любого не ломало остальные.
import { fetch } from 'sdk';

const UA = { 'User-Agent': 'Mozilla/5.0 (compatible; cis-rates-bot/2.0)' };

export const COUNTRIES = {
  UZ: ['🇺🇿', 'Узбекистан', 'UZS', 'сум', 'cis'],
  RU: ['🇷🇺', 'Россия', 'RUB', '₽', 'cis'],
  KZ: ['🇰🇿', 'Казахстан', 'KZT', '₸', 'cis'],
  UA: ['🇺🇦', 'Украина', 'UAH', '₴', 'cis'],
  BY: ['🇧🇾', 'Беларусь', 'BYN', 'Br', 'cis'],
  AM: ['🇦🇲', 'Армения', 'AMD', '֏', 'cis'],
  AZ: ['🇦🇿', 'Азербайджан', 'AZN', '₼', 'cis'],
  GE: ['🇬🇪', 'Грузия', 'GEL', '₾', 'cis'],
  KG: ['🇰🇬', 'Кыргызстан', 'KGS', 'сом', 'cis'],
  TJ: ['🇹🇯', 'Таджикистан', 'TJS', 'сомони', 'cis'],
  MD: ['🇲🇩', 'Молдова', 'MDL', 'лей', 'cis'],
  TM: ['🇹🇲', 'Туркменистан', 'TMT', 'манат', 'cis'],
  EU: ['🇪🇺', 'Еврозона', 'EUR', '€', 'eu'],
  PL: ['🇵🇱', 'Польша', 'PLN', 'zł', 'eu'],
  CZ: ['🇨🇿', 'Чехия', 'CZK', 'Kč', 'eu'],
  HU: ['🇭🇺', 'Венгрия', 'HUF', 'Ft', 'eu'],
  RO: ['🇷🇴', 'Румыния', 'RON', 'lei', 'eu'],
  BG: ['🇧🇬', 'Болгария', 'BGN', 'лв', 'eu'],
  CH: ['🇨🇭', 'Швейцария', 'CHF', 'Fr', 'eu'],
  GB: ['🇬🇧', 'Британия', 'GBP', '£', 'eu'],
  SE: ['🇸🇪', 'Швеция', 'SEK', 'kr', 'eu'],
  NO: ['🇳🇴', 'Норвегия', 'NOK', 'kr', 'eu'],
  DK: ['🇩🇰', 'Дания', 'DKK', 'kr', 'eu'],
  RS: ['🇷🇸', 'Сербия', 'RSD', 'дин', 'eu'],
};
const EXTRA = ['USD', 'EUR', 'CNY', 'TRY', 'AED', 'GBP', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'CHF', 'SEK', 'NOK', 'DKK', 'RSD', 'JPY', 'KRW'];
const CBU_CUR = ['USD', 'EUR', 'RUB', 'KZT', 'CNY', 'TRY', 'GBP', 'AED'];
const SKIP = new Set(['usdc', 'usds', 'wbt', 'figr_heloc', 'steth', 'wsteth', 'weth', 'wbtc', 'usde', 'bsc-usd', 'fdusd', 'tusd', 'usdt', 'dai', 'busd']);

const num = (x) => parseFloat(String(x == null ? '' : x).replace(/\s|\u00a0/g, '').replace(',', '.'));
const r2 = (x) => Math.round((Number(x) || 0) * 100) / 100;

// В среде бота нет setTimeout, поэтому таймаут только нативный (если он есть)
function signalFor(ms) {
  try { if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms); } catch (_) {}
  return undefined;
}

async function text(url, ms = 12000) {
  const opt = { headers: UA };
  const sig = signalFor(ms);
  if (sig) opt.signal = sig;
  const res = await fetch(url, opt);
  if (!res.ok) throw new Error(url + ' -> ' + res.status);
  return await res.text();
}
const json = async (url, ms = 12000) => JSON.parse(await text(url, ms));

// ---------- ЦБ Узбекистана: три пути, cbu.uz режет часть зарубежных адресов ----------
function cbuParse(items) {
  const d = {};
  for (const c of items) {
    if (!CBU_CUR.includes(c.Ccy)) continue;
    const n = num(c.Nominal) || 1;
    const rate = num(c.Rate) / n;
    if (!(rate > 0)) continue;
    d[c.Ccy] = { rate, diff: (num(c.Diff) || 0) / n };
  }
  if (!d.USD) throw new Error('нет USD в ответе cbu');
  return d;
}
const cbuDirect = async () => cbuParse(await json('https://cbu.uz/ru/arkhiv-kursov-valyut/json/', 8000));
async function cbuProxy() {
  const t = await text('https://r.jina.ai/https://cbu.uz/ru/arkhiv-kursov-valyut/json/', 20000);
  const i = t.indexOf('[{');
  if (i < 0) throw new Error('прокси не вернул JSON');
  return cbuParse(JSON.parse(t.slice(i, t.lastIndexOf(']') + 1)));
}
async function cbuCross() {
  // резерв: официальный курс ЦБ РФ содержит UZS/RUB, получаем кросс-курс к USD
  const j = (await json('https://www.cbr-xml-daily.ru/daily_json.js')).Valute;
  const usd = j.USD.Value / j.USD.Nominal;
  const uzs = j.UZS.Value / j.UZS.Nominal;
  const d = { USD: { rate: usd / uzs, diff: 0 } };
  for (const c of ['EUR', 'CNY', 'GBP', 'KZT', 'TRY', 'AED']) {
    if (j[c]) d[c] = { rate: (j[c].Value / j[c].Nominal) / uzs, diff: 0 };
  }
  return d;
}
async function cbu() {
  for (const [name, fn] of [['direct', cbuDirect], ['proxy', cbuProxy], ['cbr-cross', cbuCross]]) {
    try {
      const rates = await fn();
      if (name !== 'direct') console.log('UZ: cbu.uz недоступен, курс взят через', name);
      return { cur: 'UZS', src: name === 'cbr-cross' ? 'ЦБ Узбекистана (кросс ЦБ РФ)' : 'ЦБ Узбекистана', rates };
    } catch (e) { console.log('UZ path', name, 'fail:', String(e).slice(0, 80)); }
  }
  throw new Error('все источники курса ЦБ Узбекистана недоступны');
}

// ---------- остальные центробанки ----------
// ЦБ России: сначала зеркало JSON, если недоступно — официальный XML ЦБ
async function cbrJson() {
  const j = (await json('https://www.cbr-xml-daily.ru/daily_json.js')).Valute;
  const rates = {};
  for (const c of ['USD', 'EUR', 'CNY', 'TRY', 'KZT', 'UAH', 'BYN', 'AED', 'GBP']) {
    if (!j[c]) continue;
    const n = j[c].Nominal || 1;
    rates[c] = { rate: j[c].Value / n, diff: (j[c].Value - j[c].Previous) / n };
  }
  if (!rates.USD) throw new Error('нет USD в JSON ЦБ РФ');
  return rates;
}
async function cbrXml() {
  const xml = await text('https://www.cbr.ru/scripts/XML_daily.asp');
  const rates = {};
  for (const m of xml.matchAll(/<Valute[^>]*>([\s\S]*?)<\/Valute>/g)) {
    const blk = m[1];
    const code = (blk.match(/<CharCode>([^<]+)<\/CharCode>/) || [])[1];
    if (!code || !['USD', 'EUR', 'CNY', 'TRY', 'KZT', 'UAH', 'BYN', 'AED', 'GBP'].includes(code)) continue;
    const n = num((blk.match(/<Nominal>([^<]+)<\/Nominal>/) || [])[1]) || 1;
    const v = num((blk.match(/<Value>([^<]+)<\/Value>/) || [])[1]);
    if (v > 0) rates[code] = { rate: v / n, diff: 0 };
  }
  if (!rates.USD) throw new Error('нет USD в XML ЦБ РФ');
  return rates;
}
async function cbr() {
  for (const [name, fn] of [['json', cbrJson], ['xml', cbrXml]]) {
    try {
      const rates = await fn();
      if (name === 'xml') console.log('RU: зеркало недоступно, курс взят с cbr.ru');
      return { cur: 'RUB', src: 'ЦБ России', rates };
    } catch (e) { console.log('RU path', name, 'fail:', String(e).slice(0, 70)); }
  }
  throw new Error('ЦБ России недоступен');
}
async function nbu() {
  const j = await json('https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json');
  const rates = {};
  for (const c of j) if (['USD', 'EUR', 'GBP', 'CNY', 'TRY', 'PLN'].includes(c.cc)) rates[c.cc] = { rate: c.rate, diff: 0 };
  return { cur: 'UAH', src: 'НБУ', rates };
}
async function nbrb() {
  const j = await json('https://api.nbrb.by/exrates/rates?periodicity=0');
  const rates = {};
  for (const c of j) if (['USD', 'EUR', 'RUB', 'CNY', 'TRY', 'GBP', 'UAH'].includes(c.Cur_Abbreviation)) {
    rates[c.Cur_Abbreviation] = { rate: c.Cur_OfficialRate / c.Cur_Scale, diff: 0 };
  }
  return { cur: 'BYN', src: 'НБ Беларуси', rates };
}
async function nbk() {
  const now = new Date(Date.now() + 5 * 3600 * 1000);
  const dt = String(now.getUTCDate()).padStart(2, '0') + '.' + String(now.getUTCMonth() + 1).padStart(2, '0') + '.' + now.getUTCFullYear();
  const xml = await text('https://nationalbank.kz/rss/get_rates.cfm?fdate=' + dt);
  const rates = {};
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const t = m[1].match(/<title>([^<]+)<\/title>/);
    const q = num((m[1].match(/<quant>([^<]+)<\/quant>/) || [])[1]) || 1;
    const r = num((m[1].match(/<description>([^<]+)<\/description>/) || [])[1]);
    const ch = num((m[1].match(/<change>([^<]+)<\/change>/) || [])[1]) || 0;
    const code = t && t[1];
    if (code && ['USD', 'EUR', 'RUB', 'CNY', 'TRY', 'GBP', 'AED'].includes(code) && r > 0) rates[code] = { rate: r / q, diff: ch / q };
  }
  if (!rates.USD) throw new Error('нет USD от Нацбанка Казахстана');
  return { cur: 'KZT', src: 'Нацбанк Казахстана', rates };
}
async function ecbXml() {
  const xml = await text('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml');
  const perEur = {};
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) perEur[m[1]] = num(m[2]);
  if (!perEur.USD) throw new Error('ЕЦБ без USD');
  return perEur;
}
async function ecbAlt() {
  // запасной канал тех же справочных курсов ЕЦБ
  const j = await json('https://api.frankfurter.dev/v1/latest?base=EUR');
  if (!j.rates || !j.rates.USD) throw new Error('резерв без USD');
  return j.rates;
}
async function ecb() {
  for (const [name, fn] of [['ecb', ecbXml], ['frankfurter', ecbAlt]]) {
    try {
      const perEur = await fn();
      if (name !== 'ecb') console.log('EU: сайт ЕЦБ недоступен, курс взят из резерва');
      const rates = { USD: { rate: perEur.USD, diff: 0 } };
      for (const [code, v] of Object.entries(perEur)) rates[code] = { rate: v, diff: 0 };
      return { cur: 'EUR', src: 'ЕЦБ', rates };
    } catch (e) { console.log('EU path', name, 'fail:', String(e).slice(0, 70)); }
  }
  throw new Error('ЕЦБ недоступен');
}

// ---------- крипта: три независимых источника ----------
const cg = async () => {
  const d = await json('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=false&price_change_percentage=1h,24h,7d', 15000);
  return d.filter((x) => !SKIP.has(String(x.symbol).toLowerCase())).map((x) => ({
    sym: String(x.symbol).toUpperCase(), name: x.name, usd: x.current_price,
    ch1h: r2(x.price_change_percentage_1h_in_currency), ch24h: r2(x.price_change_percentage_24h_in_currency),
    ch7d: r2(x.price_change_percentage_7d_in_currency), cap: x.market_cap, vol: x.total_volume, img: x.image,
  }));
};
const paprika = async () => {
  const d = await json('https://api.coinpaprika.com/v1/tickers?limit=40', 15000);
  return d.filter((x) => x.rank > 0 && !SKIP.has(String(x.symbol).toLowerCase()) && x.quotes && x.quotes.USD && x.quotes.USD.price > 0).map((x) => ({
    sym: String(x.symbol).toUpperCase(), name: x.name, usd: x.quotes.USD.price,
    ch1h: r2(x.quotes.USD.percent_change_1h), ch24h: r2(x.quotes.USD.percent_change_24h),
    ch7d: r2(x.quotes.USD.percent_change_7d), cap: x.quotes.USD.market_cap, vol: x.quotes.USD.volume_24h,
    img: 'https://static.coinpaprika.com/coin/' + x.id + '/logo.png',
  }));
};
const lore = async () => {
  const d = (await json('https://api.coinlore.net/api/tickers/', 15000)).data;
  return d.filter((x) => !SKIP.has(String(x.symbol).toLowerCase()) && num(x.price_usd) > 0).map((x) => ({
    sym: String(x.symbol).toUpperCase(), name: x.name, usd: num(x.price_usd),
    ch1h: r2(num(x.percent_change_1h)), ch24h: r2(num(x.percent_change_24h)), ch7d: r2(num(x.percent_change_7d)),
    cap: num(x.market_cap_usd), vol: num(x.volume24), img: '',
  }));
};

// Собирает полный объект курсов в том же формате, что раньше отдавал сайт
export async function collectRates() {
  const started = Date.now();
  const out = {
    updated: new Date().toISOString(),
    countries: {},
    world: {},
    official: {},
    crypto: [],
    health: { crypto_ok: false, world_ok: false, official_ok: [], official_stale: [], source: 'bot' },
  };
  for (const [k, v] of Object.entries(COUNTRIES)) out.countries[k] = { flag: v[0], name: v[1], cur: v[2], sym: v[3], region: v[4] };

  try {
    const w = (await json('https://open.er-api.com/v6/latest/USD')).rates;
    const keep = new Set([...Object.values(COUNTRIES).map((v) => v[2]), ...EXTRA]);
    for (const [k, v] of Object.entries(w)) if (keep.has(k) && typeof v === 'number' && v > 0) out.world[k] = Math.round(v * 1e6) / 1e6;
    out.health.world_ok = Object.keys(out.world).length > 10;
  } catch (e) { console.log('world:', String(e)); }

  const banks = [['UZ', cbu], ['RU', cbr], ['UA', nbu], ['BY', nbrb], ['KZ', nbk], ['EU', ecb]];
  const res = await Promise.allSettled(banks.map(([, fn]) => fn()));
  res.forEach((r, i) => {
    const code = banks[i][0];
    if (r.status === 'fulfilled' && r.value && Object.keys(r.value.rates).length) out.official[code] = r.value;
    else console.log(code, 'error:', String(r.status === 'rejected' ? r.reason : 'пусто').slice(0, 90));
  });
  out.health.official_ok = Object.keys(out.official).sort();

  for (const [name, fn] of [['coingecko', cg], ['paprika', paprika], ['coinlore', lore]]) {
    try {
      const list = (await fn()).filter((c) => c.usd > 0).slice(0, 20);
      if (list.length > 5) { out.crypto = list; out.health.crypto_src = name; break; }
    } catch (e) { console.log('crypto', name, 'fail:', String(e).slice(0, 90)); }
  }
  out.health.crypto_ok = out.crypto.length > 5;
  out.health.ms = Date.now() - started;
  return out;
}
