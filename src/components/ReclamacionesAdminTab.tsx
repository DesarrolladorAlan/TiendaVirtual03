import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import {
  formatPEN,
  type Reclamacion,
  type ReclamacionEstado,
} from '../types';

interface ReclamacionesAdminTabProps {
  adminToken: string;
  onFeedback: (msg: string) => void;
}

const ESTADO_META: Record<ReclamacionEstado, { label: string; cls: string }> = {
  PENDIENTE: { label: 'Pendiente', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  EN_ATENCION: { label: 'En atención', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  ATENDIDO: { label: 'Atendido', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

export const ReclamacionesAdminTab: React.FC<ReclamacionesAdminTabProps> = ({
  adminToken,
  onFeedback,
}) => {
  const [items, setItems] = useState<Reclamacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<
    Record<number, { estado: ReclamacionEstado; respuesta: string }>
  >({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/reclamaciones', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as Reclamacion[];
      setItems(data);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const r of data) {
          if (!next[r.id]) {
            next[r.id] = { estado: r.estado, respuesta: r.respuestaProveedor };
          }
        }
        return next;
      });
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (rec: Reclamacion) => {
    const draft = drafts[rec.id] || { estado: rec.estado, respuesta: rec.respuestaProveedor };
    setSavingId(rec.id);
    onFeedback('');
    try {
      const res = await fetch(`/api/admin/reclamaciones/${rec.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          estado: draft.estado,
          respuestaProveedor: draft.respuesta,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo actualizar la reclamación.');
      onFeedback(`Hoja ${rec.codigo} actualizada a "${ESTADO_META[draft.estado].label}".`);
      await load();
    } catch (err) {
      onFeedback(err instanceof Error ? err.message : 'Error al guardar respuesta.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Libro de Reclamaciones Virtual (Indecopi)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Registro oficial de reclamos y quejas enviadas desde la tienda. Plazo legal máximo
              de respuesta: 15 días hábiles.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-[#FAF9F7] hover:bg-slate-100 border border-slate-200 rounded-xl self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Actualizar</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" />
          <span>Cargando hojas de reclamación...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          No hay reclamos ni quejas registradas hasta el momento.
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((rec) => {
            const draft = drafts[rec.id] || {
              estado: rec.estado,
              respuesta: rec.respuestaProveedor,
            };
            const meta = ESTADO_META[rec.estado];
            return (
              <div
                key={rec.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {rec.codigo}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {rec.tipo}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${meta.cls}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <span className="text-xs font-mono text-slate-500">
                    {new Date(rec.createdAt).toLocaleString('es-PE')}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Consumidor:</span>{' '}
                      <strong className="text-slate-900">{rec.nombreCompleto}</strong> ({rec.nroDoc})
                    </p>
                    <p>
                      <span className="text-slate-500">Contacto:</span> {rec.email} · {rec.telefono}
                    </p>
                    <p>
                      <span className="text-slate-500">Domicilio:</span> {rec.domicilio}
                    </p>
                    {rec.esMenor && (
                      <p>
                        <span className="text-slate-500">Apoderado:</span> {rec.apoderado}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <p>
                      <span className="text-slate-500">Bien ({rec.bienTipo}):</span>{' '}
                      <strong className="text-slate-900">{rec.descripcionBien}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Monto reclamado:</span>{' '}
                      <span className="font-mono">{formatPEN(rec.montoReclamado)}</span>
                      {rec.nroPedido ? ` · Pedido: ${rec.nroPedido}` : ''}
                    </p>
                    <p>
                      <span className="text-slate-500">Detalle:</span> {rec.detalle}
                    </p>
                    <p>
                      <span className="text-slate-500">Pedido del cliente:</span>{' '}
                      {rec.pedidoConsumidor}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Estado
                    </label>
                    <select
                      value={draft.estado}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [rec.id]: {
                            ...draft,
                            estado: e.target.value as ReclamacionEstado,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                    >
                      <option value="PENDIENTE">Pendiente</option>
                      <option value="EN_ATENCION">En atención</option>
                      <option value="ATENDIDO">Atendido</option>
                    </select>
                  </div>
                  <div className="md:col-span-7">
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Respuesta oficial del proveedor
                    </label>
                    <input
                      type="text"
                      value={draft.respuesta}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [rec.id]: { ...draft, respuesta: e.target.value },
                        }))
                      }
                      placeholder="Escribe la respuesta o solución brindada al consumidor..."
                      className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      disabled={savingId === rec.id}
                      onClick={() => handleSave(rec)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{savingId === rec.id ? '...' : 'Guardar'}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
