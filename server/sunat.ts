import type { EmisorConfig, GuiaRemisionItem, NotaCreditoItem } from '../src/types.ts';

export function escapeXml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function padCorrelativo(correlativo: number): string {
  return String(Math.max(1, Math.floor(correlativo))).padStart(8, '0');
}

export function cantidadEnLetras(numero: number, moneda = 'SOLES'): string {
  const absVal = Math.max(0, Number.isFinite(numero) ? numero : 0);
  const entero = Math.floor(absVal);
  const centimos = Math.round((absVal - entero) * 100);
  const centStr = String(centimos === 100 ? 99 : centimos).padStart(2, '0');

  const unidades = [
    '',
    'UN',
    'DOS',
    'TRES',
    'CUATRO',
    'CINCO',
    'SEIS',
    'SIETE',
    'OCHO',
    'NUEVE',
    'DIEZ',
    'ONCE',
    'DOCE',
    'TRECE',
    'CATORCE',
    'QUINCE',
    'DIECISEIS',
    'DIECISIETE',
    'DIECIOCHO',
    'DIECINUEVE',
    'VEINTE',
  ];
  const decenas = [
    '',
    'DIEZ',
    'VEINTE',
    'TREINTA',
    'CUARENTA',
    'CINCUENTA',
    'SESENTA',
    'SETENTA',
    'OCHENTA',
    'NOVENTA',
  ];
  const centenas = [
    '',
    'CIENTO',
    'DOSCIENTOS',
    'TRESCIENTOS',
    'CUATROCIENTOS',
    'QUINIENTOS',
    'SEISCIENTOS',
    'SETECIENTOS',
    'OCHOCIENTOS',
    'NOVECIENTOS',
  ];

  const convertGroup = (n: number): string => {
    if (n === 0) return '';
    if (n === 100) return 'CIEN';
    let out = '';
    const c = Math.floor(n / 100);
    const rest = n % 100;
    if (c > 0) out += `${centenas[c]} `;
    if (rest > 0) {
      if (rest <= 20) {
        out += unidades[rest];
      } else if (rest < 30) {
        out += `VEINTI${unidades[rest - 20]}`;
      } else {
        const d = Math.floor(rest / 10);
        const u = rest % 10;
        out += decenas[d];
        if (u > 0) out += ` Y ${unidades[u]}`;
      }
    }
    return out.trim();
  };

  let texto = '';
  if (entero === 0) {
    texto = 'CERO';
  } else {
    const millones = Math.floor(entero / 1_000_000);
    const miles = Math.floor((entero % 1_000_000) / 1000);
    const cientos = entero % 1000;

    if (millones > 0) {
      texto += millones === 1 ? 'UN MILLON ' : `${convertGroup(millones)} MILLONES `;
    }
    if (miles > 0) {
      texto += miles === 1 ? 'MIL ' : `${convertGroup(miles)} MIL `;
    }
    if (cientos > 0) {
      texto += convertGroup(cientos);
    }
  }

  return `SON: ${texto.trim()} CON ${centStr}/100 ${moneda}`;
}

export interface SunatVentaXmlInput {
  tipocomp: '01' | '03';
  serie: string;
  correlativo: number;
  fechaEmision: string; // YYYY-MM-DD
  horaEmision?: string; // HH:mm:ss
  moneda?: string;
  opGravadas: number;
  opExoneradas?: number;
  opInafectas?: number;
  igv: number;
  total: number;
  formaPagoTipo?: 'Contado' | 'Credito';
  montoPendiente?: number;
}

export interface SunatClienteXmlInput {
  tipodoc: string;
  nrodoc: string;
  razonSocial: string;
  direccion: string;
  pais?: string;
}

export interface SunatVentaDetalleXmlItem {
  item: number;
  codigo: string;
  descripcion: string;
  cantidad: number;
  unidad?: string;
  valorUnitario: number;
  precioUnitario: number;
  igv: number;
  valorTotal: number;
  porcentajeIgv?: number;
}

