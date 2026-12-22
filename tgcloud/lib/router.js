import { getRates } from './rates.js';
import * as ui from './ui.js';
import { getUser } from './users.js';
import { getTheme, setTheme, skin } from './theme.js';

// callback_data → экран
export async function route(chatId, data) {
  const R = await getRates(), u = await getUser(chatId), cc = R.countries[u.country] ? u.country : 'UZ';
  const sk = skin(await getTheme(chatId));
  const [a, ...rest] = data.split(':'), arg = rest.join(':');
  switch (a) {
    case 'menu': return ui.menu(R, cc, null, sk);
    case 'cur': return ui.cur(R, cc, sk);
    case 'ctry': return ui.ctry(R, arg || 'cis');
    case 'cat': return ui.catalog(R, arg || 'cis');
    case 'cry': return ui.cry(R, +arg || 0);
    case 'coin': return ui.coin(R, arg, cc);
    case 'conv': return ui.conv();
    case 'about': return ui.about();
    case 'alerts': return ui.alertsScreen();
    case 'theme': return ui.themeScreen(await getTheme(chatId));
    case 'th': await setTheme(chatId, arg); return ui.themeScreen(arg);
    case 'adv': return ui.advent(R, +arg || 0, cc, sk);
    case 'pick': return ui.pickHelp();
    case 'pk': { const [amt, src, reg] = arg.split(':'); return ui.pick(R, +amt, src, reg || 'all', cc); }
    default: return ui.menu(R, cc, null, sk);
  }
}
