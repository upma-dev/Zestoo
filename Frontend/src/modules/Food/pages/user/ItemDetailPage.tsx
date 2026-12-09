import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Mic, Minus, Plus, Star } from 'lucide-react';
import { CatalogItem } from '../../../../types';
import { fetchCatalogItemFromApi } from '../../../../services/api';

interface ItemDetailPageProps {
  itemId: string;
  catalog: CatalogItem[];
  cartQty: number;
  onAdd: (item: CatalogItem, qty: number) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onQuickVoiceOrder: (item: CatalogItem) => void;
  onBackHome: () => void;
}

export const ItemDetailPage: React.FC<ItemDetailPageProps> = ({
  itemId,
  catalog,
  cartQty,
  onAdd,
  onUpdateQty,
  onQuickVoiceOrder,
  onBackHome,
}) => {
  const localItem = catalog.find((c) => c.id === itemId) || null;
  const [item, setItem] = useState<CatalogItem | null>(localItem);
  const [loading, setLoading] = useState(!localItem);

  useEffect(() => {
    let active = true;
    fetchCatalogItemFromApi(itemId)
      .then((res) => {
        if (active && res) setItem(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [itemId]);

  if (loading && !item) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
        Loading dish details...
      </div>
    );
  }

  if (!item) {
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-10 text-center">
        <p className="font-display text-lg font-bold text-slate-900">Item not found</p>
        <button
          type="button"
          onClick={onBackHome}
          className="mt-4 rounded-xl bg-[#E11D48] px-4 py-2 text-xs font-extrabold text-white"
        >
          Back to Menu
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3 sm:space-y-4">
      <button
        type="button"
        onClick={onBackHome}
        className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 sm:inline-flex"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Menu
      </button>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-md sm:rounded-3xl sm:shadow-xl">
        <div className="relative aspect-[16/9] w-full bg-slate-100">
          <img src={item.image} alt={item.name} className="h-full w-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 text-white sm:p-6">
            <span className="inline-block rounded-lg bg-[#E11D48] px-2 py-0.5 text-[11px] font-black sm:px-2.5 sm:py-1 sm:text-xs">
              {item.offerTag}
            </span>
            <h1 className="mt-1.5 font-display text-xl font-black sm:mt-2 sm:text-3xl">
              {item.name}
            </h1>
            <p className="text-[11px] text-slate-200 sm:text-xs">
              {item.storeName} • {item.cuisineTag}
            </p>
          </div>
        </div>

        <div className="space-y-4 p-4 sm:space-y-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-extrabold text-white">
                {item.rating} <Star className="h-3 w-3 fill-current" />
              </span>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600">
                <Clock className="h-3.5 w-3.5 text-[#E11D48]" />
                {item.eta} • {item.distance}
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                {item.unit}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-black text-slate-950">₹{item.price}</span>
              {item.originalPrice && (
                <span className="text-sm text-slate-400 line-through">₹{item.originalPrice}</span>
              )}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-slate-600">{item.description}</p>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => onQuickVoiceOrder(item)}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-950 px-5 py-3 text-xs font-extrabold text-amber-300 hover:bg-slate-800"
            >
              <Mic className="h-4 w-4" />
              Bolkar Auto-Order
            </button>

            {cartQty === 0 ? (
              <button
                type="button"
                onClick={() => onAdd(item, 1)}
                className="flex-1 rounded-2xl bg-[#E11D48] px-6 py-3 text-sm font-black text-white shadow-md hover:bg-rose-700"
              >
                Add to Cart • ₹{item.price}
              </button>
            ) : (
              <div className="flex flex-1 items-center justify-between rounded-2xl bg-[#E11D48] px-4 py-2 text-white">
                <span className="text-xs font-bold">In Cart ({cartQty})</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.id, -1)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-6 text-center text-sm font-black">{cartQty}</span>
                  <button
                    type="button"
                    onClick={() => onUpdateQty(item.id, 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
