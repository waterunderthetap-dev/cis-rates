// Проверка новогодних тем: все экраны собираются, данные на месте, ничего не «undefined».
import { register } from 'node:module';
register('./loader.mjs', import.meta.url);
import fs from 'fs';
const R = JSON.parse(fs.readFileSync(new URL('../data/rates.json', import.meta.url), 'utf8'));
const ui = await import('../tgcloud/lib/ui.js');
const { skin, ny, THEME_IDS } = await import('../tgcloud/lib/theme.js');
const S = h => h.replace(/<[^>]+>/g, '');
let bad = 0;
const chk = (name, txt, markup) => {
  if (!txt || /undefined|NaN|\[object/.test(txt)) { bad++; console.log('✗', name, 'битый текст'); }
  if (!markup?.inline_keyboard?.length) { bad++; console.log('✗', name, 'нет кнопок'); }
  const open = (txt.match(/<[a-z-]+/g) || []).length, close = (txt.match(/<\/[a-z-]+>/g) || []).length;
  if (open !== close) { bad++; console.log('✗', name, 'незакрытые теги', open, close); }
  if (txt.length > 4000) { bad++; console.log('✗', name, 'длиннее 4096'); }
};
const now = new Date('2026-12-22T09:00:00Z');
const s = ny(now);
if (!s.inWindow || s.daysToNY !== 10) { bad++; console.log('✗ окно/счётчик', s); }
if (ny(new Date('2026-12-24T09:00:00Z')).adventOpen !== 1) { bad++; console.log('✗ адвент 24 дек'); }
if (ny(new Date('2026-12-31T09:00:00Z')).adventOpen !== 8) { bad++; console.log('✗ адвент 31 дек'); }
if (ny(new Date('2027-01-20T09:00:00Z')).inWindow) { bad++; console.log('✗ окно не закрылось'); }

for (const id of ['auto', 'off', ...THEME_IDS]) {
  const sk = skin(id, now);
  const [m, mk] = ui.menu(R, 'UZ', 'Тест', sk); chk('menu/' + id, m, mk);
  const [c, ck] = ui.cur(R, 'UZ', sk); chk('cur/' + id, c, ck);
  if (!/1 USD/.test(S(c)) && !/USD/.test(S(c))) { bad++; console.log('✗ cur/' + id, 'нет курса'); }
  console.log(`\n=== ${id} (в деле ${sk.name}) ===\n` + S(m));
  const [t, tk] = ui.themeScreen(id); chk('theme/' + id, t, tk);
}
for (let d = 0; d <= 8; d++) { const [a, ak] = ui.advent(R, d, 'UZ', skin('advent', now)); chk('advent/' + d, a, ak);
  if (d) console.log(`\n--- окно ${d} ---\n` + S(a)); }
// за пределами окна тем быть не должно: экраны как раньше
const off = skin('auto', new Date('2026-11-05T09:00:00Z'));
if (off.id !== 'off') { bad++; console.log('✗ вне окна авто-тема не выключилась'); }
const [m2] = ui.menu(R, 'UZ', null, off);
if (/🎄|❄️|☃️|🎁/.test(S(m2).split('Выбери')[0])) { bad++; console.log('✗ вне окна остались украшения'); }
console.log(bad ? `\nНАЙДЕНО ПРОБЛЕМ: ${bad}` : '\nновогодние темы в порядке');
process.exit(bad ? 1 : 0);
