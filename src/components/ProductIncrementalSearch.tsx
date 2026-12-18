import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { formatPEN, type Product } from '../types';

interface ProductIncrementalSearchProps {
  products: Product[];
  selectedProductId: number;
  onSelect: (product: Product) => void;
  onQuickAdd?: (product: Product) => void;
  placeholder?: string;
}

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const ProductIncrementalSearch: React.FC<ProductIncrementalSearchProps> = ({
  products,
  selectedProductId,
  onSelect,
  onQuickAdd,
  placeholder = 'Buscar producto por código (SKU) o nombre...',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [remoteProducts, setRemoteProducts] = useState<Product[]>([]);
  const [searchingRemote, setSearchingRemote] = useState(false);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Debounced server-side incremental lookup for large catalogs (100+ / Hostinger MySQL)
  useEffect(() => {
    const q = query.trim();
    if (!open || q.length < 2) {
      setRemoteProducts([]);
      setSearchingRemote(false);
      return;
    }
    let cancelled = false;
    setSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/products?q=${encodeURIComponent(q)}`);
        if (!cancelled && res.ok) {
          const data = (await res.json()) as Product[];
          setRemoteProducts(Array.isArray(data) ? data : []);
        }
      } catch {
        // Keep local filtered results on network error
      } finally {
        if (!cancelled) setSearchingRemote(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, query]);

  const mergedProducts = useMemo(() => {
    if (remoteProducts.length === 0) return products;
    const byId = new Map<number, Product>();
    for (const p of products) byId.set(p.id, p);
    for (const p of remoteProducts) byId.set(p.id, p);
    return Array.from(byId.values());
  }, [products, remoteProducts]);

  const selectedProduct = useMemo(
    () => mergedProducts.find((p) => p.id === selectedProductId) || null,
    [mergedProducts, selectedProductId]
  );

  const { matches, totalMatches } = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) {
      return {
        matches: mergedProducts.slice(0, 25),
        totalMatches: mergedProducts.length,
      };
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    const filtered = mergedProducts.filter((p) => {
      const haystack = normalizeSearchText(`${p.sku} ${p.name} ${p.brand} ${p.category}`);
      return tokens.every((tok) => haystack.includes(tok));
    });
    // Prioritize exact/prefix SKU match or name prefix match
    filtered.sort((a, b) => {
      const aSku = normalizeSearchText(a.sku);
      const bSku = normalizeSearchText(b.sku);
      const aName = normalizeSearchText(a.name);
      const bName = normalizeSearchText(b.name);
      const aScore = (aSku === q ? 4 : aSku.startsWith(q) ? 3 : 0) + (aName.startsWith(q) ? 2 : 0);
      const bScore = (bSku === q ? 4 : bSku.startsWith(q) ? 3 : 0) + (bName.startsWith(q) ? 2 : 0);
      return bScore - aScore;
    });
    return {
      matches: filtered.slice(0, 30),
      totalMatches: filtered.length,
    };
  }, [mergedProducts, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const commitSelect = (prod: Product, quickAdd = false) => {
    onSelect(prod);
    if (quickAdd && onQuickAdd) {
      onQuickAdd(prod);
      setQuery('');
      setOpen(false);
      inputRef.current?.focus();
    } else {
      setQuery('');
      setOpen(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (matches.length > 0 ? (prev + 1) % matches.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        matches.length > 0 ? (prev - 1 + matches.length) % matches.length : 0
      );
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      const target = matches[activeIndex];
      if (target) {
        commitSelect(target, Boolean(onQuickAdd));
      }
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[260px]">
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={
            selectedProduct
              ? `${selectedProduct.sku} · ${selectedProduct.name} (${formatPEN(selectedProduct.price)} · Stock: ${selectedProduct.stock})`
              : placeholder
          }
          className="w-full pl-8 pr-8 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8] focus:bg-white placeholder:text-slate-700"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOpen(true);
              inputRef.current?.focus();
            }}
            aria-label="Limpiar búsqueda de producto"
            className="absolute right-2.5 text-slate-400 hover:text-slate-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute z-40 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
          <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              {searchingRemote
                ? 'Buscando en catálogo...'
                : totalMatches === 0
                  ? 'Sin coincidencias'
                  : totalMatches > matches.length
                    ? `Mostrando ${matches.length} de ${totalMatches} productos — escribe código o nombre para filtrar`
                    : `${totalMatches} ${totalMatches === 1 ? 'producto encontrado' : 'productos encontrados'}`}
            </span>
            <span className="hidden sm:inline text-slate-400">↑↓ navegar · Enter añadir</span>
          </div>

          {matches.length === 0 ? (
            <div className="px-3 py-4 text-xs text-slate-500 text-center">
              No se encontró ningún producto con &ldquo;{query}&rdquo;.
            </div>
          ) : (
            <ul role="listbox" className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {matches.map((p, idx) => {
                const isSelected = p.id === selectedProductId;
                const isHighlighted = idx === activeIndex;
                return (
                  <li
                    key={p.id}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                      isHighlighted ? 'bg-[#1D4ED8]/8' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => commitSelect(p, false)}
                      className="flex-1 min-w-0 text-left flex items-center gap-2"
                    >
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] font-semibold text-slate-700 shrink-0">
                        {p.sku}
                      </span>
                      <span className="font-medium text-slate-900 truncate">{p.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />}
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-mono font-semibold text-slate-900">
                        {formatPEN(p.price)}
                      </span>
                      <span
                        className={`font-mono text-[11px] ${
                          p.stock <= 0
                            ? 'text-rose-600'
                            : p.stock <= 5
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        Stk: {p.stock}
                      </span>
                      {onQuickAdd && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            commitSelect(p, true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-900 hover:bg-[#1D4ED8] text-white rounded-md transition-colors"
                          title="Agregar al detalle"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Añadir</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
