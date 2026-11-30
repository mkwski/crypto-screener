# Coinframe

A cryptocurrency screener built with SolidJS, daisyUI, Tailwind CSS, and Vite. Browse the top 25 assets by market cap in USD, search by name or symbol, sort by market metrics, or filter by 24-hour gainers and losers. Star assets to save a watchlist in your browser.

## Run locally

Use Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

`npm run check` runs TypeScript checks. `npm run build` type-checks and builds the static site to `dist/`.

## Market data

The browser fetches market data from the public [CoinGecko API](https://www.coingecko.com/en/api) on page load and when you press Refresh. No API key or backend is needed. If CoinGecko is down, unreachable, or rate-limiting requests, Coinframe shows the last available data (a bundled, dated snapshot on a fresh load) and marks it as such. The site is a read-only market overview, not a trading interface.
