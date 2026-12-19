import React, { useEffect, useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Loader2,
  Lock,
  Search,
  Smartphone,
  Split,
  Store,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {
  ALL_PAYMENT_METHODS,
  DEFAULT_PAYMENT_METHODS,
  formatPEN,
  type CartItem,
  type DeliveryType,
  type DocumentoLookupResult,
  type EmisorConfig,
  type LegalSectionId,
  type Order,
  type PaymentMethod,
  type PaymentMethodConfig,
  type PaymentMode,
  type StoreLocal,
  type SunatDocType,
  type SunatReceiptType,
} from '../types';
import { SafeImage } from './SafeImage';

interface CheckoutModalProps {
  items: CartItem[];
  initialPaymentMethod?: PaymentMethod;
  enabledMethods?: PaymentMethodConfig;
  emisor?: EmisorConfig | null;
  onOpenLegal?: (section: LegalSectionId) => void;
  onClose: () => void;
  onOrderCreated: (order: Order) => void;
}

const QrPatternSvg: React.FC<{ accent: string; label: string }> = ({ accent, label }) => (
  <svg
    viewBox="0 0 120 120"
    className="w-32 h-32 rounded-xl border border-slate-200 bg-white p-2 shrink-0"
    role="img"
    aria-label={`Código QR ${label}`}
  >
    <rect x="6" y="6" width="32" height="32" rx="4" fill="none" stroke={accent} strokeWidth="6" />
    <rect x="16" y="16" width="12" height="12" rx="2" fill={accent} />
    <rect x="82" y="6" width="32" height="32" rx="4" fill="none" stroke={accent} strokeWidth="6" />
    <rect x="92" y="16" width="12" height="12" rx="2" fill={accent} />
    <rect x="6" y="82" width="32" height="32" rx="4" fill="none" stroke={accent} strokeWidth="6" />
    <rect x="16" y="92" width="12" height="12" rx="2" fill={accent} />
    <rect x="48" y="12" width="8" height="8" fill="#111827" />
    <rect x="62" y="12" width="8" height="16" fill="#111827" />
    <rect x="48" y="28" width="10" height="10" fill="#111827" />
    <rect x="12" y="50" width="14" height="8" fill="#111827" />
    <rect x="34" y="48" width="10" height="18" fill="#111827" />
    <rect x="52" y="48" width="16" height="16" rx="3" fill={accent} />
    <rect x="76" y="48" width="10" height="10" fill="#111827" />
    <rect x="94" y="48" width="14" height="12" fill="#111827" />
    <rect x="12" y="66" width="12" height="8" fill="#111827" />
    <rect x="50" y="72" width="8" height="14" fill="#111827" />
    <rect x="66" y="72" width="16" height="8" fill="#111827" />
    <rect x="90" y="68" width="18" height="10" fill="#111827" />
    <rect x="50" y="94" width="14" height="14" fill="#111827" />
    <rect x="72" y="88" width="12" height="20" fill="#111827" />
    <rect x="92" y="88" width="16" height="16" fill="#111827" />
  </svg>
);

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  items,
  initialPaymentMethod = 'visa',
  enabledMethods: propEnabledMethods,
  emisor: propEmisor = null,
  onOpenLegal,
  onClose,
  onOrderCreated,
}) => {
  const [emisor, setEmisor] = useState<EmisorConfig | null>(propEmisor);
  const [enabledMethods, setEnabledMethods] = useState<PaymentMethodConfig>(
    propEnabledMethods || { ...DEFAULT_PAYMENT_METHODS }
  );

  useEffect(() => {
    if (propEnabledMethods) {
      setEnabledMethods(propEnabledMethods);
    }
  }, [propEnabledMethods]);

  useEffect(() => {
    fetch('/api/payment-methods')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setEnabledMethods(data as PaymentMethodConfig);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (propEmisor) {
      setEmisor(propEmisor);
      return;
    }
    fetch('/api/emisor')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setEmisor(data as EmisorConfig);
      })
      .catch(() => {});
  }, [propEmisor]);
  // SUNAT Customer & Receipt State
  const [receiptType, setReceiptType] = useState<SunatReceiptType>('03');
  const [docType, setDocType] = useState<SunatDocType>('1');
  const [docNumber, setDocNumber] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Delivery vs Store Pickup (locales)
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('DELIVERY');
  const [locales, setLocales] = useState<StoreLocal[]>([]);
  const [pickupLocalId, setPickupLocalId] = useState<number | null>(null);
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingDistrict, setShippingDistrict] = useState('Miraflores, Lima');
  const [shippingUbigeo, setShippingUbigeo] = useState('');
  const [shippingReference, setShippingReference] = useState('');
  const [docLookupLoading, setDocLookupLoading] = useState(false);
  const [docLookupMsg, setDocLookupMsg] = useState('');
  const [lastLookedUpKey, setLastLookedUpKey] = useState('');

  useEffect(() => {
    fetch('/api/locales')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: StoreLocal[]) => {
        if (Array.isArray(data) && data.length > 0) {
          setLocales(data);
          const preferred = data.find((l) => l.tipo === 'TIENDA') || data[0];
          setPickupLocalId(preferred.id);
        }
      })
      .catch(() => {});
  }, []);

  const subtotal = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const shippingCost = deliveryType === 'LOCAL' || subtotal >= 250 ? 0 : 18;
  const total = Number((subtotal + shippingCost).toFixed(2));
  const opGravadas = Number((total / 1.18).toFixed(2));
  const igvAmount = Number((total - opGravadas).toFixed(2));

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(initialPaymentMethod);
  const [splitWithCod, setSplitWithCod] = useState(false);
  const [upfrontInput, setUpfrontInput] = useState<string>(() =>
    Math.max(10, Math.round(total * 0.3)).toFixed(2)
  );
  const [codChannel, setCodChannel] = useState<
    'Efectivo exacto' | 'Efectivo (llevo billete)' | 'POS móvil al recibir'
  >('Efectivo exacto');
  const [codCashBill, setCodCashBill] = useState('');

  const [cardNumber, setCardNumber] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [installments, setInstallments] = useState('1');
  const [cardNetwork, setCardNetwork] = useState<'Mastercard' | 'American Express'>('Mastercard');

  const [yapePhone, setYapePhone] = useState('');
  const [yapeCode, setYapeCode] = useState('');
  const [plinCode, setPlinCode] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (enabledMethods[initialPaymentMethod]) {
      setSelectedMethod(initialPaymentMethod);
    } else {
      const first = ALL_PAYMENT_METHODS.find((m) => enabledMethods[m]);
      if (first) setSelectedMethod(first);
    }
  }, [initialPaymentMethod, enabledMethods]);

  useEffect(() => {
    if (!enabledMethods[selectedMethod]) {
      const first = ALL_PAYMENT_METHODS.find((m) => enabledMethods[m]);
      if (first) setSelectedMethod(first);
    }
    if (!enabledMethods.contra_entrega && splitWithCod) {
      setSplitWithCod(false);
    }
  }, [enabledMethods, selectedMethod, splitWithCod]);

  const handleUploadProof = async (file: File) => {
    setUploadingProof(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch('/api/upload/payment-proof', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'No se pudo subir la foto del comprobante.');
      setProofImageUrl(String(data.imageUrl));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al subir la foto del comprobante.');
    } finally {
      setUploadingProof(false);
    }
  };

  useEffect(() => {
    setUpfrontInput(Math.max(10, Math.round(total * 0.3)).toFixed(2));
  }, [total]);

  const consultarDocumento = async (targetDocType: SunatDocType, rawDoc: string) => {
    const clean = rawDoc.replace(/[^0-9A-Za-z]/g, '').trim();
    if (!clean) return;
    setDocLookupLoading(true);
    setDocLookupMsg('Consultando RENIEC / SUNAT...');
    setLastLookedUpKey(`${targetDocType}:${clean}`);
    try {
      const res = await fetch('/api/consulta-documento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipodoc: targetDocType, nrodoc: clean }),
      });
      const data = (await res.json()) as DocumentoLookupResult;
      if (res.ok && data.found) {
        if (targetDocType === '6') {
          setBusinessName(data.razonSocial || data.nombreCompleto);
          if (!customerName.trim()) {
            setCustomerName(data.razonSocial || data.nombreCompleto);
          }
        } else {
          setCustomerName(data.nombreCompleto || data.razonSocial);
        }
        if (data.direccion) {
          setShippingAddress(data.direccion);
        }
        if (data.ubigeo) {
          setShippingUbigeo(data.ubigeo);
        }
        if (data.distrito || data.provincia) {
          setShippingDistrict(
            [data.distrito, data.provincia].filter(Boolean).join(', ')
          );
        }
        const statusMeta = [data.estado, data.condicion].filter(Boolean).join(' · ');
        const ubigeoMeta = data.ubigeo ? `Ubigeo ${data.ubigeo}` : '';
        const extra = [statusMeta, ubigeoMeta].filter(Boolean).join(' · ');
        setDocLookupMsg(
          `✓ ${data.nombreCompleto || data.razonSocial}${extra ? ` (${extra})` : ''}`
        );
      } else {
        setDocLookupMsg(
          'No se encontraron datos automáticos en el padrón; puedes completarlos manualmente.'
        );
      }
    } catch {
      setDocLookupMsg('No se pudo conectar al padrón en este momento; completa manualmente.');
    } finally {
      setDocLookupLoading(false);
    }
  };

  useEffect(() => {
    const clean = docNumber.replace(/[^0-9A-Za-z]/g, '').trim();
    const key = `${docType}:${clean}`;
    if (key === lastLookedUpKey) return;
    const ready =
      (docType === '1' && /^\d{8}$/.test(clean)) ||
      (docType === '6' && /^(10|20)\d{9}$/.test(clean));
    if (!ready) return;
    const timer = setTimeout(() => {
      consultarDocumento(docType, clean);
    }, 280);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docNumber, docType]);

  const handleReceiptSwitch = (next: SunatReceiptType) => {
    setReceiptType(next);
    setDocType(next === '01' ? '6' : '1');
    setDocLookupMsg('');
    setLastLookedUpKey('');
    setError('');
  };

  const paymentMode: PaymentMode =
    selectedMethod === 'contra_entrega' ? 'cod' : splitWithCod ? 'partial' : 'full';

  const parsedUpfront = Number(upfrontInput);
  const validPartialAmount =
    Number.isFinite(parsedUpfront) && parsedUpfront >= 10 && parsedUpfront < total
      ? Number(parsedUpfront.toFixed(2))
      : 0;

  const amountDueNow =
    paymentMode === 'cod' ? 0 : paymentMode === 'partial' ? validPartialAmount : total;
  const balanceDueOnDelivery =
    paymentMode === 'cod'
      ? total
      : paymentMode === 'partial'
        ? Number((total - validPartialAmount).toFixed(2))
        : 0;

  const formatCardNumber = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatExpiry = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const applyPresetPercent = (pct: number) => {
    const val = Math.max(10, Math.min(total - 1, Number((total * pct).toFixed(2))));
    setUpfrontInput(val.toFixed(2));
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanDoc = docNumber.replace(/\s+/g, '').trim();
    if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
      setError('Completa tus datos de contacto (nombre, correo y celular).');
      return;
    }

    if (receiptType === '01') {
      if (!/^(10|20)\d{9}$/.test(cleanDoc)) {
        setError('Para Factura Electrónica ingresa un RUC válido de 11 dígitos (10... o 20...).');
        return;
      }
      if (!businessName.trim()) {
        setError('Ingresa la Razón Social de la empresa para la Factura.');
        return;
      }
    } else if (docType === '1' && !/^\d{8}$/.test(cleanDoc)) {
      setError('Ingresa un DNI válido de 8 dígitos para tu Boleta Electrónica.');
      return;
    } else if (cleanDoc.length < 8) {
      setError('Ingresa un número de documento válido.');
      return;
    }

    if (deliveryType === 'DELIVERY' && (!shippingAddress.trim() || !shippingDistrict.trim())) {
      setError('Completa la dirección y distrito de entrega.');
      return;
    }
    if (deliveryType === 'LOCAL' && !pickupLocalId) {
      setError('Selecciona la tienda o almacén para recoger tu pedido.');
      return;
    }

    if (paymentMode === 'partial') {
      if (!Number.isFinite(parsedUpfront) || parsedUpfront < 10 || parsedUpfront >= total) {
        setError(
          `El adelanto inicial debe ser mínimo S/ 10.00 y menor al total (${formatPEN(total)}).`
        );
        return;
      }
    }

    let paymentDetails = '';
    let operationNumber = '';

    if (paymentMode === 'cod') {
      if (codChannel === 'Efectivo (llevo billete)' && codCashBill.trim()) {
        paymentDetails = `Efectivo contra entrega (paga con S/ ${codCashBill.trim()})`;
      } else {
        paymentDetails = `${codChannel} · Cobro al entregar`;
      }
    } else {
      if (selectedMethod === 'visa' || selectedMethod === 'credito') {
        const digits = cardNumber.replace(/\D/g, '');
        if (digits.length < 15) {
          setError('Ingresa un número de tarjeta válido (15 o 16 dígitos).');
          return;
        }
        if (!cardHolder.trim() || cardExpiry.length < 5 || cardCvv.replace(/\D/g, '').length < 3) {
          setError('Completa el titular, vencimiento (MM/AA) y código CVV de tu tarjeta.');
          return;
        }
        const last4 = digits.slice(-4);
        const brandLabel = selectedMethod === 'visa' ? 'Visa' : cardNetwork;
        const cuotaText =
          installments === '1' ? '1 pago' : `${installments} cuotas sin interés`;
        paymentDetails = `${brandLabel} •••• ${last4} · ${cuotaText}`;
      } else if (selectedMethod === 'yape') {
        const cleanOp = yapeCode.trim();
        if (cleanOp.length < 4) {
          setError('Ingresa el número de operación de tu Yape (mínimo 4 caracteres).');
          return;
        }
        operationNumber = cleanOp;
        const phoneTag = yapePhone.replace(/\D/g, '')
          ? ` · Tel. ${yapePhone.replace(/\D/g, '')}`
          : '';
        paymentDetails = `Yape · Op. ${cleanOp}${phoneTag}`;
      } else if (selectedMethod === 'plin') {
        const cleanOp = plinCode.trim();
        if (cleanOp.length < 4) {
          setError('Ingresa el número de operación de tu transferencia Plin (mínimo 4 caracteres).');
          return;
        }
        operationNumber = cleanOp;
        paymentDetails = `Plin · Op. ${cleanOp.toUpperCase()}`;
      }

      if (paymentMode === 'partial') {
        paymentDetails = `${paymentDetails} + Saldo contra entrega (${codChannel})`;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName,
          customerEmail,
          customerPhone,
          receiptType,
          docType,
          docNumber: cleanDoc,
          businessName: receiptType === '01' ? businessName.trim() : customerName.trim(),
          deliveryType,
          pickupLocalId: deliveryType === 'LOCAL' ? pickupLocalId : null,
          shippingAddress: deliveryType === 'DELIVERY' ? shippingAddress : 'Recojo en tienda',
          shippingDistrict: deliveryType === 'DELIVERY' ? shippingDistrict : 'Recojo en local',
          shippingUbigeo,
          shippingReference,
          paymentMethod: selectedMethod,
          paymentDetails,
          operationNumber,
          paymentProofUrl:
            selectedMethod === 'yape' || selectedMethod === 'plin' ? proofImageUrl : '',
          paymentMode,
          upfrontAmount: paymentMode === 'partial' ? validPartialAmount : undefined,
          items: items.map((i) => ({
            productId: i.product.id,
            variant: i.variant,
            quantity: i.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (String(data.error || '').toLowerCase().includes('no está habilitada')) {
          fetch('/api/payment-methods')
            .then((r) => (r.ok ? r.json() : null))
            .then((cfg) => {
              if (cfg) setEnabledMethods(cfg as PaymentMethodConfig);
            })
            .catch(() => {});
        }
        throw new Error(data.error || 'No se pudo completar el pedido.');
      }
      onOrderCreated(data as Order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión al procesar el pedido.');
    } finally {
      setSubmitting(false);
    }
  };

  const allMethodOptions: Array<{
    id: PaymentMethod;
    label: string;
    sublabel: string;
    textClass: string;
  }> = [
    { id: 'visa', label: 'Visa', sublabel: 'Débito / Crédito', textClass: 'text-[#1A1F71]' },
    { id: 'yape', label: 'Yape', sublabel: 'QR o nro. op.', textClass: 'text-[#742284]' },
    { id: 'plin', label: 'Plin', sublabel: 'QR o nro. op.', textClass: 'text-[#00A3A1]' },
    { id: 'credito', label: 'Crédito', sublabel: 'Mastercard / Amex', textClass: 'text-slate-900' },
    { id: 'contra_entrega', label: 'Efectivo', sublabel: 'Contra entrega', textClass: 'text-emerald-700' },
  ];
  const methodOptions = allMethodOptions.filter((opt) => enabledMethods[opt.id]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Finalizar compra y comprobante SUNAT"
    >
      <div className="relative w-full max-w-5xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-[#FAF9F7]">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-[#1D4ED8]" />
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Finalizar pedido, comprobante SUNAT y pago
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar pasarela de pago"
            className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-slate-200/70 text-slate-600"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left Column */}
          <div className="lg:col-span-7 p-6 sm:p-8 space-y-7 border-b lg:border-b-0 lg:border-r border-slate-200">
            {/* Step 1: SUNAT Receipt + Customer + Delivery */}
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-slate-900">
                  1. Comprobante SUNAT y datos de entrega
                </h3>

                {/* SUNAT Boleta vs Factura */}
                <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => handleReceiptSwitch('03')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      receiptType === '03'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Boleta (03)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReceiptSwitch('01')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      receiptType === '01'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    <span>Factura (01)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {receiptType === '01' ? 'Tipo de documento (RUC)' : 'Documento de identidad'}
                  </label>
                  <select
                    value={docType}
                    disabled={receiptType === '01'}
                    onChange={(e) => setDocType(e.target.value as SunatDocType)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8] disabled:opacity-75"
                  >
                    {receiptType === '01' ? (
                      <option value="6">RUC (Registro Único de Contribuyentes)</option>
                    ) : (
                      <>
                        <option value="1">DNI (8 dígitos)</option>
                        <option value="4">Carnet de Extranjería</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {receiptType === '01' ? 'Número de RUC (11 dígitos)' : 'Número de documento'}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={receiptType === '01' ? 11 : docType === '1' ? 8 : 12}
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value.replace(/[^0-9A-Za-z]/g, ''))}
                      placeholder={receiptType === '01' ? '20604519821' : '40986913'}
                      className="flex-1 min-w-0 px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <button
                      type="button"
                      disabled={docLookupLoading || docNumber.trim().length < 8}
                      onClick={() => consultarDocumento(docType, docNumber)}
                      title="Consultar nombres, dirección y ubigeo"
                      className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-45 inline-flex items-center gap-1.5 text-xs font-medium shrink-0"
                    >
                      {docLookupLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8]" />
                      ) : (
                        <Search className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      )}
                      <span className="hidden sm:inline">Buscar</span>
                    </button>
                  </div>
                  {docLookupMsg && (
                    <p
                      className={`mt-1 text-[11px] leading-snug ${
                        docLookupMsg.startsWith('✓')
                          ? 'text-emerald-700 font-medium'
                          : docLookupLoading
                            ? 'text-[#1D4ED8]'
                            : 'text-slate-500'
                      }`}
                    >
                      {docLookupMsg}
                    </p>
                  )}
                </div>

                {receiptType === '01' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Razón Social de la empresa
                    </label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Ej. INVERSIONES ANDINA LABS S.A.C."
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                    />
                  </div>
                )}

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {receiptType === '01' ? 'Persona de contacto / receptor' : 'Nombre y apellido'}
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. Valeria Salazar Quispe"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Correo para envío de comprobante
                  </label>
                  <input
                    type="email"
                    required
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="nombre@correo.pe"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Celular / WhatsApp
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+51 987 654 321"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              {/* Delivery vs Local Pickup */}
              <div className="pt-2">
                <p className="text-xs font-medium text-slate-700 mb-2">Modalidad de entrega</p>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('DELIVERY')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      deliveryType === 'DELIVERY'
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 ring-1 ring-[#1D4ED8]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Truck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    <div>
                      <span className="block text-xs font-semibold text-slate-900">
                        Envío Delivery GPS
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        A domicilio u oficina
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDeliveryType('LOCAL')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      deliveryType === 'LOCAL'
                        ? 'border-[#1D4ED8] bg-[#1D4ED8]/5 ring-1 ring-[#1D4ED8]'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <Store className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    <div>
                      <span className="block text-xs font-semibold text-slate-900">
                        Recojo en tienda
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        Gratis · Listo en 2 h
                      </span>
                    </div>
                  </button>
                </div>

                {deliveryType === 'DELIVERY' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Dirección de entrega
                      </label>
                      <input
                        type="text"
                        required
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="Av. Larco 1150, Dpto. 504"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Distrito y ciudad
                      </label>
                      <input
                        type="text"
                        required
                        value={shippingDistrict}
                        onChange={(e) => setShippingDistrict(e.target.value)}
                        placeholder="Miraflores, Lima"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Ubigeo (6 dígitos SUNAT)
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        inputMode="numeric"
                        value={shippingUbigeo}
                        onChange={(e) => setShippingUbigeo(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="Ej. 150122"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Referencia (opcional)
                      </label>
                      <input
                        type="text"
                        value={shippingReference}
                        onChange={(e) => setShippingReference(e.target.value)}
                        placeholder="Edificio gris, dejar en portería"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-slate-700">
                      Selecciona el local o tienda de recojo
                    </label>
                    <select
                      value={pickupLocalId ?? ''}
                      onChange={(e) => setPickupLocalId(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {locales.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.nombre} — {loc.direccion}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Step 2: Payment Method (Visa, Yape, Plin, Crédito, Efectivo) */}
            <div className="pt-6 border-t border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900 mb-3">
                2. Método de pago
              </h3>

              <div
                className={`grid grid-cols-2 gap-2.5 mb-5 ${
                  methodOptions.length === 1
                    ? 'sm:grid-cols-1'
                    : methodOptions.length === 2
                      ? 'sm:grid-cols-2'
                      : methodOptions.length === 3
                        ? 'sm:grid-cols-3'
                        : methodOptions.length === 4
                          ? 'sm:grid-cols-4'
                          : 'sm:grid-cols-5'
                }`}
                role="radiogroup"
                aria-label="Método de pago"
              >
                {methodOptions.map((opt) => {
                  const active = selectedMethod === opt.id;
                  const isCash = opt.id === 'contra_entrega';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setSelectedMethod(opt.id);
                        setError('');
                      }}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        active
                          ? isCash
                            ? 'border-emerald-700 bg-emerald-50/70 ring-1 ring-emerald-700'
                            : 'border-[#1D4ED8] bg-[#1D4ED8]/5 ring-1 ring-[#1D4ED8]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <span className={`flex items-center gap-1 font-display text-sm font-bold ${opt.textClass}`}>
                        {isCash && <Banknote className="w-3.5 h-3.5 shrink-0" />}
                        <span>{opt.label}</span>
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5 truncate">
                        {opt.sublabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Partial Payment Toggle (only if Efectivo / Contra entrega is enabled) */}
              {selectedMethod !== 'contra_entrega' && enabledMethods.contra_entrega && (
                <div className="mb-5 p-4 rounded-xl bg-[#FAF9F7] border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Split className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                      <span className="text-xs font-semibold text-slate-900">
                        Modalidad de pago con{' '}
                        {selectedMethod === 'credito' ? 'Crédito' : selectedMethod.toUpperCase()}
                      </span>
                    </div>

                    <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto">
                      <button
                        type="button"
                        onClick={() => {
                          setSplitWithCod(false);
                          setError('');
                        }}
                        className={`px-3 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          !splitWithCod
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        100% ahora
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSplitWithCod(true);
                          setError('');
                        }}
                        className={`px-3 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                          splitWithCod
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Adelanto + Saldo contra entrega
                      </button>
                    </div>
                  </div>

                  {splitWithCod && (
                    <div className="pt-2 border-t border-slate-200/80 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-600">
                          Elige cuánto adelantas hoy y deja el saldo pendiente en tu comprobante:
                        </p>
                        <div className="flex items-center gap-1.5">
                          {[
                            { label: '20%', pct: 0.2 },
                            { label: '30%', pct: 0.3 },
                            { label: '50%', pct: 0.5 },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => applyPresetPercent(preset.pct)}
                              className="px-2.5 py-1 text-[11px] font-mono font-medium bg-white border border-slate-200 hover:border-[#1D4ED8] rounded-md text-slate-700 transition-colors"
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Adelanto ahora (S/)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="10"
                            max={Math.max(10, total - 1)}
                            value={upfrontInput}
                            onChange={(e) => setUpfrontInput(e.target.value)}
                            className="w-full px-3 py-2 text-sm font-mono font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                          />
                        </div>
                        <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col justify-center">
                          <span className="text-[11px] text-slate-500">
                            Saldo contra entrega
                          </span>
                          <span className="font-mono tabular-nums text-sm font-semibold text-amber-700">
                            {validPartialAmount > 0 ? formatPEN(balanceDueOnDelivery) : 'Monto inválido'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Cash on Delivery / Balance Details */}
              {(selectedMethod === 'contra_entrega' || splitWithCod) && (
                <div className="mb-5 p-4 rounded-xl bg-emerald-50/50 border border-emerald-200/70 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                    <Banknote className="w-4 h-4 text-emerald-700" />
                    <span>
                      {selectedMethod === 'contra_entrega'
                        ? `Pago en efectivo / contra entrega al recibir: ${formatPEN(total)}`
                        : `¿Cómo pagarás el saldo de ${formatPEN(balanceDueOnDelivery)}?`}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        'Efectivo exacto',
                        'Efectivo (llevo billete)',
                        'POS móvil al recibir',
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setCodChannel(opt)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                          codChannel === opt
                            ? 'border-emerald-700 bg-emerald-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  {codChannel === 'Efectivo (llevo billete)' && (
                    <div className="pt-1">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        ¿Con qué billete pagarás? (para llevar vuelto)
                      </label>
                      <input
                        type="text"
                        value={codCashBill}
                        onChange={(e) => setCodCashBill(e.target.value)}
                        placeholder="Ej. S/ 200 o S/ 500"
                        className="w-full sm:w-56 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-700"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Card Form */}
              {(selectedMethod === 'visa' || selectedMethod === 'credito') && (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-900 text-white p-5 flex flex-col justify-between min-h-[136px]">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                        <CreditCard className="w-4 h-4" />
                        {selectedMethod === 'visa' ? 'VISA' : cardNetwork}
                      </span>
                      <span className="text-[11px] text-slate-400">Pago cifrado TLS</span>
                    </div>
                    <p className="font-mono text-lg tracking-[0.16em] my-3">
                      {cardNumber || '•••• •••• •••• ••••'}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span className="truncate max-w-[65%]">
                        {cardHolder || 'TITULAR DE LA TARJETA'}
                      </span>
                      <span className="font-mono">{cardExpiry || 'MM/AA'}</span>
                    </div>
                  </div>

                  {selectedMethod === 'credito' && (
                    <div className="flex items-center gap-2">
                      {(['Mastercard', 'American Express'] as const).map((net) => (
                        <button
                          key={net}
                          type="button"
                          onClick={() => setCardNetwork(net)}
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            cardNetwork === net
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {net}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Número de tarjeta
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                        placeholder={
                          selectedMethod === 'visa'
                            ? '4532 1840 9921 4242'
                            : '5412 7500 8812 3910'
                        }
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nombre en la tarjeta
                      </label>
                      <input
                        type="text"
                        value={cardHolder}
                        onChange={(e) => setCardHolder(e.target.value.toUpperCase())}
                        placeholder="VALERIA SALAZAR"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Vencimiento (MM/AA)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        placeholder="08/29"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Código de seguridad (CVV)
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={cardCvv}
                        onChange={(e) =>
                          setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))
                        }
                        placeholder="•••"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Cuotas sobre el monto a pagar hoy ({formatPEN(amountDueNow)})
                      </label>
                      <select
                        value={installments}
                        onChange={(e) => setInstallments(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F7] border border-slate-200 rounded-xl focus:outline-none focus:border-[#1D4ED8]"
                      >
                        <option value="1">1 pago directo de {formatPEN(amountDueNow)}</option>
                        <option value="3">
                          3 cuotas sin interés de {formatPEN(amountDueNow / 3)}
                        </option>
                        <option value="6">
                          6 cuotas sin interés de {formatPEN(amountDueNow / 6)}
                        </option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Yape Form */}
              {selectedMethod === 'yape' && (
                <div className="rounded-xl border border-slate-200 bg-[#FAF9F7] p-5">
                  <div className="flex flex-col sm:flex-row gap-5 items-start">
                    {emisor?.yapeQrUrl ? (
                      <img
                        src={emisor.yapeQrUrl}
                        alt="Código QR Yape"
                        className="w-36 h-36 object-contain rounded-xl border border-slate-200 bg-white p-1.5 shrink-0"
                      />
                    ) : (
                      <QrPatternSvg accent="#742284" label="Yape" />
                    )}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-[#742284]" />
                        <p className="text-sm font-semibold text-slate-900">
                          Paga con Yape al instante
                        </p>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Escanea el QR o yapea al{' '}
                        <strong className="font-mono text-slate-900">
                          {emisor?.yapePhone || '982 410 550'}
                        </strong>
                        {emisor?.yapeHolder ? (
                          <>
                            {' '}
                            (<strong className="text-slate-900">{emisor.yapeHolder}</strong>)
                          </>
                        ) : null}{' '}
                        por{' '}
                        <strong className="font-mono text-slate-900">
                          {formatPEN(amountDueNow)}
                        </strong>{' '}
                        e ingresa tu número de operación. Opcionalmente adjunta la foto de tu comprobante.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Nro. de operación Yape <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            value={yapeCode}
                            onChange={(e) => setYapeCode(e.target.value.slice(0, 30))}
                            placeholder="Ej. 492817 o OP-123456"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#742284]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Tu celular Yape (opcional)
                          </label>
                          <input
                            type="tel"
                            value={yapePhone}
                            onChange={(e) =>
                              setYapePhone(e.target.value.replace(/\D/g, '').slice(0, 9))
                            }
                            placeholder="987654321"
                            className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#742284]"
                          />
                        </div>
                      </div>
                      <div className="pt-1 space-y-2">
                        <label className="block text-xs font-medium text-slate-700">
                          Foto del comprobante Yape (opcional)
                        </label>
                        {proofImageUrl ? (
                          <div className="flex items-center gap-3 p-2 bg-white border border-slate-200 rounded-lg">
                            <img
                              src={proofImageUrl}
                              alt="Comprobante de pago adjunto"
                              className="w-12 h-12 rounded-md object-cover border border-slate-200"
                            />
                            <span className="text-xs text-emerald-700 font-medium flex-1">
                              Foto adjuntada
                            </span>
                            <button
                              type="button"
                              onClick={() => setProofImageUrl('')}
                              className="text-xs text-rose-600 hover:underline px-2"
                            >
                              Quitar
                            </button>
                          </div>
                        ) : (
                          <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#742284] bg-white hover:bg-[#742284]/5 border border-dashed border-[#742284]/40 rounded-lg cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingProof ? 'Subiendo foto...' : 'Subir captura (JPG, PNG o WebP)'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={uploadingProof}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadProof(file);
                                e.target.value = '';
                              }}
                              className="sr-only"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Plin Form */}
              {selectedMethod === 'plin' && (
                <div className="rounded-xl border border-slate-200 bg-[#FAF9F7] p-5">
                  <div className="flex flex-col sm:flex-row gap-5 items-start">
                    {emisor?.plinQrUrl ? (
                      <img
                        src={emisor.plinQrUrl}
                        alt="Código QR Plin"
                        className="w-36 h-36 object-contain rounded-xl border border-slate-200 bg-white p-1.5 shrink-0"
                      />
                    ) : (
                      <QrPatternSvg accent="#00A3A1" label="Plin" />
                    )}
                    <div className="flex-1 space-y-3">
                      <div className="flex items-center gap-2">
                        <Smartphone className="w-4 h-4 text-[#00A3A1]" />
                        <p className="text-sm font-semibold text-slate-900">
                          Transferencia inmediata con Plin
                        </p>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Escanea el QR o plinea al{' '}
                        <strong className="font-mono text-slate-900">
                          {emisor?.plinPhone || '982 410 550'}
                        </strong>
                        {emisor?.plinHolder ? (
                          <>
                            {' '}
                            (<strong className="text-slate-900">{emisor.plinHolder}</strong>)
                          </>
                        ) : null}{' '}
                        por{' '}
                        <strong className="font-mono text-slate-900">
                          {formatPEN(amountDueNow)}
                        </strong>
                        . Ingresa el número de operación y opcionalmente adjunta la foto.
                      </p>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Número de operación Plin <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={plinCode}
                          onChange={(e) => setPlinCode(e.target.value.slice(0, 30))}
                          placeholder="Ej. PLIN-849201"
                          className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#00A3A1]"
                        />
                      </div>
                      <div className="pt-1 space-y-2">
                        <label className="block text-xs font-medium text-slate-700">
                          Foto del comprobante Plin (opcional)
                        </label>
                        {proofImageUrl ? (
                          <div className="flex items-center gap-3 p-2 bg-white border border-slate-200 rounded-lg">
                            <img
                              src={proofImageUrl}
                              alt="Comprobante de pago adjunto"
                              className="w-12 h-12 rounded-md object-cover border border-slate-200"
                            />
                            <span className="text-xs text-emerald-700 font-medium flex-1">
                              Foto adjuntada
                            </span>
                            <button
                              type="button"
                              onClick={() => setProofImageUrl('')}
                              className="text-xs text-rose-600 hover:underline px-2"
                            >
                              Quitar
                            </button>
                          </div>
                        ) : (
                          <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-[#00A3A1] bg-white hover:bg-[#00A3A1]/5 border border-dashed border-[#00A3A1]/40 rounded-lg cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            <span>
                              {uploadingProof ? 'Subiendo foto...' : 'Subir captura (JPG, PNG o WebP)'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={uploadingProof}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) handleUploadProof(file);
                                e.target.value = '';
                              }}
                              className="sr-only"
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Order Summary & SUNAT Breakdown */}
          <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FAF9F7] flex flex-col justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 mb-4">
                Resumen del pedido ({receiptType === '01' ? 'Factura 01' : 'Boleta 03'})
              </h3>

              <div className="space-y-3 max-h-[240px] overflow-y-auto pr-1">
                {items.map((item) => (
                  <div
                    key={`${item.product.id}-${item.variant}`}
                    className="flex items-center gap-3 bg-white p-3 rounded-xl border border-slate-200/70"
                  >
                    <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#F3F1ED] shrink-0">
                      <SafeImage
                        src={item.product.imageUrl}
                        alt={item.product.name}
                        position={item.product.imagePosition}
                        className="w-full h-full"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {item.product.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.variant} · Cant. {item.quantity}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-900 shrink-0">
                      {formatPEN(item.product.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600 text-xs">
                  <span>Op. Gravada (base sin IGV)</span>
                  <span className="font-mono tabular-nums">{formatPEN(opGravadas)}</span>
                </div>
                <div className="flex justify-between text-slate-600 text-xs">
                  <span>IGV (18%)</span>
                  <span className="font-mono tabular-nums">{formatPEN(igvAmount)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{deliveryType === 'LOCAL' ? 'Recojo en tienda' : 'Envío Express GPS'}</span>
                  <span className="font-mono tabular-nums">
                    {shippingCost === 0 ? 'Gratis' : formatPEN(shippingCost)}
                  </span>
                </div>
                <div className="pt-2.5 border-t border-slate-200 flex justify-between text-base font-semibold text-slate-900">
                  <span>Total del comprobante</span>
                  <span className="font-mono tabular-nums">{formatPEN(total)}</span>
                </div>

                {/* Split Breakdown */}
                <div className="pt-3 mt-2 border-t border-slate-200/70 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-700 font-medium">
                    <span>Pagas hoy al confirmar</span>
                    <span className="font-mono tabular-nums text-[#1D4ED8] font-semibold">
                      {formatPEN(amountDueNow)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-700 font-medium">
                    <span>Saldo a pagar contra entrega</span>
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        balanceDueOnDelivery > 0 ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {formatPEN(balanceDueOnDelivery)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6">
              {error && (
                <div
                  role="alert"
                  className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-5 text-sm font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:bg-slate-400 rounded-xl transition-colors flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {submitting
                    ? 'Registrando pedido...'
                    : paymentMode === 'cod'
                      ? `Confirmar pedido contra entrega · ${formatPEN(total)}`
                      : paymentMode === 'partial'
                        ? `Pagar adelanto ${formatPEN(amountDueNow)} (Saldo ${formatPEN(balanceDueOnDelivery)})`
                        : `Confirmar y pagar ${formatPEN(total)}`}
                </span>
              </button>

              <p className="mt-3 text-[11px] text-slate-500 text-center leading-relaxed">
                Tu pedido se registra directamente como proforma SUNAT ({receiptType === '01' ? 'Factura' : 'Boleta'}).{' '}
                {onOpenLegal ? (
                  <>
                    Al confirmar aceptas los{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegal('terminos')}
                      className="underline hover:text-slate-800"
                    >
                      Términos y condiciones
                    </button>{' '}
                    y la{' '}
                    <button
                      type="button"
                      onClick={() => onOpenLegal('privacidad')}
                      className="underline hover:text-slate-800"
                    >
                      Política de privacidad
                    </button>
                    .
                  </>
                ) : (
                  'Genera seguimiento en tiempo real.'
                )}
              </p>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
