import { collectRates } from '../lib/collect.js';

export default async function () {
  const R = await collectRates();
  return {
    updated: R.updated,
    banks: R.health.official_ok,
    uz: R.official.UZ ? R.official.UZ.rates.USD : null,
    uzSrc: R.official.UZ ? R.official.UZ.src : null,
    ru: R.official.RU ? R.official.RU.rates.USD : null,
    crypto: R.crypto.length,
    cryptoSrc: R.health.crypto_src,
    world: Object.keys(R.world).length,
    ms: R.health.ms,
  };
}