export function buildInvoiceXml(
  emisor: EmisorConfig,
  cliente: SunatClienteXmlInput,
  comprobante: SunatVentaXmlInput,
  detalle: SunatVentaDetalleXmlItem[]
): string {
  const moneda = comprobante.moneda || 'PEN';
  const docId = `${comprobante.serie}-${padCorrelativo(comprobante.correlativo)}`;
  const totalTexto = cantidadEnLetras(comprobante.total, moneda === 'USD' ? 'DOLARES AMERICANOS' : 'SOLES');
  const opGrav = Number(comprobante.opGravadas || 0);
  const opExo = Number(comprobante.opExoneradas || 0);
  const opInaf = Number(comprobante.opInafectas || 0);
  const lineExtTotal = Number((opGrav + opExo + opInaf).toFixed(2));
  const formaPago = comprobante.formaPagoTipo || 'Contado';

  const paymentTermsXml =
    formaPago === 'Credito'
      ? `  <cac:PaymentTerms>
    <cbc:ID>FormaPago</cbc:ID>
    <cbc:PaymentMeansID>Credito</cbc:PaymentMeansID>
    <cbc:Amount currencyID="${escapeXml(moneda)}">${Number(comprobante.montoPendiente || 0).toFixed(2)}</cbc:Amount>
  </cac:PaymentTerms>`
      : `  <cac:PaymentTerms>
    <cbc:ID>FormaPago</cbc:ID>
    <cbc:PaymentMeansID>Contado</cbc:PaymentMeansID>
  </cac:PaymentTerms>`;

  const linesXml = detalle
    .map((d) => {
      const pct = Number(d.porcentajeIgv ?? 18).toFixed(2);
      const unidad = d.unidad || 'NIU';
      return `  <cac:InvoiceLine>
    <cbc:ID>${d.item}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="${escapeXml(unidad)}" unitCodeListID="UN/ECE rec 20" unitCodeListAgencyName="United Nations Economic Commission for Europe">${Number(d.cantidad).toFixed(2)}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${escapeXml(moneda)}">${Number(d.valorTotal).toFixed(2)}</cbc:LineExtensionAmount>
    <cac:PricingReference>
      <cac:AlternativeConditionPrice>
        <cbc:PriceAmount currencyID="${escapeXml(moneda)}">${Number(d.precioUnitario).toFixed(2)}</cbc:PriceAmount>
        <cbc:PriceTypeCode listName="Tipo de Precio" listAgencyName="PE:SUNAT" listURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo16">01</cbc:PriceTypeCode>
      </cac:AlternativeConditionPrice>
    </cac:PricingReference>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(d.igv).toFixed(2)}</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="${escapeXml(moneda)}">${Number(d.valorTotal).toFixed(2)}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(d.igv).toFixed(2)}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cbc:ID schemeID="UN/ECE 5305" schemeName="Tax Category Identifier" schemeAgencyName="United Nations Economic Commission for Europe">S</cbc:ID>
          <cbc:Percent>${pct}</cbc:Percent>
          <cbc:TaxExemptionReasonCode>10</cbc:TaxExemptionReasonCode>
          <cac:TaxScheme>
            <cbc:ID schemeID="UN/ECE 5153" schemeAgencyID="6">1000</cbc:ID>
            <cbc:Name>IGV</cbc:Name>
            <cbc:TaxTypeCode>VAT</cbc:TaxTypeCode>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Description>${escapeXml(d.descripcion)}</cbc:Description>
      <cac:SellersItemIdentification>
        <cbc:ID>${escapeXml(d.codigo)}</cbc:ID>
      </cac:SellersItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="${escapeXml(moneda)}">${Number(d.valorUnitario).toFixed(2)}</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
         xmlns:ccts="urn:un:unece:uncefact:documentation:2"
         xmlns:ds="http://www.w3.org/2000/09/xmldsig#"
         xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"
         xmlns:qdt="urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2"
         xmlns:sac="urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1"
         xmlns:udt="urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <ext:UBLExtensions>
    <ext:UBLExtension>
      <ext:ExtensionContent />
    </ext:UBLExtension>
  </ext:UBLExtensions>
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:CustomizationID schemeAgencyName="PE:SUNAT">2.0</cbc:CustomizationID>
  <cbc:ProfileID schemeName="SUNAT:Identificador de Tipo de Operación" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo51">0101</cbc:ProfileID>
  <cbc:ID>${escapeXml(docId)}</cbc:ID>
  <cbc:IssueDate>${escapeXml(comprobante.fechaEmision)}</cbc:IssueDate>
  <cbc:IssueTime>${escapeXml(comprobante.horaEmision || '00:00:00')}</cbc:IssueTime>
  <cbc:DueDate>${escapeXml(comprobante.fechaEmision)}</cbc:DueDate>
  <cbc:InvoiceTypeCode listID="0101" listAgencyName="PE:SUNAT" listName="Tipo de Documento" listURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo01">${escapeXml(comprobante.tipocomp)}</cbc:InvoiceTypeCode>
  <cbc:Note languageLocaleID="1000">${escapeXml(totalTexto)}</cbc:Note>
  <cbc:DocumentCurrencyCode listID="ISO 4217 Alpha" listAgencyName="United Nations Economic Commission for Europe" listName="Currency">${escapeXml(moneda)}</cbc:DocumentCurrencyCode>
  <cbc:LineCountNumeric>${detalle.length}</cbc:LineCountNumeric>
  <cac:Signature>
    <cbc:ID>IDSignSP</cbc:ID>
    <cbc:Note>Elaborado por Sistema Facturacion</cbc:Note>
    <cac:SignatoryParty>
      <cac:PartyIdentification>
        <cbc:ID>${escapeXml(emisor.ruc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${escapeXml(emisor.razonSocial)}</cbc:Name>
      </cac:PartyName>
    </cac:SignatoryParty>
    <cac:DigitalSignatureAttachment>
      <cac:ExternalReference>
        <cbc:URI>#SignatureSP</cbc:URI>
      </cac:ExternalReference>
    </cac:DigitalSignatureAttachment>
  </cac:Signature>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="${escapeXml(emisor.tipodoc || '6')}" schemeName="Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(emisor.ruc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${escapeXml(emisor.nombreComercial || emisor.razonSocial)}</cbc:Name>
      </cac:PartyName>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${escapeXml(emisor.razonSocial)}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="6" schemeName="SUNAT:Identificador de Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(emisor.ruc)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID schemeID="6" schemeName="SUNAT:Identificador de Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(emisor.ruc)}</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(emisor.razonSocial)}</cbc:RegistrationName>
        <cac:RegistrationAddress>
          <cbc:ID>${escapeXml(emisor.ubigeo)}</cbc:ID>
          <cbc:AddressTypeCode>0000</cbc:AddressTypeCode>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(emisor.direccion)}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode listID="ISO 3166-1" listAgencyName="United Nations Economic Commission for Europe" listName="Country">${escapeXml(emisor.pais || 'PE')}</cbc:IdentificationCode>
          </cac:Country>
        </cac:RegistrationAddress>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="${escapeXml(cliente.tipodoc)}" schemeName="Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(cliente.nrodoc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${escapeXml(cliente.razonSocial)}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="${escapeXml(cliente.tipodoc)}" schemeName="SUNAT:Identificador de Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(cliente.nrodoc)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID schemeID="${escapeXml(cliente.tipodoc)}" schemeName="SUNAT:Identificador de Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(cliente.nrodoc)}</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(cliente.razonSocial)}</cbc:RegistrationName>
        <cac:RegistrationAddress>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(cliente.direccion)}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>${escapeXml(cliente.pais || 'PE')}</cbc:IdentificationCode>
          </cac:Country>
        </cac:RegistrationAddress>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
${paymentTermsXml}
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(comprobante.igv).toFixed(2)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${escapeXml(moneda)}">${opGrav.toFixed(2)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(comprobante.igv).toFixed(2)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID schemeID="UN/ECE 5305" schemeName="Tax Category Identifier" schemeAgencyName="United Nations Economic Commission for Europe">S</cbc:ID>
        <cac:TaxScheme>
          <cbc:ID schemeID="UN/ECE 5153" schemeAgencyID="6">1000</cbc:ID>
          <cbc:Name>IGV</cbc:Name>
          <cbc:TaxTypeCode>VAT</cbc:TaxTypeCode>
        </cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${escapeXml(moneda)}">${lineExtTotal.toFixed(2)}</cbc:LineExtensionAmount>
    <cbc:TaxInclusiveAmount currencyID="${escapeXml(moneda)}">${Number(comprobante.total).toFixed(2)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${escapeXml(moneda)}">${Number(comprobante.total).toFixed(2)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</Invoice>
`;
}

export interface SunatCreditNoteXmlInput {
  serie: string;
  correlativo: number;
  fechaEmision: string;
  moneda?: string;
  serieRef: string;
  correlativoRef: number;
  tipodocRef: '01' | '03';
  codmotivo: string;
  motivoDescripcion: string;
  opGravadas: number;
  igv: number;
  total: number;
}

export function buildCreditNoteXml(
  emisor: EmisorConfig,
  cliente: SunatClienteXmlInput,
  nc: SunatCreditNoteXmlInput,
  detalle: NotaCreditoItem[]
): string {
  const moneda = nc.moneda || 'PEN';
  const docId = `${nc.serie}-${padCorrelativo(nc.correlativo)}`;
  const refId = `${nc.serieRef}-${padCorrelativo(nc.correlativoRef)}`;
  const totalTexto = cantidadEnLetras(nc.total, moneda === 'USD' ? 'DOLARES AMERICANOS' : 'SOLES');

  const linesXml = detalle
    .map(
      (d) => `  <cac:CreditNoteLine>
    <cbc:ID>${d.item}</cbc:ID>
    <cbc:CreditedQuantity unitCode="${escapeXml(d.unidad || 'NIU')}" unitCodeListID="UN/ECE rec 20" unitCodeListAgencyName="United Nations Economic Commission for Europe">${Number(d.cantidad).toFixed(2)}</cbc:CreditedQuantity>
    <cbc:LineExtensionAmount currencyID="${escapeXml(moneda)}">${Number(d.valorTotal).toFixed(2)}</cbc:LineExtensionAmount>
    <cac:PricingReference>
      <cac:AlternativeConditionPrice>
        <cbc:PriceAmount currencyID="${escapeXml(moneda)}">${Number(d.precioUnitario).toFixed(2)}</cbc:PriceAmount>
        <cbc:PriceTypeCode listName="Tipo de Precio" listAgencyName="PE:SUNAT" listURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo16">01</cbc:PriceTypeCode>
      </cac:AlternativeConditionPrice>
    </cac:PricingReference>
    <cac:TaxTotal>
      <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(d.igv).toFixed(2)}</cbc:TaxAmount>
      <cac:TaxSubtotal>
        <cbc:TaxableAmount currencyID="${escapeXml(moneda)}">${Number(d.valorTotal).toFixed(2)}</cbc:TaxableAmount>
        <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(d.igv).toFixed(2)}</cbc:TaxAmount>
        <cac:TaxCategory>
          <cbc:ID schemeID="UN/ECE 5305" schemeName="Tax Category Identifier" schemeAgencyName="United Nations Economic Commission for Europe">S</cbc:ID>
          <cbc:Percent>18.00</cbc:Percent>
          <cbc:TaxExemptionReasonCode>10</cbc:TaxExemptionReasonCode>
          <cac:TaxScheme>
            <cbc:ID schemeID="UN/ECE 5153" schemeAgencyID="6">1000</cbc:ID>
            <cbc:Name>IGV</cbc:Name>
            <cbc:TaxTypeCode>VAT</cbc:TaxTypeCode>
          </cac:TaxScheme>
        </cac:TaxCategory>
      </cac:TaxSubtotal>
    </cac:TaxTotal>
    <cac:Item>
      <cbc:Description>${escapeXml(d.descripcion)}</cbc:Description>
      <cac:SellersItemIdentification>
        <cbc:ID>${escapeXml(d.productId)}</cbc:ID>
      </cac:SellersItemIdentification>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="${escapeXml(moneda)}">${Number(d.valorUnitario).toFixed(2)}</cbc:PriceAmount>
    </cac:Price>
  </cac:CreditNoteLine>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<CreditNote xmlns="urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2"
            xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
            xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
            xmlns:ccts="urn:un:unece:uncefact:documentation:2"
            xmlns:ds="http://www.w3.org/2000/09/xmldsig#"
            xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"
            xmlns:qdt="urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2"
            xmlns:sac="urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1"
            xmlns:udt="urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2"
            xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <ext:UBLExtensions>
    <ext:UBLExtension>
      <ext:ExtensionContent />
    </ext:UBLExtension>
  </ext:UBLExtensions>
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>2.0</cbc:CustomizationID>
  <cbc:ID>${escapeXml(docId)}</cbc:ID>
  <cbc:IssueDate>${escapeXml(nc.fechaEmision)}</cbc:IssueDate>
  <cbc:IssueTime>00:00:01</cbc:IssueTime>
  <cbc:Note languageLocaleID="1000">${escapeXml(totalTexto)}</cbc:Note>
  <cbc:DocumentCurrencyCode listID="ISO 4217 Alpha" listAgencyName="United Nations Economic Commission for Europe" listName="Currency">${escapeXml(moneda)}</cbc:DocumentCurrencyCode>
  <cac:DiscrepancyResponse>
    <cbc:ReferenceID>${escapeXml(refId)}</cbc:ReferenceID>
    <cbc:ResponseCode>${escapeXml(nc.codmotivo)}</cbc:ResponseCode>
    <cbc:Description>${escapeXml(nc.motivoDescripcion)}</cbc:Description>
  </cac:DiscrepancyResponse>
  <cac:BillingReference>
    <cac:InvoiceDocumentReference>
      <cbc:ID>${escapeXml(refId)}</cbc:ID>
      <cbc:DocumentTypeCode>${escapeXml(nc.tipodocRef)}</cbc:DocumentTypeCode>
    </cac:InvoiceDocumentReference>
  </cac:BillingReference>
  <cac:Signature>
    <cbc:ID>${escapeXml(emisor.ruc)}</cbc:ID>
    <cbc:Note>${escapeXml(emisor.nombreComercial || emisor.razonSocial)}</cbc:Note>
    <cac:SignatoryParty>
      <cac:PartyIdentification>
        <cbc:ID>${escapeXml(emisor.ruc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${escapeXml(emisor.razonSocial)}</cbc:Name>
      </cac:PartyName>
    </cac:SignatoryParty>
    <cac:DigitalSignatureAttachment>
      <cac:ExternalReference>
        <cbc:URI>#SIGN-EMPRESA</cbc:URI>
      </cac:ExternalReference>
    </cac:DigitalSignatureAttachment>
  </cac:Signature>
  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="${escapeXml(emisor.tipodoc || '6')}" schemeName="Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(emisor.ruc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${escapeXml(emisor.razonSocial)}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="6">${escapeXml(emisor.ruc)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID schemeID="6">${escapeXml(emisor.ruc)}</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(emisor.razonSocial)}</cbc:RegistrationName>
        <cac:RegistrationAddress>
          <cbc:ID>${escapeXml(emisor.ubigeo)}</cbc:ID>
          <cbc:AddressTypeCode>0000</cbc:AddressTypeCode>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(emisor.direccion)}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>PE</cbc:IdentificationCode>
          </cac:Country>
        </cac:RegistrationAddress>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="${escapeXml(cliente.tipodoc)}" schemeName="Documento de Identidad" schemeAgencyName="PE:SUNAT" schemeURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06">${escapeXml(cliente.nrodoc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyTaxScheme>
        <cbc:RegistrationName>${escapeXml(cliente.razonSocial)}</cbc:RegistrationName>
        <cbc:CompanyID schemeID="${escapeXml(cliente.tipodoc)}">${escapeXml(cliente.nrodoc)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID schemeID="${escapeXml(cliente.tipodoc)}">${escapeXml(cliente.nrodoc)}</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(cliente.razonSocial)}</cbc:RegistrationName>
        <cac:RegistrationAddress>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(cliente.direccion)}</cbc:Line>
          </cac:AddressLine>
          <cac:Country>
            <cbc:IdentificationCode>${escapeXml(cliente.pais || 'PE')}</cbc:IdentificationCode>
          </cac:Country>
        </cac:RegistrationAddress>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(nc.igv).toFixed(2)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${escapeXml(moneda)}">${Number(nc.opGravadas).toFixed(2)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${escapeXml(moneda)}">${Number(nc.igv).toFixed(2)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID schemeID="UN/ECE 5305" schemeName="Tax Category Identifier" schemeAgencyName="United Nations Economic Commission for Europe">S</cbc:ID>
        <cac:TaxScheme>
          <cbc:ID schemeID="UN/ECE 5153" schemeAgencyID="6">1000</cbc:ID>
          <cbc:Name>IGV</cbc:Name>
          <cbc:TaxTypeCode>VAT</cbc:TaxTypeCode>
        </cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:PayableAmount currencyID="${escapeXml(moneda)}">${Number(nc.total).toFixed(2)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</CreditNote>
`;
}

export interface SunatGuiaXmlInput {
  serie: string;
  correlativo: number;
  fechaEmision: string;
  horaEmision: string;
  fechaTraslado: string;
  codmotivo: string;
  descripcionMotivo: string;
  modalidadTransporte: 'PRIVADO' | 'PUBLICO';
  pesoTotal: number;
  unidadPeso: 'KGM' | 'TNE';
  numBultos: number | null;
  tipodocDestinatario: string;
  rucDestinatario: string;
  razonSocialDestinatario: string;
  ubigeoPartida: string;
  direccionPartida: string;
  ubigeoLlegada: string;
  direccionLlegada: string;
  vehiculoPlaca: string;
  conductorTipoDoc: string;
  conductorNroDoc: string;
  conductorNombre: string;
  conductorLicencia: string;
  transportistaRuc: string;
  transportistaRazonSocial: string;
  observaciones: string;
}

export function buildDespatchAdviceXml(
  emisor: EmisorConfig,
  guia: SunatGuiaXmlInput,
  detalle: GuiaRemisionItem[]
): string {
  const docId = `${guia.serie}-${padCorrelativo(guia.correlativo)}`;
  const modalidadCode = guia.modalidadTransporte === 'PUBLICO' ? '01' : '02';

  const carrierXml =
    modalidadCode === '01' && guia.transportistaRuc && guia.transportistaRazonSocial
      ? `      <cac:CarrierParty>
        <cac:PartyIdentification>
          <cbc:ID schemeID="6">${escapeXml(guia.transportistaRuc)}</cbc:ID>
        </cac:PartyIdentification>
        <cac:PartyLegalEntity>
          <cbc:RegistrationName>${escapeXml(guia.transportistaRazonSocial)}</cbc:RegistrationName>
        </cac:PartyLegalEntity>
      </cac:CarrierParty>
      <cac:LoadingTransportEvent>
        <cbc:OccurrenceDate>${escapeXml(guia.fechaTraslado)}</cbc:OccurrenceDate>
      </cac:LoadingTransportEvent>`
      : '';

  const driverParts = (guia.conductorNombre || '').trim().split(/\s+/);
  const firstName = driverParts[0] || '';
  const familyName = driverParts.slice(1).join(' ');

  const privateTransportXml =
    modalidadCode === '02'
      ? `${
          guia.vehiculoPlaca
            ? `      <cac:TransportMeans>
        <cac:RoadTransport>
          <cbc:LicensePlateID>${escapeXml(guia.vehiculoPlaca)}</cbc:LicensePlateID>
        </cac:RoadTransport>
      </cac:TransportMeans>\n`
            : ''
        }${
          guia.conductorNroDoc
            ? `      <cac:DriverPerson>
        <cbc:ID schemeID="${escapeXml(guia.conductorTipoDoc || '1')}">${escapeXml(guia.conductorNroDoc)}</cbc:ID>
        ${firstName ? `<cbc:FirstName>${escapeXml(firstName)}</cbc:FirstName>` : ''}
        ${familyName ? `<cbc:FamilyName>${escapeXml(familyName)}</cbc:FamilyName>` : ''}
        <cbc:JobTitle>Principal</cbc:JobTitle>
        ${
          guia.conductorLicencia
            ? `<cac:IdentityDocumentReference><cbc:ID>${escapeXml(guia.conductorLicencia)}</cbc:ID></cac:IdentityDocumentReference>`
            : ''
        }
      </cac:DriverPerson>`
            : ''
        }`
      : '';

  const handlingUnitXml =
    modalidadCode === '02' && guia.vehiculoPlaca
      ? `    <cac:TransportHandlingUnit>
      <cac:TransportEquipment>
        <cbc:ID>${escapeXml(guia.vehiculoPlaca)}</cbc:ID>
      </cac:TransportEquipment>
    </cac:TransportHandlingUnit>`
      : '';

  const linesXml = detalle
    .map(
      (d) => `  <cac:DespatchLine>
    <cbc:ID>${d.item}</cbc:ID>
    <cbc:DeliveredQuantity unitCode="${escapeXml(d.unidad || 'NIU')}">${Number(d.cantidad).toFixed(2)}</cbc:DeliveredQuantity>
    <cac:OrderLineReference>
      <cbc:LineID>${d.item}</cbc:LineID>
    </cac:OrderLineReference>
    <cac:Item>
      <cbc:Description>${escapeXml(d.descripcion)}</cbc:Description>
      <cbc:Name>${escapeXml(d.descripcion)}</cbc:Name>
      ${
        d.codigoProducto
          ? `<cac:SellersItemIdentification><cbc:ID>${escapeXml(d.codigoProducto)}</cbc:ID></cac:SellersItemIdentification>`
          : ''
      }
    </cac:Item>
  </cac:DespatchLine>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<DespatchAdvice xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
                xmlns:xsd="http://www.w3.org/2001/XMLSchema"
                xmlns:ds="http://www.w3.org/2000/09/xmldsig#"
                xmlns:qdt="urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2"
                xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"
                xmlns:udt="urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2"
                xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
                xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
                xmlns="urn:oasis:names:specification:ubl:schema:xsd:DespatchAdvice-2">
  <ext:UBLExtensions>
    <ext:UBLExtension>
      <ext:ExtensionContent />
    </ext:UBLExtension>
  </ext:UBLExtensions>
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>2.0</cbc:CustomizationID>
  <cbc:ID>${escapeXml(docId)}</cbc:ID>
  <cbc:IssueDate>${escapeXml(guia.fechaEmision)}</cbc:IssueDate>
  <cbc:IssueTime>${escapeXml(guia.horaEmision)}</cbc:IssueTime>
  <cbc:DespatchAdviceTypeCode>09</cbc:DespatchAdviceTypeCode>
  <cbc:Note>${escapeXml(guia.observaciones || 'GUIA DE REMISION REMITENTE')}</cbc:Note>
  <cac:Signature>
    <cbc:ID>IDSignSP</cbc:ID>
    <cbc:Note>Elaborado por Sistema Facturacion</cbc:Note>
    <cac:SignatoryParty>
      <cac:PartyIdentification>
        <cbc:ID>${escapeXml(emisor.ruc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyName>
        <cbc:Name>${escapeXml(emisor.razonSocial)}</cbc:Name>
      </cac:PartyName>
    </cac:SignatoryParty>
    <cac:DigitalSignatureAttachment>
      <cac:ExternalReference>
        <cbc:URI>#SignatureSP</cbc:URI>
      </cac:ExternalReference>
    </cac:DigitalSignatureAttachment>
  </cac:Signature>
  <cac:DespatchSupplierParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="6">${escapeXml(emisor.ruc)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(emisor.razonSocial)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:DespatchSupplierParty>
  <cac:DeliveryCustomerParty>
    <cac:Party>
      <cac:PartyIdentification>
        <cbc:ID schemeID="${escapeXml(guia.tipodocDestinatario)}">${escapeXml(guia.rucDestinatario)}</cbc:ID>
      </cac:PartyIdentification>
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${escapeXml(guia.razonSocialDestinatario)}</cbc:RegistrationName>
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:DeliveryCustomerParty>
  <cac:Shipment>
    <cbc:ID>1</cbc:ID>
    <cbc:HandlingCode>${escapeXml(guia.codmotivo)}</cbc:HandlingCode>
    <cbc:HandlingInstructions>${escapeXml(guia.descripcionMotivo)}</cbc:HandlingInstructions>
    <cbc:GrossWeightMeasure unitCode="${escapeXml(guia.unidadPeso)}">${Number(guia.pesoTotal).toFixed(3)}</cbc:GrossWeightMeasure>
    ${
      guia.numBultos
        ? `<cbc:TotalTransportHandlingUnitQuantity>${Math.max(1, Math.floor(guia.numBultos))}</cbc:TotalTransportHandlingUnitQuantity>`
        : ''
    }
    <cbc:SplitConsignmentIndicator>0</cbc:SplitConsignmentIndicator>
    <cac:ShipmentStage>
      <cbc:ID>1</cbc:ID>
      <cbc:TransportModeCode listName="Modalidad de traslado" listAgencyName="PE:SUNAT" listURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo18">${modalidadCode}</cbc:TransportModeCode>
      <cac:TransitPeriod>
        <cbc:StartDate>${escapeXml(guia.fechaTraslado)}</cbc:StartDate>
      </cac:TransitPeriod>
${carrierXml}
${privateTransportXml}
    </cac:ShipmentStage>
    <cac:Delivery>
      <cac:DeliveryAddress>
        <cbc:ID>${escapeXml(guia.ubigeoLlegada)}</cbc:ID>
        <cac:AddressLine>
          <cbc:Line>${escapeXml(guia.direccionLlegada)}</cbc:Line>
        </cac:AddressLine>
      </cac:DeliveryAddress>
      <cac:Despatch>
        <cac:DespatchAddress>
          <cbc:ID>${escapeXml(guia.ubigeoPartida)}</cbc:ID>
          <cac:AddressLine>
            <cbc:Line>${escapeXml(guia.direccionPartida)}</cbc:Line>
          </cac:AddressLine>
        </cac:DespatchAddress>
      </cac:Despatch>
    </cac:Delivery>
${handlingUnitXml}
  </cac:Shipment>
${linesXml}
</DespatchAdvice>
`;
}

export function buildSunatQrPayload(params: {
  rucEmisor: string;
  tipocomp: string;
  serie: string;
  correlativo: number;
  igvOrZero: number;
  totalOrPeso: number;
  fechaEmision: string;
  tipodocCliente: string;
  nrodocCliente: string;
}): string {
  return [
    params.rucEmisor,
    params.tipocomp,
    params.serie,
    padCorrelativo(params.correlativo),
    Number(params.igvOrZero).toFixed(2),
    Number(params.totalOrPeso).toFixed(2),
    params.fechaEmision,
    params.tipodocCliente,
    params.nrodocCliente,
    '',
  ].join('|');
}
