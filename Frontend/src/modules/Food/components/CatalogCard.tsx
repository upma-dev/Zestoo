import React from 'react';
import { Clock, Mic, Minus, Plus, Star } from 'lucide-react';
import { CatalogItem } from '../../../types';

interface CatalogCardProps {
  item: CatalogItem;
  quantity: number;
  onAdd: (item: CatalogItem) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onQuickVoiceOrder?: (item: CatalogItem) => void;
  onOpenDetail?: (item: CatalogItem) => void;
}

export const CatalogCard: React.FC<CatalogCardProps> = ({
  item,
  quantity,
  onAdd,
  onUpdateQty,
  onQuickVoiceOrder,
  onOpenDetail,
}) => {
  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg sm:rounded-3xl">
      <div
        onClick={() => onOpenDetail?.(item)}
        className={`relative aspect-[16/10] w-full overflow-hidden bg-slate-100 ${
          onOpenDetail ? 'cursor-pointer' : ''
        }`}
      >
        <img
          src={item.image}
          alt={item.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />

        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-2.5 sm:p-3">
          {item.bestseller ? (
            <span className="rounded-lg bg-slate-950/85 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-300 backdrop-blur-xs sm:px-2.5 sm:py-1">
              ★ Bestseller
            </span>
          ) : (
            <span className="rounded-lg bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-800 backdrop-blur-xs sm:px-2.5 sm:py-1">
              {item.category}
            </span>
          )}

          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs sm:px-2.5 sm:py-1 sm:text-[11px]">
            <Clock className="h-3 w-3 text-[#E11D48]" />
            {item.eta} • {item.distance}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-2 pt-7 sm:px-3.5 sm:pb-2.5">
          <div>
            <span className="inline-block rounded-md bg-[#E11D48] px-2 py-0.5 text-[10px] font-black tracking-wide text-white shadow-xs sm:text-[11px]">
              {item.offerTag}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-white/90 sm:text-[11px]">{item.unit}</span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <div
          onClick={() => onOpenDetail?.(item)}
          className={`flex items-start justify-between gap-2 ${
            onOpenDetail ? 'cursor-pointer' : ''
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span
                title={item.veg ? 'Pure Veg' : 'Non-Veg'}
                className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border ${
                  item.veg ? 'border-emerald-600' : 'border-rose-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    item.veg ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                />
              </span>
              <h3 className="truncate font-display text-sm font-extrabold text-slate-950 sm:text-base">
                {item.storeName}
              </h3>
            </div>
            <p className="mt-0.5 truncate text-xs font-bold text-slate-800 hover:text-[#E11D48] sm:text-sm">
              {item.name}
            </p>
          </div>

          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-emerald-700 px-1.5 py-0.5 text-[11px] font-extrabold text-white shadow-xs sm:px-2 sm:py-1 sm:text-xs">
            {item.rating}
            <Star className="h-3 w-3 fill-current" />
          </span>
        </div>

        <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500 sm:mt-1 sm:text-xs">
          {item.cuisineTag}
        </p>
        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-500 sm:mt-1.5 sm:text-xs">
          {item.description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-dashed border-slate-200 pt-2.5 sm:pt-3">
          <div className="flex items-baseline gap-1.5">
            <span className="font-display text-base font-black text-slate-950">₹{item.price}</span>
            {item.originalPrice && (
              <span className="text-xs text-slate-400 line-through">₹{item.originalPrice}</span>
            )}
            <span className="text-[10px] font-medium text-slate-400">for one</span>
          </div>

          {quantity === 0 ? (
            <div className="flex items-center gap-1.5">
              {onQuickVoiceOrder && (
                <button
                  type="button"
                  onClick={() => onQuickVoiceOrder(item)}
                  title="Bolkar Auto-Order"
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-slate-900 transition hover:bg-amber-100"
                >
                  <Mic className="h-3 w-3 text-[#E11D48]" />
                  Auto
                </button>
              )}
              <button
                type="button"
                onClick={() => onAdd(item)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#E11D48] bg-rose-50 px-4 py-1.5 text-xs font-black text-[#E11D48] shadow-xs transition hover:bg-[#E11D48] hover:text-white active:scale-95"
              >
                ADD
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1 rounded-xl bg-[#E11D48] p-1 text-white shadow-sm">
              <button
                type="button"
                onClick={() => onUpdateQty(item.id, -1)}
                aria-label="Decrease quantity"
                className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/15 transition hover:bg-white/25 active:scale-95"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-6 text-center text-xs font-black">{quantity}</span>
              <button
                type="button"
                onClick={() => onUpdateQty(item.id, 1)}
                aria-label="Increase quantity"
                className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/15 transition hover:bg-white/25 active:scale-95"
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
};
