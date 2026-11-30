import snapshot from './snapshot.json';

export interface Coin {
  id: string;
  name: string;
  symbol: string;
  image: string | null;
  market_cap_rank: number | null;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency: number | null;
  market_cap: number | null;
  total_volume: number | null;
  sparkline_in_7d?: { price: number[] } | null;
  last_updated: string;
}

export interface Overview {
  total_market_cap: { usd: number };
  total_volume: { usd: number };
  market_cap_change_percentage_24h_usd: number;
  market_cap_percentage: { btc: number };
  active_cryptocurrencies: number;
  updated_at: number;
}

export const marketSnapshot: { coins: Coin[]; overview: Overview } = snapshot;

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.coingecko.com/api/v3/${path}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`CoinGecko returned ${response.status}`);
  return response.json();
}

export async function fetchCoins(): Promise<Coin[]> {
  const coins = await get<Coin[]>(
    'coins/markets?vs_currency=usd&order=market_cap_desc&per_page=25&page=1&sparkline=true&price_change_percentage=1h%2C24h%2C7d',
  );
  if (!Array.isArray(coins) || !coins.length) throw new Error('Missing market data');
  return coins;
}

export async function fetchOverview(): Promise<Overview> {
  const { data } = await get<{ data?: Overview }>('global');
  if (!data || ![
    data.total_market_cap?.usd, data.total_volume?.usd, data.market_cap_percentage?.btc,
    data.market_cap_change_percentage_24h_usd, data.active_cryptocurrencies,
  ].every(finite)) throw new Error('Missing market overview');
  return data;
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const microUsd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumSignificantDigits: 4,
});
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2,
});
const percent = new Intl.NumberFormat('en-US', {
  style: 'percent', maximumFractionDigits: 2, minimumFractionDigits: 2, signDisplay: 'always',
});
export const integer = new Intl.NumberFormat('en-US');
export const dateTime = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});

export function finite(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function price(value: number | null) {
  if (!finite(value)) return '—';
  return (value > 0 && value < 0.01 ? microUsd : usd).format(value);
}

export function compact(value: number | null) {
  return finite(value) ? compactUsd.format(value) : '—';
}

export function change(value: number | null) {
  if (!finite(value)) return '—';
  return value === 0 ? '0.00%' : percent.format(value / 100);
}

export function tone(value: number | null) {
  return finite(value) && value !== 0 ? (value > 0 ? 'positive' : 'negative') : 'neutral';
}
