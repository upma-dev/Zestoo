import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';

export interface DailySeriesPoint {
  label: string;
  date: string;
  orders: number;
  gmv: number;
  earning: number;
}

export interface OrderMixSlice {
  label: string;
  value: number;
  color: string;
  filterId: 'delivered' | 'cancelled' | 'preparing' | 'pending';
}

export function EqosyMetricCard({
  title,
  value,
  helper,
  icon,
  accent,
  onClick,
}: {
  title: string;
  value: string | number;
  helper: string;
  icon: React.ReactNode;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      className="group relative overflow-hidden rounded-2xl border border-neutral-200 bg-white cursor-pointer transition-all duration-300 hover:shadow-xl hover:-translate-y-1 active:scale-[0.98]"
    >
      <div className="relative flex flex-col gap-2 px-4 pb-4 pt-4 h-full">
        <div
          className={`absolute inset-0 opacity-40 transition-opacity duration-300 group-hover:opacity-60 ${accent}`}
        />
        <div className="relative flex items-center justify-between z-10">
          <div className="flex-1 min-w-0 mr-2">
            <p className="text-[10px] uppercase tracking-[0.18em] text-neutral-500 font-bold mb-1 truncate">
              {title}
            </p>
            <p className="text-xl font-bold text-neutral-900 leading-tight mb-1 truncate">
              {value}
            </p>
            <p className="text-[10px] text-neutral-500 font-medium line-clamp-1">{helper}</p>
          </div>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/90 ring-1 ring-neutral-200 shadow-sm transition-all duration-300 group-hover:scale-110 group-hover:rotate-6 group-hover:shadow-md">
            {icon}
          </div>
        </div>
        <div className="absolute bottom-2 right-2 opacity-0 transform translate-x-2 transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0">
          <ArrowUpRight className="h-3 w-3 text-neutral-400" />
        </div>
      </div>
    </div>
  );
}

