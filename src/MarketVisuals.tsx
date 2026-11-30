import { Show, createMemo } from 'solid-js';
import { finite, tone } from './market';

export function MarketIllustration() {
  return (
    <svg class="hero-visual" viewBox="0 0 600 208" aria-hidden="true">
      <defs>
        <pattern id="signal-grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="#577398" stroke-opacity=".25" />
        </pattern>
        <linearGradient id="signal-mask">
          <stop stop-color="white" stop-opacity="0" />
          <stop offset=".34" stop-color="white" />
          <stop offset=".88" stop-color="white" />
          <stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
        <mask id="signal-edges"><rect width="600" height="208" fill="url(#signal-mask)" /></mask>
        <linearGradient id="signal-fill" x2="0" y2="1">
          <stop stop-color="#f7c16c" stop-opacity=".15" />
          <stop offset="1" stop-color="#f7c16c" stop-opacity="0" />
        </linearGradient>
      </defs>
      <g mask="url(#signal-edges)">
        <rect width="600" height="208" fill="url(#signal-grid)" />
        <path d="M0 177H600M0 64H600M416 0V208" stroke="#8299bc" stroke-opacity=".22" stroke-dasharray="3 6" />
        <path d="M0 173L32 161 64 176 96 151 128 163 160 144 192 148 224 126 256 143 288 112 320 122 352 98 384 109 416 64 448 81 480 53 512 64 544 37 576 48 600 25V208H0Z" fill="url(#signal-fill)" />
        <path d="M0 188L32 174 64 186 96 170 128 178 160 165 192 166 224 151 256 159 288 145 320 155 352 133 384 141 416 117 448 127 480 101 512 115 544 91 576 103 600 85" fill="none" stroke="#658cb9" stroke-opacity=".37" />
        <path d="M0 173L32 161 64 176 96 151 128 163 160 144 192 148 224 126 256 143 288 112 320 122 352 98 384 109 416 64 448 81 480 53 512 64 544 37 576 48 600 25" fill="none" stroke="#f6bf68" stroke-opacity=".69" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="416" cy="64" r="13" fill="#f6bf68" fill-opacity=".08" stroke="#f6bf68" stroke-opacity=".28" />
        <circle cx="416" cy="64" r="4" fill="#fbd490" />
      </g>
    </svg>
  );
}

export function Sparkline(props: { values?: number[]; change: number | null }) {
  const points = createMemo(() => {
    const values = props.values?.filter(finite) ?? [];
    if (values.length < 2) return '';
    const min = Math.min(...values);
    const range = Math.max(...values) - min;
    return values.map((value, index) => {
      const x = 1 + index / (values.length - 1) * 110;
      const y = range ? 28 - (value - min) / range * 25 : 15;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(' ');
  });

  return (
    <Show when={points()} fallback={<span class="neutral">—</span>}>
      <svg class={`sparkline ${tone(props.change)}`} viewBox="0 0 112 32" aria-hidden="true">
        <polygon points={`1,32 ${points()} 111,32`} fill="currentColor" opacity=".09" />
        <polyline points={points()} fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </Show>
  );
}
