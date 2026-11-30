import { Show, createMemo } from 'solid-js';
import { finite, tone } from './market';

export function Sparkline(props: { values?: number[]; change: number | null }) {
  const points = createMemo(() => {
    const values = props.values?.filter(finite) ?? [];
    if (values.length < 2) return '';
    const min = Math.min(...values);
    const range = Math.max(...values) - min;
    return values.map((value, index) => {
      const x = 1 + (index / (values.length - 1)) * 102;
      const y = range ? 26 - ((value - min) / range) * 22 : 15;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  });

  return (
    <Show when={points()} fallback={<span class="neutral">—</span>}>
      <svg class={`sparkline ${tone(props.change)}`} viewBox="0 0 104 30" aria-hidden="true">
        <polyline
          points={points()}
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </Show>
  );
}
