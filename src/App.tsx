import {
  ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Moon, RefreshCw, Search, Star, Sun, X,
} from 'lucide-solid';
import { For, Show, batch, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { Sparkline } from './MarketVisuals';
import { change, compact, dateTime, fetchCoins, fetchOverview, finite, integer, marketSnapshot, price, tone } from './market';
import type { Coin } from './market';

type View = 'markets' | 'watchlist';
type Filter = 'all' | 'gainers' | 'losers';
type SortKey = 'market_cap_rank' | 'current_price' | 'price_change_percentage_24h'
  | 'price_change_percentage_7d_in_currency' | 'market_cap' | 'total_volume';
type Sort = { key: SortKey; direction: 'ascending' | 'descending' };
type Feed = 'refreshing' | 'live' | 'stale' | 'coins-stale' | 'overview-stale';

const pageSize = 10;
const watchlistKey = 'coinframe-watchlist';
const rankSort: Sort = { key: 'market_cap_rank', direction: 'ascending' };
const feedLabels: Record<Feed, string> = {
  refreshing: 'Updating…',
  live: 'Live',
  stale: 'Snapshot',
  'coins-stale': 'Partial',
  'overview-stale': 'Partial',
};
const feedNotices = {
  stale: 'Could not reach CoinGecko. Showing last saved snapshot.',
  'coins-stale': 'Could not refresh asset prices. Showing last available listings.',
  'overview-stale': 'Could not refresh global stats. Showing last available totals.',
};

const themeKey = 'coinframe-theme';

function readTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(themeKey);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {}
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.style.colorScheme = theme;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'light' ? '#ffffff' : '#0a0b0d';
}

