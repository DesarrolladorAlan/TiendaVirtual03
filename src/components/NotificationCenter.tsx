import React from 'react';
import { Bell, BellRing, CheckCheck, Truck, X } from 'lucide-react';
import type { PushNotificationItem } from '../types';

interface NotificationCenterProps {
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  notifications: PushNotificationItem[];
  toasts: PushNotificationItem[];
  onDismissToast: (id: string) => void;
  onMarkAllRead: () => void;
  onSelectNotification: (notif: PushNotificationItem) => void;
  pushEnabled: boolean;
  onEnablePush: () => void;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  drawerOpen,
  onCloseDrawer,
  notifications,
  toasts,
  onDismissToast,
  onMarkAllRead,
  onSelectNotification,
  pushEnabled,
  onEnablePush,
}) => {
  return (
    <>
      {/* Floating Real-Time Push Toast Stack (bottom right, max 2) */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
          aria-live="polite"
        >
          {toasts.slice(0, 2).map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto bg-slate-900 text-white rounded-xl shadow-xl border border-slate-800 p-4 flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] flex items-center justify-center shrink-0 mt-0.5">
                {toast.type === 'shipping' ? (
                  <Truck className="w-4 h-4 text-white" />
                ) : (
                  <BellRing className="w-4 h-4 text-white" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white">{toast.title}</p>
                <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">{toast.body}</p>
                {toast.trackingCode && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectNotification(toast);
                      onDismissToast(toast.id);
                    }}
                    className="mt-2 text-xs font-semibold text-blue-300 hover:text-blue-200 underline"
                  >
                    Ver seguimiento en vivo
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismissToast(toast.id)}
                aria-label="Descartar notificación"
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Slide-over Notification History Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]">
          <div
            className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-slate-200"
            role="dialog"
            aria-modal="true"
            aria-label="Centro de notificaciones push"
          >
            <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Notificaciones en vivo
                </h2>
                <p className="text-xs text-slate-500">
                  Actualizaciones de pedidos, pagos y despachos
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Cerrar notificaciones"
                className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-3.5 bg-[#FAF9F7] border-b border-slate-200/80 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onEnablePush}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>
                  {pushEnabled
                    ? 'Alertas push del navegador activas'
                    : 'Activar alertas del navegador'}
                </span>
              </button>

              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Marcar leídas</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <div className="p-10 text-center">
                  <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2.5" />
                  <p className="text-sm font-medium text-slate-800">Sin notificaciones nuevas</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Aquí aparecerán al instante las confirmaciones de pago y avances de envío.
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      onSelectNotification(n);
                      onCloseDrawer();
                    }}
                    className={`w-full text-left px-6 py-4 hover:bg-slate-50 transition-colors ${
                      n.read ? 'bg-white' : 'bg-[#1D4ED8]/[0.03]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {new Date(n.timestamp).toLocaleTimeString('es-PE', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{n.body}</p>
                    {n.trackingCode && (
                      <p className="mt-1.5 text-[11px] font-medium text-[#1D4ED8]">
                        Abrir rastreo {n.trackingCode} →
                      </p>
                    )}
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
