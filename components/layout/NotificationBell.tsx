import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { fetchNotifications, markNotificationRead, type AppNotice } from '../../services/calendarService';

export const NotificationBell: React.FC<{ userId: string; onOpenWorkouts?: () => void }> = ({ userId, onOpenWorkouts }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotice[]>([]);

  const reload = () => {
    void fetchNotifications().then(setItems).catch(() => setItems([]));
  };

  useEffect(() => {
    setItems([]);
    reload();
    const timer = window.setInterval(reload, 30000);
    return () => window.clearInterval(timer);
  }, [userId]);

  const unread = items.filter((item) => !item.readAt).length;

  return (
    <div className="relative">
      <button
        type="button"
        className="nb-btn nb-btn-ghost px-3 text-xs"
        aria-label={unread ? `Értesítések, ${unread} olvasatlan` : 'Értesítések'}
        onClick={() => { setOpen((value) => !value); reload(); }}
      >
        <Bell className="h-4 w-4" />
        <span className="hidden sm:inline">Értesítés</span>
        {unread > 0 && <span>{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-[120] mt-2 w-[min(20rem,calc(100vw-1.5rem))] rounded-[18px] border-[3px] border-black bg-[#fffdf8] p-3 shadow-[4px_4px_0_#161616]">
          {items.length === 0 && <div className="text-sm font-bold">Nincs értesítés.</div>}
          <div className="max-h-80 space-y-2 overflow-auto">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`block w-full rounded-xl border-[3px] border-black p-2 text-left ${item.readAt ? 'bg-white' : 'bg-[#f6c945]'}`}
                onClick={() => {
                  void markNotificationRead(item.id).then(reload);
                  setOpen(false);
                  onOpenWorkouts?.();
                }}
              >
                <div className="text-sm font-black">{item.title}</div>
                <div className="text-xs font-bold">{item.body}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
