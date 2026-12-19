import React from 'react';
import { ArrowRight, Banknote, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  DEFAULT_PAYMENT_METHODS,
  formatPEN,
  type CartItem,
  type PaymentMethod,
  type PaymentMethodConfig,
} from '../types';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  enabledMethods?: PaymentMethodConfig;
  selectedPaymentMethod: PaymentMethod;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  onClose: () => void;
  onUpdateQuantity: (productId: number, variant: string, delta: number) => void;
  onRemoveItem: (productId: number, variant: string) => void;
  onCheckout: () => void;
}

const QUICK_PAYMENT_METHODS: Array<{
  id: PaymentMethod;
  label: string;
  textClass: string;
}> = [
  { id: 'visa', label: 'Visa', textClass: 'text-[#1A1F71]' },
  { id: 'yape', label: 'Yape', textClass: 'text-[#742284]' },
  { id: 'plin', label: 'Plin', textClass: 'text-[#00A3A1]' },
  { id: 'credito', label: 'Crédito', textClass: 'text-slate-900' },
  { id: 'contra_entrega', label: 'Efectivo', textClass: 'text-emerald-700' },
];

export const CartDrawer: React.FC<CartDrawerProps> = ({
  open,
  items,
  enabledMethods = DEFAULT_PAYMENT_METHODS,
  selectedPaymentMethod,
  onSelectPaymentMethod,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onCheckout,
}) => {
  if (!open) return null;

  const visibleMethods = QUICK_PAYMENT_METHODS.filter((pm) => enabledMethods[pm.id]);

  const subtotal = items.reduce((sum, item) => sum + item.product.price * item.quantity, 0);
  const freeShippingThreshold = 250;
  const shippingCost = subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : 18;
  const total = subtotal + shippingCost;
  const remainingForFreeShipping = Math.max(0, freeShippingThreshold - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / freeShippingThreshold) * 100));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]">
      <div
        className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-slate-200"
        role="dialog"
        aria-modal="true"
        aria-label="Carrito de compras"
      >
        <div className="px-6 py-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">Tu carrito</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {items.reduce((acc, i) => acc + i.quantity, 0)} artículos seleccionados
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito"
            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Free shipping indicator */}
        {items.length > 0 && (
          <div className="px-6 py-3 bg-[#FAF9F7] border-b border-slate-200/70">
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
              {remainingForFreeShipping === 0 ? (
                <span className="font-medium text-emerald-700">
                  Tienes envío gratis asegurado incluido
                </span>
              ) : (
                <span>
                  Te faltan{' '}
                  <strong className="font-mono tabular-nums text-slate-900">
                    {formatPEN(remainingForFreeShipping)}
                  </strong>{' '}
                  para envío gratis
                </span>
              )}
              <span className="font-mono tabular-nums text-[11px] text-slate-500">
                {progressPct}%
              </span>
            </div>
            <svg
              viewBox="0 0 100 3"
              preserveAspectRatio="none"
              className="w-full h-1.5 rounded-full overflow-hidden bg-slate-200"
              aria-hidden="true"
            >
              <rect x="0" y="0" width={progressPct} height="3" fill="#1D4ED8" rx="1.5" />
            </svg>
          </div>
        )}

        {/* Itemized list */}
        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-slate-100">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                <ShoppingBag className="w-5 h-5" />
              </div>
              <p className="font-display text-base font-semibold text-slate-900">
                Tu carrito está vacío
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-xs">
                Agrega productos del catálogo para realizar tu pedido con Visa, Yape, Plin,
                tarjeta de crédito o Efectivo contra entrega.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-[#1D4ED8] rounded-lg transition-colors"
              >
                Explorar catálogo
              </button>
            </div>
          ) : (
            items.map((item) => (
              <div key={`${item.product.id}-${item.variant}`} className="py-4 flex gap-4">
                <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#F3F1ED] shrink-0">
                  <SafeImage
                    src={item.product.imageUrl}
                    alt={item.product.name}
                    position={item.product.imagePosition}
                    className="w-full h-full"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {item.product.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.product.id, item.variant)}
                      aria-label={`Quitar ${item.product.name}`}
                      className="text-slate-400 hover:text-rose-600 p-1 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{item.variant}</p>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg">
                      <button
                        type="button"
                        onClick={() => onUpdateQuantity(item.product.id, item.variant, -1)}
                        aria-label="Restar unidad"
                        className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-l-lg"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-8 text-center font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= item.product.stock}
                        onClick={() => onUpdateQuantity(item.product.id, item.variant, 1)}
                        aria-label="Sumar unidad"
                        className="w-7 h-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40 rounded-r-lg"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                      {formatPEN(item.product.price * item.quantity)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Summary footer + Interactive Payment Selector (with Efectivo directly visible) */}
        {items.length > 0 && (
          <div className="p-6 border-t border-slate-200 bg-[#FAF9F7] space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-800">
                  Forma de pago preferida
                </span>
                {selectedPaymentMethod === 'contra_entrega' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <Banknote className="w-3.5 h-3.5" />
                    Efectivo al recibir
                  </span>
                )}
              </div>
              <div
                className={`grid gap-1.5 ${
                  visibleMethods.length <= 2
                    ? 'grid-cols-2'
                    : visibleMethods.length === 3
                      ? 'grid-cols-3'
                      : visibleMethods.length === 4
                        ? 'grid-cols-4'
                        : 'grid-cols-5'
                }`}
                role="radiogroup"
                aria-label="Forma de pago"
              >
                {visibleMethods.map((pm) => {
                  const active = selectedPaymentMethod === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => onSelectPaymentMethod(pm.id)}
                      className={`py-2 px-1.5 rounded-lg border text-center transition-all ${
                        active
                          ? 'border-[#1D4ED8] bg-white ring-1 ring-[#1D4ED8] shadow-xs'
                          : 'border-slate-200 bg-white/70 hover:border-slate-300'
                      }`}
                    >
                      <span className={`block font-display text-[11px] font-bold ${pm.textClass}`}>
                        {pm.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                {selectedPaymentMethod === 'contra_entrega'
                  ? 'Pagarás el 100% en efectivo o POS móvil cuando entreguemos tu pedido.'
                  : enabledMethods.contra_entrega
                    ? 'Puedes pagar el 100% ahora o abonar una parte y dejar el saldo en efectivo contra entrega.'
                    : 'Pago 100% en línea con comprobante electrónico SUNAT.'}
              </p>
            </div>

            <div className="space-y-1.5 text-sm pt-2 border-t border-slate-200/80">
              <div className="flex justify-between text-slate-600 text-xs">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPEN(subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-600 text-xs">
                <span>Envío Express GPS</span>
                <span className="font-mono tabular-nums">
                  {shippingCost === 0 ? 'Gratis' : formatPEN(shippingCost)}
                </span>
              </div>
              <div className="pt-2 border-t border-slate-200 flex justify-between font-semibold text-slate-900 text-base">
                <span>Total</span>
                <span className="font-mono tabular-nums">{formatPEN(total)}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onCheckout}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-xl transition-colors"
            >
              <span>
                {selectedPaymentMethod === 'contra_entrega'
                  ? 'Continuar con pago en Efectivo'
                  : 'Continuar al pago'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
