import React, { useState } from 'react';
import { Check, Minus, Plus, ShieldCheck, ShoppingBag, Star, Truck, X } from 'lucide-react';
import { formatPEN, type Product } from '../types';
import { SafeImage } from './SafeImage';

interface ProductDetailModalProps {
  product: Product;
  onClose: () => void;
  onAddToCart: (product: Product, variant: string, quantity: number) => void;
  onBuyNow: (product: Product, variant: string, quantity: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
}) => {
  const [selectedVariant, setSelectedVariant] = useState(product.variants[0] || 'Estándar');
  const [quantity, setQuantity] = useState(1);

  const outOfStock = product.stock <= 0;
  const maxQty = Math.max(1, product.stock);
  const discountPct =
    product.compareAtPrice && product.compareAtPrice > product.price
      ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar detalle de producto"
          className="absolute top-4 right-4 z-10 w-10 h-10 flex items-center justify-center rounded-full bg-white/90 hover:bg-slate-100 text-slate-700 border border-slate-200 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left: Product visual gallery */}
          <div className="md:col-span-6 bg-[#F3F1ED] flex flex-col justify-between">
            <div className="aspect-[4/3] md:aspect-auto md:h-full w-full overflow-hidden">
              <SafeImage
                src={product.imageUrl}
                alt={product.name}
                position={product.imagePosition}
                className="w-full h-full"
              />
            </div>
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="md:col-span-6 p-6 sm:p-8 flex flex-col justify-between max-h-[85vh] overflow-y-auto">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>{product.brand}</span>
                <span aria-hidden="true">·</span>
                <span>{product.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{product.sku}</span>
              </div>

              <h2 className="mt-2 font-display text-2xl font-semibold text-slate-900 leading-tight pr-8">
                {product.name}
              </h2>

              <div className="mt-2.5 flex items-center gap-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1 font-mono tabular-nums font-medium text-slate-900">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  {product.rating.toFixed(1)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{product.reviewCount} reseñas verificadas</span>
                <span aria-hidden="true">·</span>
                <span className={outOfStock ? 'text-rose-600 font-medium' : 'text-emerald-700 font-medium'}>
                  {outOfStock ? 'Agotado' : `${product.stock} en stock`}
                </span>
              </div>

              <div className="mt-5 flex items-baseline gap-3">
                <span className="font-mono tabular-nums text-2xl font-semibold text-slate-900">
                  {formatPEN(product.price)}
                </span>
                {product.compareAtPrice && product.compareAtPrice > product.price && (
                  <>
                    <span className="font-mono tabular-nums text-sm text-slate-400 line-through">
                      {formatPEN(product.compareAtPrice)}
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">
                      Ahorras {discountPct}%
                    </span>
                  </>
                )}
              </div>

              <p className="mt-4 text-sm text-slate-600 leading-relaxed">{product.description}</p>

              {/* Variants selector */}
              {product.variants.length > 0 && (
                <div className="mt-6">
                  <p className="text-xs font-semibold text-slate-800 mb-2">
                    Presentación: <span className="font-normal text-slate-600">{selectedVariant}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((variant) => {
                      const active = selectedVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 text-[#1D4ED8]'
                              : 'border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          {variant}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quantity stepper + Primary CTAs */}
              <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="inline-flex items-center justify-between border border-slate-200 rounded-xl px-2 py-1.5 bg-[#FAF9F7]">
                  <button
                    type="button"
                    disabled={quantity <= 1}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Disminuir cantidad"
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white text-slate-700 disabled:opacity-40"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono tabular-nums text-sm font-semibold text-slate-900">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= maxQty || outOfStock}
                    onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                    aria-label="Aumentar cantidad"
                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white text-slate-700 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => {
                    onAddToCart(product, selectedVariant, quantity);
                    onClose();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Agregar al carrito</span>
                </button>
              </div>

              <button
                type="button"
                disabled={outOfStock}
                onClick={() => {
                  onBuyNow(product, selectedVariant, quantity);
                  onClose();
                }}
                className="mt-3 w-full py-3 px-4 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-300 rounded-xl transition-colors"
              >
                {outOfStock
                  ? 'Producto sin stock'
                  : `Comprar ahora · ${formatPEN(product.price * quantity)}`}
              </button>

              {/* Specs & Delivery */}
              <div className="mt-6 pt-5 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center gap-2.5 text-xs text-slate-600">
                  <Truck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                  <span>{product.shippingLabel} con rastreo GPS en vivo</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-600">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Acepta Visa, Yape, Plin, Crédito y Efectivo contra entrega</span>
                </div>
              </div>

              {product.specs.length > 0 && (
                <div className="mt-5 pt-5 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-800 mb-2.5">
                    Especificaciones destacadas
                  </p>
                  <ul className="space-y-1.5">
                    {product.specs.map((spec, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                        <Check className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                        <span>{spec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
