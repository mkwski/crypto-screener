import {
  Activity, ArrowDown, ArrowDownRight, ArrowDownUp, ArrowUp, ArrowUpRight, BarChart3, Bitcoin,
  ChevronLeft, ChevronRight, Globe2, Layers3, RefreshCw, Search, Star, TrendingDown, TrendingUp, X,
} from 'lucide-solid';
import { For, Show, batch, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { MarketIllustration, Sparkline } from './MarketVisuals';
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
  refreshing: 'Refreshing…', live: 'Live data', stale: 'Saved snapshot',
  'coins-stale': 'Partial update', 'overview-stale': 'Partial update',
};
const feedNotices = {
  stale: 'Live refresh failed. Showing the last available market data.',
  'coins-stale': 'Couldn’t refresh asset prices. Showing the last available listings.',
  'overview-stale': 'Couldn’t refresh global statistics. Showing the last available totals.',
};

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
        <img src={props.coin.image!} alt="" width="32" height="32" onError={() => setFailedImage(props.coin.image!)} />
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

  function SortHeader(props: { sortKey: SortKey; label: string; class?: string }) {
    const active = () => sort().key === props.sortKey;
    return (
      <th scope="col" class={props.class} aria-sort={active() ? sort().direction : undefined}>
        <button type="button" class="sort-button" classList={{ 'sort-active': active() }}
          aria-label={props.sortKey === 'market_cap_rank' ? 'Rank' : undefined} onClick={() => sortBy(props.sortKey)}>
          {props.label}
          <Show when={active()} fallback={<ArrowDownUp size={12} aria-hidden="true" />}>
            {sort().direction === 'ascending' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />}
          </Show>
        </button>
      </th>
    );
  }

  return (
    <>
      <header class="site-header">
        <div class="header-inner frame">
          <div class="wordmark"><img src="/coinframe.svg" alt="" width="32" height="32" />Coinframe</div>
          <nav class="site-nav" aria-label="Views">
            <button type="button" aria-current={view() === 'markets' ? 'page' : undefined} onClick={() => selectView('markets')}>
              <Activity size={16} aria-hidden="true" /> Markets
            </button>
            <button type="button" aria-current={view() === 'watchlist' ? 'page' : undefined} onClick={() => selectView('watchlist')}>
              <Star size={16} aria-hidden="true" /> Watchlist
              <Show when={watchedCoins().length}><span class="nav-count">{watchedCoins().length}</span></Show>
            </button>
          </nav>
          <div class="header-tools">
            <span class="badge feed-badge" classList={{ 'feed-live': feed() === 'live' }} role="status">
              <span class="feed-dot" aria-hidden="true" />{feedLabels[feed()]}
            </span>
            <button type="button" class="btn btn-square refresh-button" aria-label="Refresh market data" title="Refresh market data"
              disabled={feed() === 'refreshing'} onClick={() => void refresh()}>
              <Show when={feed() !== 'refreshing'} fallback={<span class="loading loading-spinner loading-xs" aria-hidden="true" />}>
                <RefreshCw size={16} aria-hidden="true" />
              </Show>
            </button>
          </div>
        </div>
      </header>

      <main class="frame main-frame">
        <section class="hero" aria-labelledby="page-heading">
          <MarketIllustration />
          <div class="hero-copy">
            <p class="eyebrow"><span aria-hidden="true" />{view() === 'markets' ? 'Market overview' : 'Saved assets'}</p>
            <h1 id="page-heading">{view() === 'markets' ? 'Crypto Screener' : 'Your Watchlist'}</h1>
            <p class="hero-description">{view() === 'markets'
              ? 'Compare top cryptocurrencies by price, performance, and market cap.'
              : 'Keep the coins you follow together and compare how they move.'}</p>
          </div>
        </section>

        <dl class="overview-grid" aria-label="Global cryptocurrency market statistics">
          <div class="card stat-card">
            <dt>Global market cap <span class="stat-icon"><Globe2 size={18} aria-hidden="true" /></span></dt>
            <dd class="stat-value">{compact(overview().total_market_cap.usd)}</dd>
            <dd class="stat-note">
              <span class={`stat-change ${tone(overview().market_cap_change_percentage_24h_usd)}`}>
                {overview().market_cap_change_percentage_24h_usd >= 0 ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}
                {change(overview().market_cap_change_percentage_24h_usd)}
              </span> past 24h
            </dd>
          </div>
          <div class="card stat-card">
            <dt>24h trading volume <span class="stat-icon"><BarChart3 size={18} aria-hidden="true" /></span></dt>
            <dd class="stat-value">{compact(overview().total_volume.usd)}</dd>
            <dd class="stat-note">Across all assets</dd>
          </div>
          <div class="card stat-card">
            <dt>Bitcoin dominance <span class="stat-icon"><Bitcoin size={19} aria-hidden="true" /></span></dt>
            <dd class="stat-value">{overview().market_cap_percentage.btc.toFixed(1)}%</dd>
            <dd class="stat-note">Share of total market cap</dd>
          </div>
          <div class="card stat-card">
            <dt>Tracked assets <span class="stat-icon"><Layers3 size={18} aria-hidden="true" /></span></dt>
            <dd class="stat-value">{integer.format(overview().active_cryptocurrencies)}</dd>
            <dd class="stat-note">Listed on CoinGecko</dd>
          </div>
        </dl>

        <Show when={notice()}><p class="feed-notice"><span class="feed-dot" aria-hidden="true" />{notice()}</p></Show>

        <section class="listing-panel" aria-labelledby="listings-heading">
          <div class="listing-toolbar">
            <div class="listing-intro">
              <h2 id="listings-heading" ref={listingsHeading} tabIndex={-1}>{view() === 'markets' ? 'Market listings' : 'Saved listings'}</h2>
              <span class="badge count-badge" role="status">{results().length} {results().length === 1 ? 'asset' : 'assets'}</span>
            </div>
            <div class="listing-controls">
              <div class="filters" role="group" aria-label="Filter by 24-hour change">
                <button type="button" class="btn filter-button" aria-pressed={filter() === 'all'} onClick={() => selectFilter('all')}>All assets</button>
                <button type="button" class="btn filter-button" aria-pressed={filter() === 'gainers'} onClick={() => selectFilter('gainers')}>
                  <TrendingUp size={15} aria-hidden="true" /> Gainers
                </button>
                <button type="button" class="btn filter-button" aria-pressed={filter() === 'losers'} onClick={() => selectFilter('losers')}>
                  <TrendingDown size={15} aria-hidden="true" /> Losers
                </button>
              </div>
              <div class="input search-field" role="search">
                <Search size={16} aria-hidden="true" />
                <input type="search" aria-label="Search coins" aria-keyshortcuts="/" placeholder="Search coins…" ref={searchInput}
                  value={query()} onInput={(event) => updateQuery(event.currentTarget.value)}
                  onKeyDown={(event) => { if (event.key === 'Escape') updateQuery(''); }} autocomplete="off" />
                <Show when={query()} fallback={<kbd class="kbd search-shortcut" aria-hidden="true">/</kbd>}>
                  <button type="button" class="clear-search" aria-label="Clear search" onClick={() => { updateQuery(''); searchInput.focus(); }}>
                    <X size={15} aria-hidden="true" />
                  </button>
                </Show>
              </div>
            </div>
          </div>

          <Show when={rows().length} fallback={
            <div class="empty-state">
              <div class="empty-icon">
                {view() === 'watchlist' && !watchedCoins().length ? <Star size={22} aria-hidden="true" /> : <Search size={22} aria-hidden="true" />}
              </div>
              <Show when={view() === 'watchlist' && !watchedCoins().length} fallback={
                <>
                  <h3>No matching coins</h3>
                  <p>Try a different name, symbol, or filter.</p>
                  <button type="button" class="btn empty-action" onClick={() => { updateQuery(''); selectFilter('all'); searchInput.focus(); }}>Clear filters</button>
                </>
              }>
                <h3>No saved coins here yet</h3>
                <p>Star an asset in Markets to add it to your watchlist.</p>
                <button type="button" class="btn empty-action" onClick={() => { selectView('markets'); listingsHeading.focus(); }}>Browse markets</button>
              </Show>
            </div>
          }>
            <p class="scroll-hint">Scroll across for more metrics <ArrowUpRight size={13} aria-hidden="true" /></p>
            <div class="table-scroll" tabIndex={0} role="region" aria-label="Asset market data">
              <table class="table market-table">
                <caption class="sr-only">Cryptocurrency prices and metrics in US dollars</caption>
                <colgroup>
                  <col class="star-col" /><col class="rank-col" /><col class="asset-col" /><col class="price-col" />
                  <col class="change-col" /><col class="change-col" /><col class="cap-col" /><col class="volume-col" /><col class="trend-col" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col" class="star-cell"><span class="sr-only">Watchlist</span><Star size={15} aria-hidden="true" /></th>
                    <SortHeader sortKey="market_cap_rank" label="#" class="rank-cell" />
                    <th scope="col" class="asset-cell">Asset</th>
                    <SortHeader sortKey="current_price" label="Price" />
                    <SortHeader sortKey="price_change_percentage_24h" label="24h %" />
                    <SortHeader sortKey="price_change_percentage_7d_in_currency" label="7d %" />
                    <SortHeader sortKey="market_cap" label="Market cap" />
                    <SortHeader sortKey="total_volume" label="24h volume" />
                    <th scope="col" class="trend-cell">Last 7 days</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={rows()}>{(coin) => {
                    const saved = () => watchlist().includes(coin.id);
                    return (
                      <tr>
                        <td class="star-cell">
                          <button type="button" class="btn btn-ghost btn-square star-button" aria-label={`Watch ${coin.name}`} aria-pressed={saved()}
                            title={saved() ? 'Remove from watchlist' : 'Add to watchlist'} onClick={(event) => toggleWatchlist(coin, event.currentTarget)}>
                            <Star size={17} aria-hidden="true" />
                          </button>
                        </td>
                        <td class="rank-cell">{coin.market_cap_rank ?? '—'}</td>
                        <th scope="row" class="asset-cell">
                          <div class="asset"><CoinLogo coin={coin} />
                            <div class="coin-label"><span class="coin-name" title={coin.name}>{coin.name}</span><span class="coin-symbol">{coin.symbol.toUpperCase()}</span></div>
                          </div>
                        </th>
                        <td class="price-cell">{price(coin.current_price)}</td>
                        <td class={tone(coin.price_change_percentage_24h)}>{change(coin.price_change_percentage_24h)}</td>
                        <td class={tone(coin.price_change_percentage_7d_in_currency)}>{change(coin.price_change_percentage_7d_in_currency)}</td>
                        <td title={price(coin.market_cap)}>{compact(coin.market_cap)}</td>
                        <td title={price(coin.total_volume)}>{compact(coin.total_volume)}</td>
                        <td class="trend-cell"><Sparkline values={coin.sparkline_in_7d?.price} change={coin.price_change_percentage_7d_in_currency} /></td>
                      </tr>
                    );
                  }}</For>
                </tbody>
              </table>
            </div>
            <div class="listing-footer">
              <p>Showing {offset() + 1}–{offset() + rows().length} of {results().length}</p>
              <Show when={pages() > 1}>
                <nav class="pagination" aria-label="Market listings pages">
                  <button type="button" class="btn btn-square page-button" aria-label="Previous page"
                    disabled={currentPage() <= 1} onClick={() => setPage(currentPage() - 1)}><ChevronLeft size={17} aria-hidden="true" /></button>
                  <span aria-live="polite">{currentPage()} / {pages()}</span>
                  <button type="button" class="btn btn-square page-button" aria-label="Next page"
                    disabled={currentPage() >= pages()} onClick={() => setPage(currentPage() + 1)}><ChevronRight size={17} aria-hidden="true" /></button>
                </nav>
              </Show>
            </div>
          </Show>
        </section>

        <footer class="source-footer">
          <span>Market data by <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">CoinGecko <ArrowUpRight size={13} aria-hidden="true" /></a></span>
          <span>USD<Show when={updatedAt()} keyed>{(date) => <> <span aria-hidden="true">·</span> Listings as of <time dateTime={date.toISOString()}>{dateTime.format(date)}</time></>}</Show></span>
        </footer>
      </main>
    </>
  );
}