function readWatchlist(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(watchlistKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function CoinLogo(props: { coin: Coin }) {
  const [failedImage, setFailedImage] = createSignal<string>();
  return (
    <span class="coin-logo" aria-hidden="true">
      <Show when={props.coin.image && props.coin.image !== failedImage()} fallback={props.coin.symbol.slice(0, 2).toUpperCase()}>
        <img src={props.coin.image!} alt="" width="26" height="26" onError={() => setFailedImage(props.coin.image!)} />
      </Show>
    </span>
  );
}

export default function App() {
  const [coins, setCoins] = createSignal(marketSnapshot.coins);
  const [overview, setOverview] = createSignal(marketSnapshot.overview);
  const [feed, setFeed] = createSignal<Feed>('refreshing');
  const [watchlist, setWatchlist] = createSignal(readWatchlist());
  const [view, setView] = createSignal<View>('markets');
  const [filter, setFilter] = createSignal<Filter>('all');
  const [query, setQuery] = createSignal('');
  const [sort, setSort] = createSignal<Sort>(rankSort);
  const [page, setPage] = createSignal(1);
  const [theme, setTheme] = createSignal<'light' | 'dark'>(readTheme());
  let explicitTheme = false;

  createEffect(() => {
    applyTheme(theme());
  });

  let searchInput!: HTMLInputElement;
  let listingsHeading!: HTMLHeadingElement;

  async function refresh() {
    setFeed('refreshing');
    const [listingResult, overviewResult] = await Promise.allSettled([fetchCoins(), fetchOverview()]);
    batch(() => {
      if (listingResult.status === 'fulfilled') setCoins(listingResult.value);
      if (overviewResult.status === 'fulfilled') setOverview(overviewResult.value);
      setFeed(listingResult.status === 'fulfilled'
        ? overviewResult.status === 'fulfilled' ? 'live' : 'overview-stale'
        : overviewResult.status === 'fulfilled' ? 'coins-stale' : 'stale');
    });
  }

  onMount(() => {
    void refresh();
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select'))) return;
      event.preventDefault();
      searchInput.focus();
    }
    document.addEventListener('keydown', focusSearch);
    onCleanup(() => document.removeEventListener('keydown', focusSearch));
  });

  const watchedCoins = createMemo(() => coins().filter((coin) => watchlist().includes(coin.id)));
  const results = createMemo(() => {
    const search = query().trim().toLowerCase();
    const activeFilter = filter();
    const { key, direction } = sort();
    const source = view() === 'watchlist' ? watchedCoins() : coins();
    return source.filter((coin) => {
      if (search && !coin.name.toLowerCase().includes(search) && !coin.symbol.toLowerCase().includes(search)) return false;
      const daily = coin.price_change_percentage_24h;
      return activeFilter === 'all' || (finite(daily) && (activeFilter === 'gainers' ? daily > 0 : daily < 0));
    }).sort((a, b) => {
      const left = a[key];
      const right = b[key];
      if (!finite(left)) return finite(right) ? 1 : 0;
      if (!finite(right)) return -1;
      return direction === 'ascending' ? left - right : right - left;
    });
  });

  const pages = () => Math.max(1, Math.ceil(results().length / pageSize));
  const currentPage = () => Math.min(page(), pages());
  const offset = () => (currentPage() - 1) * pageSize;
  const rows = createMemo(() => results().slice(offset(), offset() + pageSize));
  const updatedAt = createMemo(() => {
    const times = coins().map((coin) => Date.parse(coin.last_updated)).filter(finite);
    return times.length ? new Date(Math.max(...times)) : null;
  });
  const notice = () => {
    const state = feed();
    return state !== 'refreshing' && state !== 'live' ? feedNotices[state] : '';
  };

  function selectFilter(next: Filter) {
    batch(() => {
      setFilter(next);
      setPage(1);
      setSort(next === 'all' ? rankSort : {
        key: 'price_change_percentage_24h', direction: next === 'gainers' ? 'descending' : 'ascending',
      });
    });
  }

  function updateQuery(value: string) {
    batch(() => {
      setQuery(value);
      setPage(1);
    });
  }

  function selectView(next: View) {
    if (view() === next) return;
    batch(() => {
      setView(next);
      updateQuery('');
      selectFilter('all');
    });
  }

  function sortBy(key: SortKey) {
    batch(() => {
      setSort((previous) => ({
        key,
        direction: previous.key === key
          ? (previous.direction === 'ascending' ? 'descending' : 'ascending')
          : (key === 'market_cap_rank' ? 'ascending' : 'descending'),
      }));
      setPage(1);
    });
  }

  function toggleWatchlist(coin: Coin, target: HTMLButtonElement) {
    const removing = watchlist().includes(coin.id);
    setWatchlist(removing ? watchlist().filter((id) => id !== coin.id) : [...watchlist(), coin.id]);
    try {
      localStorage.setItem(watchlistKey, JSON.stringify(watchlist()));
    } catch {
      // The watchlist still works in this tab if storage is disabled.
    }
    if (view() === 'watchlist' && removing && !target.isConnected) listingsHeading.focus({ preventScroll: true });
  }

  function toggleTheme() {
    explicitTheme = true;
    setTheme((previous) => {
      const next = previous === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(themeKey, next);
      } catch {
        // Theme still works in this tab if storage is disabled.
      }
      return next;
    });
  }

  function SortHeader(props: { sortKey: SortKey; label: string; class?: string }) {
    const active = () => sort().key === props.sortKey;
    return (
      <th scope="col" class={props.class} aria-sort={active() ? sort().direction : undefined}>
        <button
          type="button"
          class="sort-button"
          classList={{ 'sort-active': active() }}
          aria-label={props.sortKey === 'market_cap_rank' ? 'Rank' : undefined}
          onClick={() => sortBy(props.sortKey)}
        >
          {props.label}
          <Show when={active()}>
            {sort().direction === 'ascending'
              ? <ArrowUp size={12} aria-hidden="true" />
              : <ArrowDown size={12} aria-hidden="true" />}
          </Show>
        </button>
      </th>
    );
  }

  return (
    <>
      <header class="site-header">
        <div class="header-inner frame">
          <div class="brand-nav">
            <div class="wordmark">
              <img src="/coinframe.svg" alt="" width="22" height="22" />
              <span>Coinframe</span>
            </div>
            <nav class="site-nav" aria-label="Views">
              <button
                type="button"
                aria-current={view() === 'markets' ? 'page' : undefined}
                onClick={() => selectView('markets')}
              >
                Markets
              </button>
              <button
                type="button"
                aria-current={view() === 'watchlist' ? 'page' : undefined}
                onClick={() => selectView('watchlist')}
              >
                Watchlist
                <Show when={watchedCoins().length}>
                  <span class="nav-count">{watchedCoins().length}</span>
                </Show>
              </button>
            </nav>
          </div>
          <div class="header-tools">
            <span class="feed-status" classList={{ 'is-live': feed() === 'live', 'is-stale': feed() !== 'live' && feed() !== 'refreshing' }} role="status">
              <span class="feed-dot" aria-hidden="true" />
              {feedLabels[feed()]}
            </span>
            <button
              type="button"
              class="icon-button"
              aria-label="Refresh market data"
              title="Refresh market data"
              disabled={feed() === 'refreshing'}
              onClick={() => void refresh()}
            >
              <RefreshCw size={14} classList={{ spin: feed() === 'refreshing' }} aria-hidden="true" />
            </button>
            <button
              type="button"
              class="icon-button"
              aria-label={theme() === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme() === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              onClick={() => toggleTheme()}
            >
              {theme() === 'light' ? <Moon size={14} aria-hidden="true" /> : <Sun size={14} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </header>

      <main class="frame main-frame">
        <dl class="market-strip" aria-label="Global cryptocurrency market statistics">
          <div class="metric-item">
            <dt>Market cap</dt>
            <dd>
              <span class="metric-value">{compact(overview().total_market_cap.usd)}</span>
              <span class={`metric-delta ${tone(overview().market_cap_change_percentage_24h_usd)}`}>
                {change(overview().market_cap_change_percentage_24h_usd)}
              </span>
            </dd>
          </div>
          <div class="metric-item">
            <dt>24h volume</dt>
            <dd><span class="metric-value">{compact(overview().total_volume.usd)}</span></dd>
          </div>
          <div class="metric-item">
            <dt>BTC dominance</dt>
            <dd><span class="metric-value">{overview().market_cap_percentage.btc.toFixed(1)}%</span></dd>
          </div>
          <div class="metric-item">
            <dt>Active assets</dt>
            <dd><span class="metric-value">{integer.format(overview().active_cryptocurrencies)}</span></dd>
          </div>
        </dl>

        <Show when={notice()}>
          <div class="feed-notice" role="status">
            <span>{notice()}</span>
            <button type="button" class="notice-retry" onClick={() => void refresh()}>Retry</button>
          </div>
        </Show>

        <section class="screener" aria-labelledby="page-heading">
          <div class="toolbar">
            <div class="toolbar-title">
              <h1 id="page-heading" ref={listingsHeading} tabIndex={-1}>
                {view() === 'markets' ? 'Markets' : 'Watchlist'}
              </h1>
              <span class="result-count" role="status">
                {results().length} {results().length === 1 ? 'asset' : 'assets'}
              </span>
            </div>
            <div class="toolbar-controls">
              <div class="segmented" role="group" aria-label="Filter by 24-hour change">
                <button type="button" aria-pressed={filter() === 'all'} onClick={() => selectFilter('all')}>
                  All
                </button>
                <button type="button" aria-pressed={filter() === 'gainers'} onClick={() => selectFilter('gainers')}>
                  Gainers
                </button>
                <button type="button" aria-pressed={filter() === 'losers'} onClick={() => selectFilter('losers')}>
                  Losers
                </button>
              </div>
              <div class="search-field" role="search">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search coins"
                  aria-keyshortcuts="/"
                  placeholder="Search coins…"
                  ref={searchInput}
                  value={query()}
                  onInput={(event) => updateQuery(event.currentTarget.value)}
                  onKeyDown={(event) => { if (event.key === 'Escape') updateQuery(''); }}
                  autocomplete="off"
                />
                <Show when={query()} fallback={<kbd class="search-shortcut" aria-hidden="true">/</kbd>}>
                  <button
                    type="button"
                    class="clear-search"
                    aria-label="Clear search"
                    onClick={() => { updateQuery(''); searchInput.focus(); }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                </Show>
              </div>
            </div>
          </div>

          <Show when={rows().length} fallback={
            <div class="empty-state">
              <Show when={view() === 'watchlist' && !watchedCoins().length} fallback={
                <>
                  <h2>No matching coins</h2>
                  <p>Try a different name, symbol, or filter.</p>
                  <button
                    type="button"
                    class="action-button"
                    onClick={() => { updateQuery(''); selectFilter('all'); searchInput.focus(); }}
                  >
                    Clear filters
                  </button>
                </>
              }>
                <h2>Your watchlist is empty</h2>
                <p>Star any asset in Markets to track it here.</p>
                <button
                  type="button"
                  class="action-button"
                  onClick={() => { selectView('markets'); listingsHeading.focus(); }}
                >
                  Browse markets
                </button>
              </Show>
            </div>
          }>
            <div class="table-frame">
              <div class="table-scroll" tabIndex={0} role="region" aria-label="Asset market data">
                <table class="market-table">
                  <caption class="sr-only">Cryptocurrency prices and metrics in US dollars</caption>
                  <colgroup>
                    <col class="star-col" />
                    <col class="rank-col" />
                    <col class="asset-col" />
                    <col class="price-col" />
                    <col class="change-col" />
                    <col class="change-col" />
                    <col class="cap-col" />
                    <col class="volume-col" />
                    <col class="trend-col" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" class="star-cell"><span class="sr-only">Watchlist</span></th>
                      <SortHeader sortKey="market_cap_rank" label="#" class="rank-cell" />
                      <th scope="col" class="asset-cell">Asset</th>
                      <SortHeader sortKey="current_price" label="Price" />
                      <SortHeader sortKey="price_change_percentage_24h" label="24h" />
                      <SortHeader sortKey="price_change_percentage_7d_in_currency" label="7d" />
                      <SortHeader sortKey="market_cap" label="Market cap" />
                      <SortHeader sortKey="total_volume" label="24h volume" />
                      <th scope="col" class="trend-cell">7d chart</th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={rows()}>{(coin) => {
                      const saved = () => watchlist().includes(coin.id);
                      return (
                        <tr>
                          <td class="star-cell">
                            <button
                              type="button"
                              class="star-button"
                              aria-label={`Watch ${coin.name}`}
                              aria-pressed={saved()}
                              title={saved() ? 'Remove from watchlist' : 'Add to watchlist'}
                              onClick={(event) => toggleWatchlist(coin, event.currentTarget)}
                            >
                              <Star size={15} aria-hidden="true" />
                            </button>
                          </td>
                          <td class="rank-cell">{coin.market_cap_rank ?? '—'}</td>
                          <th scope="row" class="asset-cell">
                            <div class="asset">
                              <CoinLogo coin={coin} />
                              <div class="coin-label">
                                <span class="coin-name" title={coin.name}>{coin.name}</span>
                                <span class="coin-symbol">{coin.symbol.toUpperCase()}</span>
                              </div>
                            </div>
                          </th>
                          <td class="price-cell">{price(coin.current_price)}</td>
                          <td class={tone(coin.price_change_percentage_24h)}>{change(coin.price_change_percentage_24h)}</td>
                          <td class={tone(coin.price_change_percentage_7d_in_currency)}>{change(coin.price_change_percentage_7d_in_currency)}</td>
                          <td class="muted-num" title={price(coin.market_cap)}>{compact(coin.market_cap)}</td>
                          <td class="muted-num" title={price(coin.total_volume)}>{compact(coin.total_volume)}</td>
                          <td class="trend-cell">
                            <Sparkline values={coin.sparkline_in_7d?.price} change={coin.price_change_percentage_7d_in_currency} />
                          </td>
                        </tr>
                      );
                    }}</For>
                  </tbody>
                </table>
              </div>
              <div class="table-footer">
                <p>Showing {offset() + 1}–{offset() + rows().length} of {results().length}</p>
                <Show when={pages() > 1}>
                  <nav class="pagination" aria-label="Market listings pages">
                    <button
                      type="button"
                      class="icon-button"
                      aria-label="Previous page"
                      disabled={currentPage() <= 1}
                      onClick={() => setPage(currentPage() - 1)}
                    >
                      <ChevronLeft size={15} aria-hidden="true" />
                    </button>
                    <span aria-live="polite">{currentPage()} / {pages()}</span>
                    <button
                      type="button"
                      class="icon-button"
                      aria-label="Next page"
                      disabled={currentPage() >= pages()}
                      onClick={() => setPage(currentPage() + 1)}
                    >
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  </nav>
                </Show>
              </div>
            </div>
          </Show>
        </section>

        <footer class="source-footer">
          <span>
            Data by <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">CoinGecko</a>
          </span>
          <span>
            USD
            <Show when={updatedAt()} keyed>
              {(date) => <> · Updated <time dateTime={date.toISOString()}>{dateTime.format(date)}</time></>}
            </Show>
          </span>
        </footer>
      </main>
    </>
  );
}
