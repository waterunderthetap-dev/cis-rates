// Новогодние темы оформления.
// Меняются только шапка, подписи и рамки. Данные, расчёты и кнопки остаются прежними,
// поэтому тема ничего не ломает: нет темы — экран выглядит как раньше.
import { db } from 'sdk';
import { eq } from 'sdk/db';
import { cache } from '../schema.js';

const DAY = 86400000;

// Окно новогоднего настроения: 20 декабря — 14 января (по UTC, одинаково для всех)
export function ny(now = new Date()) {
  const m = now.getUTCMonth() + 1, d = now.getUTCDate(), y = now.getUTCFullYear();
  const inWindow = (m === 12 && d >= 20) || (m === 1 && d <= 14);
  const year = m === 12 ? y + 1 : y;
  const daysToNY = Math.max(0, Math.ceil((Date.UTC(year, 0, 1) - now.getTime()) / DAY));
  const adventOpen = m === 12 ? Math.max(0, Math.min(8, d - 23)) : 0;   // окна 1..8 = 24..31 декабря
  return { m, d, y, year, inWindow, daysToNY, adventOpen };
}

export const THEME_IDS = ['garland', 'frost', 'retro', 'snowman', 'advent'];
export const THEME_NAMES = {
  auto: 'Авто', off: 'Обычная', garland: '🎄 Гирлянда', frost: '❄️ Мороз',
  retro: '🎞 Ретро-открытка', snowman: '☃️ Снеговик', advent: '🎁 Адвент',
};
export const isTheme = id => id === 'auto' || id === 'off' || THEME_IDS.includes(id);

// Выбор темы храним в уже существующей таблице cache (ключ th:<chatId>):
// никаких миграций схемы, а значит и риска уронить бота.
export async function getTheme(chatId) {
  try {
    const row = await db.select().from(cache).where(eq(cache.k, 'th:' + chatId)).get();
    return isTheme(row?.v) ? row.v : 'auto';
  } catch (e) { return 'auto'; }
}

export async function setTheme(chatId, id) {
  if (!isTheme(id)) return;
  const at = Math.floor(Date.now() / 1000);
  try {
    await db.insert(cache).values({ k: 'th:' + chatId, v: id, at })
      .onConflictDoUpdate({ target: cache.k, set: { v: id, at } }).run();
  } catch (e) { console.error('theme save failed', String(e)); }
}

const box = (t, w) => {
  const p = Math.max(0, w - t.length), l = Math.floor(p / 2);
  return ['╔' + '═'.repeat(w) + '╗', '║' + ' '.repeat(l) + t + ' '.repeat(p - l) + '║', '╚' + '═'.repeat(w) + '╝'].join('\n');
};

// Оформление экрана: head (шапка), deco (строка под шапкой), greet (приветствие),
// pair (хвост каждой строки курсов), top/bottom (рамка вокруг курсов)
export function skin(id = 'auto', now = new Date()) {
  const s = ny(now), auto = !id || id === 'auto';
  const t = auto ? (s.inWindow ? 'garland' : 'off') : id;
  const sk = {
    ...s, id: t, auto, name: THEME_NAMES[t] || THEME_NAMES.off,
    head: '⭐ <b>CIS Rates</b> — курсы СНГ и Европы 24/7',
    deco: '', pair: '', top: '', bottom: '',
    greet: n => (n ? `Привет, ${n}! 👋` : ''),
  };
  if (t === 'garland') {
    sk.head = `🎄 <b>CIS Rates · ${s.year}</b> — курсы СНГ и Европы 24/7`;
    sk.deco = '✨🎁✨🎄✨🎁✨🎄✨';
    sk.pair = ' 🎁';
    sk.greet = n => (n ? `С Новым годом, ${n}! 🎉` : 'С Новым годом! 🎉');
  } else if (t === 'frost') {
    sk.head = '❄️ <b>CIS Rates</b> — курсы СНГ и Европы 24/7 ❄️';
    sk.deco = '❄️ ❅ ❆ ❅ ❆ ❅ ❆ ❅ ❆ ❄️';
    sk.top = '❄️ ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ❄️';
    sk.bottom = sk.top;
    sk.pair = ' ❄️';
    sk.greet = n => (n ? `Морозный привет, ${n}! ❄️` : 'Морозный привет! ❄️');
  } else if (t === 'retro') {
    sk.head = `<code>${box('С НОВЫМ ' + s.year + ' ГОДОМ!', 24)}</code>\n<b>CIS RATES</b> · КУРСЫ СНГ И ЕВРОПЫ`;
    sk.deco = '📻 ───────────────── 📻';
    sk.pair = ' ·';
    sk.greet = n => (n ? `Здравствуй, ${n}! С новым счастьем 🎞` : 'С новым счастьем! 🎞');
  } else if (t === 'snowman') {
    const ball = '⚪'.repeat(1 + Math.min(5, Math.max(0, 12 - s.daysToNY)));
    sk.head = `☃️ <b>CIS Rates</b> — до Нового года ${s.daysToNY} дн.`;
    sk.deco = `☃️ ${ball} 🎄`;
    sk.pair = ' ⛄';
    sk.greet = n => (n ? `Привет, ${n}! ☃️` : 'Привет! ☃️');
  } else if (t === 'advent') {
    sk.head = `🎁 <b>CIS Rates · адвент</b> — до Нового года ${s.daysToNY} дн.`;
    sk.deco = s.adventOpen ? `🎁 Открыто окон: ${s.adventOpen} из 8` : '🎁 Календарь откроется 24 декабря';
    sk.pair = ' 🎁';
    sk.greet = n => (n ? `Привет, ${n}! Открывай окошко 🎁` : 'Открывай окошко 🎁');
  }
  return sk;
}