function buildSmoothPath(points: { x: number; y: number }[]) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export const RevenueTrajectoryChart: React.FC<{ data: DailySeriesPoint[] }> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const safe = data.length > 0 ? data : [{ label: 'Today', date: '', orders: 0, gmv: 0, earning: 0 }];
    const width = 640;
    const height = 260;
    const padL = 48;
    const padR = 18;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const maxMoney = Math.max(100, ...safe.map((d) => Math.max(d.gmv, d.earning)));
    const maxOrders = Math.max(1, ...safe.map((d) => d.orders));
    const stepX = safe.length > 1 ? plotW / (safe.length - 1) : plotW / 2;

    const revPts = safe.map((d, i) => ({
      x: safe.length > 1 ? padL + i * stepX : padL + plotW / 2,
      y: padT + plotH - (d.gmv / maxMoney) * plotH,
    }));
    const comPts = safe.map((d, i) => ({
      x: safe.length > 1 ? padL + i * stepX : padL + plotW / 2,
      y: padT + plotH - (d.earning / maxMoney) * plotH,
    }));
    const orderBars = safe.map((d, i) => {
      const h = (d.orders / maxOrders) * (plotH * 0.45);
      const x = safe.length > 1 ? padL + i * stepX : padL + plotW / 2;
      return { x: x - 6, y: padT + plotH - h, w: 12, h: Math.max(d.orders > 0 ? 4 : 0, h) };
    });

    const revPath = buildSmoothPath(revPts);
    const comPath = buildSmoothPath(comPts);
    const revArea =
      revPts.length > 0
        ? `${revPath} L ${revPts[revPts.length - 1].x} ${padT + plotH} L ${revPts[0].x} ${padT + plotH} Z`
        : '';
    const comArea =
      comPts.length > 0
        ? `${comPath} L ${comPts[comPts.length - 1].x} ${padT + plotH} L ${comPts[0].x} ${padT + plotH} Z`
        : '';

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      y: padT + plotH - t * plotH,
      label: Math.round(t * maxMoney),
    }));

    return { safe, width, height, padL, padT, plotH, revPts, comPts, orderBars, revPath, comPath, revArea, comArea, yTicks };
  }, [data]);

  const hovered = hoverIdx !== null ? chart.safe[hoverIdx] : null;

  return (
    <div className="relative w-full">
      <div className="relative h-72 w-full">
        <svg viewBox={`0 0 ${chart.width} ${chart.height}`} className="h-full w-full overflow-visible">
          <defs>
            <linearGradient id="eqosyRevFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id="eqosyComFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#a855f7" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#a855f7" stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {chart.yTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={chart.padL}
                y1={t.y}
                x2={chart.width - 18}
                y2={t.y}
                stroke="#e5e7eb"
                strokeDasharray="3 3"
              />
              <text
                x={chart.padL - 8}
                y={t.y + 4}
                textAnchor="end"
                className="fill-neutral-500 text-[10px]"
              >
                ₹{t.label}
              </text>
            </g>
          ))}

          <path d={chart.revArea} fill="url(#eqosyRevFill)" />
          <path d={chart.comArea} fill="url(#eqosyComFill)" />
          <path d={chart.revPath} fill="none" stroke="#0ea5e9" strokeWidth="2.5" />
          <path d={chart.comPath} fill="none" stroke="#a855f7" strokeWidth="2.2" />

          {chart.orderBars.map((b, i) => (
            <rect
              key={i}
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              rx={4}
              fill="#ef4444"
              opacity={hoverIdx === i ? 0.95 : 0.78}
            />
          ))}

          {chart.revPts.map((pt, i) => (
            <g key={i}>
              {hoverIdx === i && (
                <line
                  x1={pt.x}
                  y1={chart.padT}
                  x2={pt.x}
                  y2={chart.padT + chart.plotH}
                  stroke="#cbd5e1"
                  strokeDasharray="3 3"
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoverIdx === i ? 5 : 3}
                fill="#0ea5e9"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <circle
                cx={chart.comPts[i].x}
                cy={chart.comPts[i].y}
                r={hoverIdx === i ? 4.5 : 2.5}
                fill="#a855f7"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              <text
                x={pt.x}
                y={chart.height - 8}
                textAnchor="middle"
                className="fill-neutral-500 text-[11px] font-medium"
              >
                {chart.safe[i].label}
              </text>
              <rect
                x={pt.x - 28}
                y={chart.padT}
                width={56}
                height={chart.plotH + 24}
                fill="transparent"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          ))}
        </svg>

        {hovered && hoverIdx !== null && (
          <div className="pointer-events-none absolute right-3 top-2 z-10 rounded-xl border border-neutral-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur-sm">
            <p className="font-bold text-neutral-900">
              {hovered.label} {hovered.date ? `(${hovered.date})` : ''}
            </p>
            <p className="mt-1 text-[#0284c7] font-semibold">Gross revenue: ₹{hovered.gmv}</p>
            <p className="text-[#9333ea] font-semibold">Commission: ₹{hovered.earning}</p>
            <p className="text-[#dc2626] font-semibold">Orders: {hovered.orders}</p>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-center gap-5 text-xs text-neutral-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#0ea5e9]" />
          Gross revenue
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#a855f7]" />
          Commission
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#ef4444]" />
          Orders
        </span>
      </div>
    </div>
  );
};

export const OrderMixDonutChart: React.FC<{
  slices: OrderMixSlice[];
  onSelectFilter: (filterId: OrderMixSlice['filterId']) => void;
}> = ({ slices, onSelectFilter }) => {
  const [hoveredLabel, setHoveredLabel] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.value, 0);

  const segments = useMemo(() => {
    const radius = 74;
    const circumference = 2 * Math.PI * radius;
    if (total === 0) {
      return [];
    }
    let acc = 0;
    return slices.map((s) => {
      const fraction = s.value / total;
      const dash = fraction * circumference;
      const offset = -acc * circumference;
      acc += fraction;
      return { ...s, radius, circumference, dash, offset };
    });
  }, [slices, total]);

  return (
    <div>
      <div className="relative flex h-56 items-center justify-center">
        <svg viewBox="0 0 200 200" className="h-52 w-52 -rotate-90">
          <circle
            cx="100"
            cy="100"
            r="74"
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="24"
          />
          {segments.map((seg) => (
            <circle
              key={seg.label}
              cx="100"
              cy="100"
              r={seg.radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={hoveredLabel === seg.label ? 28 : 24}
              strokeDasharray={`${Math.max(0, seg.dash - 3)} ${seg.circumference}`}
              strokeDashoffset={seg.offset}
              className="cursor-pointer transition-all duration-200"
              onMouseEnter={() => setHoveredLabel(seg.label)}
              onMouseLeave={() => setHoveredLabel(null)}
              onClick={() => onSelectFilter(seg.filterId)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-neutral-500">
            {hoveredLabel || 'Total'}
          </span>
          <span className="text-2xl font-bold text-neutral-900">
            {hoveredLabel
              ? slices.find((s) => s.label === hoveredLabel)?.value ?? 0
              : total}
          </span>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-center gap-3 text-xs text-neutral-700">
        {slices.map((item) => (
          <span key={item.label} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        {slices.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onSelectFilter(item.filterId)}
            className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-3 py-2 cursor-pointer hover:bg-neutral-50 hover:border-neutral-300 transition-all group"
          >
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full transition-transform group-hover:scale-125"
                style={{ background: item.color }}
              />
              <p className="text-sm text-neutral-800 group-hover:text-neutral-900">{item.label}</p>
            </div>
            <p className="text-sm font-semibold text-neutral-900">{item.value}</p>
          </button>
        ))}
      </div>
    </div>
  );
};

export const MomentumSnapshotChart: React.FC<{ data: DailySeriesPoint[] }> = ({ data }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const recent = data.slice(-6);
  const maxVal = Math.max(10, ...recent.map((d) => Math.max(d.orders * 40, d.earning)));

  return (
    <div>
      <div className="relative h-56 flex items-end justify-between gap-2 border-b border-neutral-200 pb-6 pt-4 px-2">
        {recent.map((d, idx) => {
          const ordersH = Math.max(d.orders > 0 ? 12 : 4, Math.round(((d.orders * 40) / maxVal) * 145));
          const commH = Math.max(d.earning > 0 ? 12 : 4, Math.round((d.earning / maxVal) * 145));
          return (
            <div
              key={d.date || idx}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="relative flex flex-1 flex-col items-center justify-end h-full cursor-pointer"
            >
              {hoverIdx === idx && (
                <div className="absolute -top-2 z-10 whitespace-nowrap rounded-lg border border-neutral-200 bg-white px-2 py-1 text-[10px] shadow-md">
                  <span className="font-bold text-neutral-900">{d.label}: </span>
                  <span className="text-[#0284c7] font-semibold">{d.orders} ord</span>
                  <span className="text-neutral-400"> • </span>
                  <span className="text-[#9333ea] font-semibold">₹{d.earning}</span>
                </div>
              )}
              <div className="flex items-end gap-1.5">
                <div
                  className="w-3.5 rounded-t-md bg-[#0ea5e9] transition-all duration-200"
                  style={{ height: `${ordersH}px` }}
                />
                <div
                  className="w-3.5 rounded-t-md bg-[#a855f7] transition-all duration-200"
                  style={{ height: `${commH}px` }}
                />
              </div>
              <span className="absolute -bottom-5 text-[11px] text-neutral-500">{d.label}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex items-center justify-center gap-5 text-xs text-neutral-600">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#0ea5e9]" />
          Orders
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#a855f7]" />
          Commission
        </span>
      </div>
    </div>
  );
};
