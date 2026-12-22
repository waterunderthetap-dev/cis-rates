// ⚠️ Единственное место, которое нужно поправить: адрес твоего сайта на GitHub Pages
export const RATES_URL = ''; // пусто = бот собирает курсы сам, без внешних сервисов
export const CACHE_SEC = 60;

// Канал CIS Rates (юзернейм без @). Бот в нём администратор: публикует сигналы.
export const ALERT_CHANNEL = 'gram_corporation';

// Мини-апп (Info Wallet): кнопка в меню бота открывает его прямо в Telegram
// Мини-апп живёт на GitHub Pages: он обновляется вместе с репозиторием (каждые 2 минуты курсы, код — при пуше).
// Старая копия на Cloudflare больше не используется: она отдавала устаревшую сборку.
export const APP_URL = 'https://waterunderthetap-dev.github.io/cis-rates/';
// ?v= сбрасывает кэш Telegram: без него WebView может показать прошлую сборку. Меняй при заметных правках интерфейса.
export const APP_OPEN = APP_URL + '?v=20261222b';
