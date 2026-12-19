import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileText,
  Lock,
  Printer,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import {
  formatPEN,
  type EmisorConfig,
  type LegalSectionId,
  type Reclamacion,
  type ReclamacionBien,
  type ReclamacionTipo,
  type SunatDocType,
} from '../types';

interface LegalModalProps {
  initialSection: LegalSectionId;
  emisor: EmisorConfig | null;
  onClose: () => void;
}

const TABS: Array<{ id: LegalSectionId; label: string; icon: React.ReactNode }> = [
  { id: 'terminos', label: 'Términos y condiciones', icon: <FileText className="w-3.5 h-3.5" /> },
  {
    id: 'envios_devoluciones',
    label: 'Envíos y devoluciones',
    icon: <Truck className="w-3.5 h-3.5" />,
  },
  { id: 'privacidad', label: 'Política de privacidad', icon: <Lock className="w-3.5 h-3.5" /> },
  {
    id: 'reclamaciones',
    label: 'Libro de Reclamaciones',
    icon: <BookOpen className="w-3.5 h-3.5" />,
  },
];

export const LegalModal: React.FC<LegalModalProps> = ({
  initialSection,
  emisor,
  onClose,
}) => {
  const [section, setSection] = useState<LegalSectionId>(initialSection);

  // Libro de Reclamaciones state
  const [tipoDoc, setTipoDoc] = useState<SunatDocType>('1');
  const [nroDoc, setNroDoc] = useState('');
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [domicilio, setDomicilio] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [esMenor, setEsMenor] = useState(false);
  const [apoderado, setApoderado] = useState('');
  const [bienTipo, setBienTipo] = useState<ReclamacionBien>('PRODUCTO');
  const [montoReclamado, setMontoReclamado] = useState('');
  const [nroPedido, setNroPedido] = useState('');
  const [descripcionBien, setDescripcionBien] = useState('');
  const [tipo, setTipo] = useState<ReclamacionTipo>('RECLAMO');
  const [detalle, setDetalle] = useState('');
  const [pedidoConsumidor, setPedidoConsumidor] = useState('');
  const [aceptoDeclaracion, setAceptoDeclaracion] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<Reclamacion | null>(null);

  const razonSocial = emisor?.razonSocial || emisor?.nombreComercial || 'La Empresa';
  const nombreComercial = emisor?.nombreComercial || emisor?.razonSocial || 'Tienda Online';
  const ruc = emisor?.ruc || '';
  const direccion = emisor?.direccion || '';
  const telefonoEmpresa = emisor?.telefono || '';

  const handleSubmitReclamacion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!aceptoDeclaracion) {
      setError('Marca la casilla declarando que la información proporcionada es verdadera.');
      return;
    }
    if (esMenor && !apoderado.trim()) {
      setError('Indica el nombre del padre, madre o apoderado legal.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/reclamaciones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipoDoc,
          nroDoc: nroDoc.trim(),
          nombreCompleto: nombreCompleto.trim(),
          domicilio: domicilio.trim(),
          telefono: telefono.trim(),
          email: email.trim(),
          esMenor,
          apoderado: apoderado.trim(),
          bienTipo,
          montoReclamado: Number(montoReclamado || 0),
          nroPedido: nroPedido.trim(),
          descripcionBien: descripcionBien.trim(),
          tipo,
          detalle: detalle.trim(),
          pedidoConsumidor: pedidoConsumidor.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo registrar la hoja de reclamación.');
      }
      setReceipt(data as Reclamacion);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al enviar tu reclamación.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setReceipt(null);
    setNroDoc('');
    setNombreCompleto('');
    setDomicilio('');
    setTelefono('');
    setEmail('');
    setEsMenor(false);
    setApoderado('');
    setMontoReclamado('');
    setNroPedido('');
    setDescripcionBien('');
    setDetalle('');
    setPedidoConsumidor('');
    setAceptoDeclaracion(false);
    setError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Información legal y Libro de Reclamaciones"
    >
      <div className="relative w-full max-w-4xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#FAF9F7]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#1D4ED8]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Información Legal y Protección al Consumidor
              </h2>
              <p className="text-[11px] text-slate-500">
                {razonSocial} · RUC {ruc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana legal"
            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-200/70 text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="px-6 py-3 border-b border-slate-200 bg-white flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                section === t.id
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                  : 'border-slate-200 bg-[#FAF9F7] text-slate-700 hover:border-slate-300'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 text-sm text-slate-700 leading-relaxed space-y-5">
          {section === 'terminos' && (
            <article className="space-y-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  Términos y Condiciones de Uso y Compra
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Última actualización: diciembre 2026 · Aplicable en la República del Perú
                </p>
              </div>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">1. Identificación del proveedor</h4>
                <p>
                  El presente sitio web es operado por <strong>{razonSocial}</strong> (nombre
                  comercial <strong>{nombreComercial}</strong>), con RUC{' '}
                  <span className="font-mono">{ruc}</span>, domicilio fiscal en {direccion} y
                  teléfono de atención {telefonoEmpresa}.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">
                  2. Precios, moneda y comprobantes SUNAT
                </h4>
                <p>
                  Todos los precios publicados están expresados en <strong>Soles (S/)</strong> e
                  incluyen el Impuesto General a las Ventas (<strong>IGV 18%</strong>). Por cada
                  compra emitimos Boleta de Venta Electrónica (03) o Factura Electrónica (01)
                  conforme a la normativa de SUNAT, previa validación del documento de identidad
                  (DNI, Carnet de Extranjería o RUC).
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">3. Medios de pago y validación</h4>
                <p>
                  Aceptamos pagos mediante tarjetas Visa, Mastercard, American Express, billeteras
                  digitales (<strong>Yape y Plin</strong>), efectivo contra entrega y modalidad de
                  adelanto más saldo contra entrega. En pagos con Yape/Plin por QR, el pedido queda
                  registrado como pendiente de verificación hasta confirmar el abono efectivo en
                  nuestra cuenta.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">4. Stock y confirmación de pedido</h4>
                <p>
                  La disponibilidad de productos se actualiza en tiempo real. Si por un motivo
                  excepcional de inventario no fuera posible despachar un artículo confirmado, se
                  notificará al cliente para ofrecer el cambio equivalente o el reembolso íntegro
                  del monto pagado.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">
                  5. Propiedad intelectual y legislación aplicable
                </h4>
                <p>
                  Las marcas, fotografías, textos y diseños de esta tienda son propiedad de{' '}
                  {nombreComercial} o de sus titulares autorizados. Estos términos se rigen por las
                  leyes de la República del Perú, en especial el Código de Protección y Defensa del
                  Consumidor (Ley N.º 29571).
                </p>
              </section>
            </article>
          )}

          {section === 'envios_devoluciones' && (
            <article className="space-y-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  Políticas de Envío, Cambios y Devoluciones
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Cobertura Lima Metropolitana y provincias del Perú
                </p>
              </div>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">1. Modalidades y plazos de entrega</h4>
                <ul className="list-disc list-inside space-y-1">
                  <li>
                    <strong>Envío Express Lima Metropolitana:</strong> 24 a 48 horas hábiles tras
                    confirmar el pago. Envío gratuito en compras desde S/ 250.00.
                  </li>
                  <li>
                    <strong>Envíos a provincias:</strong> 2 a 5 días hábiles mediante operador
                    logístico o agencia autorizada, con código de seguimiento en línea.
                  </li>
                  <li>
                    <strong>Recojo en tienda:</strong> Gratis, disponible una vez recibida la
                    confirmación de pedido listo (presentando DNI y código de pedido).
                  </li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">2. Cambios y devoluciones</h4>
                <p>
                  El cliente puede solicitar un cambio o devolución dentro de los{' '}
                  <strong>7 días calendario</strong> siguientes a la recepción del pedido, siempre
                  que el producto se encuentre sin uso, en su empaque original sellado, con todos
                  sus accesorios, manuales y comprobante de pago (boleta o factura).
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">3. Garantía por defecto de fábrica</h4>
                <p>
                  Todos los equipos cuentan con garantía oficial contra defectos de fabricación. Si
                  un artículo presenta fallas atribuibles a origen, gestionaremos la revisión
                  técnica, reparación, reemplazo por unidad nueva o devolución del dinero mediante
                  Nota de Crédito electrónica (07).
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">4. Plazos de reembolso</h4>
                <p>
                  Una vez aprobada la devolución y recibida la mercadería en almacén, el reembolso
                  se realiza por el mismo medio de pago utilizado: 24–72 horas hábiles para Yape,
                  Plin o transferencia bancaria, y de 5 a 15 días hábiles para tarjetas según los
                  tiempos de la entidad emisora.
                </p>
              </section>
            </article>
          )}

          {section === 'privacidad' && (
            <article className="space-y-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  Política de Privacidad y Protección de Datos Personales
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Conforme a la Ley N.º 29733 y su Reglamento (D.S. N.º 003-2013-JUS)
                </p>
              </div>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">1. Datos que recopilamos</h4>
                <p>
                  Recopilamos únicamente los datos necesarios para procesar tus compras y emitir
                  comprobantes electrónicos: tipo y número de documento (DNI/CE/RUC), nombres o
                  razón social, dirección de entrega, ubigeo, correo electrónico y teléfono de
                  contacto.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">2. Finalidad del tratamiento</h4>
                <ul className="list-disc list-inside space-y-1">
                  <li>Emitir boletas, facturas, guías de remisión y notas de crédito ante SUNAT.</li>
                  <li>Coordinar envíos, recojo en tienda y notificaciones de seguimiento.</li>
                  <li>Atender consultas, garantías, devoluciones y el Libro de Reclamaciones.</li>
                  <li>Cumplir obligaciones contables, tributarias y legales vigentes en Perú.</li>
                </ul>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">
                  3. Seguridad y confidencialidad
                </h4>
                <p>
                  Tus datos se transmiten mediante conexión cifrada <strong>HTTPS (TLS)</strong>.
                  No vendemos ni cedemos tu información personal a terceros con fines publicitarios;
                  solo la compartimos con operadores logísticos y entidades de facturación o pago
                  indispensables para completar tu pedido.
                </p>
              </section>

              <section className="space-y-1.5">
                <h4 className="font-semibold text-slate-900">4. Derechos ARCO</h4>
                <p>
                  En cualquier momento puedes ejercer tus derechos de <strong>Acceso, Rectificación,
                  Cancelación y Oposición (ARCO)</strong> escribiendo a nuestro canal de atención al
                  teléfono {telefonoEmpresa} o acercándote a {direccion}, adjuntando copia de tu
                  documento de identidad.
                </p>
              </section>
            </article>
          )}

          {section === 'reclamaciones' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h3 className="font-display text-xl font-semibold text-slate-900">
                    Libro de Reclamaciones Virtual
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Conforme al Código de Protección y Defensa del Consumidor (Ley N.º 29571) y
                    D.S. N.º 011-2011-PCM
                  </p>
                </div>
                <div className="text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl px-3.5 py-2 text-slate-700 shrink-0">
                  <p className="font-semibold text-slate-900">{razonSocial}</p>
                  <p className="font-mono text-[11px]">RUC {ruc}</p>
                </div>
              </div>

              {receipt ? (
                <div className="space-y-5">
                  <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <div className="flex items-center gap-2 text-emerald-800 font-semibold">
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Hoja de Reclamación registrada correctamente</span>
                    </div>
                    <p className="text-xs text-emerald-900/90">
                      Tu constancia ha sido generada con el código{' '}
                      <strong className="font-mono text-sm">{receipt.codigo}</strong>. La
                      respuesta será atendida en un plazo máximo de{' '}
                      <strong>15 días hábiles</strong> improrrogables.
                    </p>
                  </div>

                  <div className="bg-[#FAF9F7] border border-slate-200 rounded-2xl p-5 space-y-3 text-xs">
                    <div className="flex justify-between border-b border-slate-200 pb-2">
                      <span className="font-semibold text-slate-900">
                        {receipt.tipo} N.º {receipt.codigo}
                      </span>
                      <span className="font-mono text-slate-600">
                        {new Date(receipt.createdAt).toLocaleString('es-PE')}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <p>
                        <span className="text-slate-500">Consumidor:</span>{' '}
                        <strong className="text-slate-900">{receipt.nombreCompleto}</strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Documento:</span>{' '}
                        <span className="font-mono text-slate-900">{receipt.nroDoc}</span>
                      </p>
                      <p>
                        <span className="text-slate-500">Correo / Teléfono:</span>{' '}
                        <span className="text-slate-900">
                          {receipt.email} · {receipt.telefono}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-500">Bien ({receipt.bienTipo}):</span>{' '}
                        <span className="text-slate-900">
                          {receipt.descripcionBien} ({formatPEN(receipt.montoReclamado)})
                        </span>
                      </p>
                    </div>
                    <div className="pt-2 border-t border-slate-200 space-y-1.5">
                      <p>
                        <span className="text-slate-500">Detalle:</span> {receipt.detalle}
                      </p>
                      <p>
                        <span className="text-slate-500">Pedido del consumidor:</span>{' '}
                        {receipt.pedidoConsumidor}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Imprimir constancia</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetForm}
                      className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl"
                    >
                      Registrar otra hoja
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitReclamacion} className="space-y-5">
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900">
                    <strong>Reclamo:</strong> disconformidad relacionada a los productos o servicios
                    adquiridos. <strong>Queja:</strong> malestar respecto a la atención al público
                    (no vinculada directamente al bien contratado).
                  </div>

                  {/* 1. Consumidor */}
                  <div className="space-y-3">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      1. Identificación del consumidor reclamante
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tipo doc.
                        </label>
                        <select
                          value={tipoDoc}
                          onChange={(e) => setTipoDoc(e.target.value as SunatDocType)}
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        >
                          <option value="1">DNI</option>
                          <option value="4">Carnet de Extranjería</option>
                          <option value="6">RUC</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Número de documento
                        </label>
                        <input
                          type="text"
                          required
                          value={nroDoc}
                          onChange={(e) => setNroDoc(e.target.value)}
                          placeholder="Ej. 45891234"
                          className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Teléfono / Celular
                        </label>
                        <input
                          type="tel"
                          required
                          value={telefono}
                          onChange={(e) => setTelefono(e.target.value)}
                          placeholder="987654321"
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nombres y apellidos completos / Razón social
                        </label>
                        <input
                          type="text"
                          required
                          value={nombreCompleto}
                          onChange={(e) => setNombreCompleto(e.target.value)}
                          placeholder="Ej. María Fernanda López Quispe"
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Correo electrónico
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="correo@ejemplo.pe"
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Domicilio completo
                        </label>
                        <input
                          type="text"
                          required
                          value={domicilio}
                          onChange={(e) => setDomicilio(e.target.value)}
                          placeholder="Av. / Jr. / Calle, número, distrito, provincia y departamento"
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={esMenor}
                        onChange={(e) => setEsMenor(e.target.checked)}
                        className="rounded border-slate-300 text-[#1D4ED8]"
                      />
                      <span>El reclamante es menor de edad</span>
                    </label>
                    {esMenor && (
                      <input
                        type="text"
                        required
                        value={apoderado}
                        onChange={(e) => setApoderado(e.target.value)}
                        placeholder="Nombres y apellidos del padre, madre o apoderado"
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                      />
                    )}
                  </div>

                  {/* 2. Bien contratado */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      2. Identificación del bien contratado
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tipo de bien
                        </label>
                        <select
                          value={bienTipo}
                          onChange={(e) => setBienTipo(e.target.value as ReclamacionBien)}
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        >
                          <option value="PRODUCTO">Producto</option>
                          <option value="SERVICIO">Servicio</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Monto reclamado (S/)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={montoReclamado}
                          onChange={(e) => setMontoReclamado(e.target.value)}
                          placeholder="0.00"
                          className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          N.º de pedido / comprobante (opcional)
                        </label>
                        <input
                          type="text"
                          value={nroPedido}
                          onChange={(e) => setNroPedido(e.target.value)}
                          placeholder="Ej. MRV-2026-1042 o B001-00000001"
                          className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Descripción del producto o servicio
                        </label>
                        <input
                          type="text"
                          required
                          value={descripcionBien}
                          onChange={(e) => setDescripcionBien(e.target.value)}
                          placeholder="Describe brevemente el producto o servicio adquirido"
                          className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                        />
                      </div>
                    </div>
                  </div>

                  {/* 3. Detalle */}
                  <div className="space-y-3 pt-3 border-t border-slate-100">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      3. Detalle de la reclamación y pedido del consumidor
                    </h4>
                    <div className="flex gap-3">
                      {(['RECLAMO', 'QUEJA'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setTipo(opt)}
                          className={`px-4 py-2 text-xs font-semibold rounded-xl border transition-colors ${
                            tipo === opt
                              ? 'border-[#1D4ED8] bg-[#1D4ED8]/10 text-[#1D4ED8]'
                              : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {opt === 'RECLAMO' ? 'Reclamo' : 'Queja'}
                        </button>
                      ))}
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Detalle del {tipo === 'RECLAMO' ? 'reclamo' : 'queja'}
                      </label>
                      <textarea
                        required
                        rows={3}
                        value={detalle}
                        onChange={(e) => setDetalle(e.target.value)}
                        placeholder="Explica claramente los hechos ocurridos..."
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Pedido concreto del consumidor
                      </label>
                      <textarea
                        required
                        rows={2}
                        value={pedidoConsumidor}
                        onChange={(e) => setPedidoConsumidor(e.target.value)}
                        placeholder="Ej. Cambio del producto, reembolso del importe pagado, rectificación, etc."
                        className="w-full px-3 py-2 text-xs bg-[#FAF9F7] border border-slate-200 rounded-xl"
                      />
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aceptoDeclaracion}
                      onChange={(e) => setAceptoDeclaracion(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#1D4ED8]"
                    />
                    <span>
                      Declaro que los datos consignados son verdaderos y tomo conocimiento de que
                      el proveedor dará respuesta en un plazo máximo de{' '}
                      <strong>15 días hábiles</strong>. La formulación del reclamo no impide
                      acudir a otras vías de solución de controversias ni es requisito previo para
                      interponer una denuncia ante el INDECOPI.
                    </span>
                  </label>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl transition-colors"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>
                      {submitting ? 'Registrando hoja...' : 'Enviar Hoja de Reclamación'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
