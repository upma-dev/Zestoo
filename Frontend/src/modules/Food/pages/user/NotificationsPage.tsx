import React from 'react';
import { ArrowLeft, Bell, CheckCheck, Volume2 } from 'lucide-react';
import { AiNotification } from '../../../../types';
import { speakAnnouncement } from '../../../../services/speechAndSound';

interface NotificationsPageProps {
  notifications: AiNotification[];
  onMarkAllRead: () => void;
  onViewOrder: (orderId: string) => void;
  onBackHome: () => void;
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  notifications,
  onMarkAllRead,
  onViewOrder,
  onBackHome,
}) => {
  return (
    <div className="mx-auto max-w-3xl space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 sm:inline-flex"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Menu
        </button>
        {notifications.length > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-3 py-1.5 text-xs font-bold text-amber-300"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:rounded-3xl sm:p-5">
        <div className="mb-3 flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-[#E11D48]">
            <Bell className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-display text-base font-black text-slate-950 sm:text-lg">
              AI Spoken Order Alerts
            </h1>
            <p className="text-[11px] text-slate-500 sm:text-xs">
              Real-time voice alerts from Restaurant &amp; Captain
            </p>
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            No alerts yet — place an order to receive live spoken updates!
          </p>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 sm:rounded-2xl sm:p-3.5 ${
                  n.read ? 'border-slate-200 bg-slate-50/70' : 'border-rose-200 bg-rose-50/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-sm font-black text-slate-950">
                    {n.title}
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                    {n.aiProvider === 'gemini' ? 'Gemini AI' : 'Zestoo AI'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700">{n.spokenMessage}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-400">
                    Order {n.orderId} • {new Date(n.createdAt).toLocaleTimeString()}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => speakAnnouncement(n.spokenMessage)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-950 px-3 py-1.5 text-[11px] font-bold text-amber-300"
                    >
                      <Volume2 className="h-3 w-3" />
                      Listen
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewOrder(n.orderId)}
                      className="rounded-xl bg-[#E11D48] px-3 py-1.5 text-[11px] font-bold text-white"
                    >
                      View Order →
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
