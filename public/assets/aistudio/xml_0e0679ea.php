<?php
class GeneradorXML
{
    /**
     * Genera el XML de una Factura Electrónica (UBL 2.1) – Versión mejorada
     */
    public function CrearXMLFactura($nombreXML, $emisor, $cliente, $comprobante, $detalle, $cuotas = null)
    {
        $doc = new DOMDocument('1.0', 'ISO-8859-1');
        $doc->formatOutput = true;

        // 🔥 FIX: Resolver número de documento del cliente una sola vez
        // El controlador envía 'nrodoc', pero por compatibilidad aceptamos también 'ruc'
        $numDocCliente = $cliente['nrodoc'] ?? $cliente['ruc'] ?? '';

        // Raíz con todos los namespaces
        $root = $doc->createElement('Invoice');
        $root->setAttribute('xmlns', 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2');
        $root->setAttribute('xmlns:cac', 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2');
        $root->setAttribute('xmlns:cbc', 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2');
        $root->setAttribute('xmlns:ccts', 'urn:un:unece:uncefact:documentation:2');
        $root->setAttribute('xmlns:ds', 'http://www.w3.org/2000/09/xmldsig#');
        $root->setAttribute('xmlns:ext', 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2');
        $root->setAttribute('xmlns:qdt', 'urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2');
        $root->setAttribute('xmlns:sac', 'urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1');
        $root->setAttribute('xmlns:udt', 'urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2');
        $root->setAttribute('xmlns:xsi', 'http://www.w3.org/2001/XMLSchema-instance');
        $doc->appendChild($root);

        // Extensiones
        $extensions = $doc->createElement('ext:UBLExtensions');
        $root->appendChild($extensions);
        $ext = $doc->createElement('ext:UBLExtension');
        $extensions->appendChild($ext);
        $extContent = $doc->createElement('ext:ExtensionContent');
        $ext->appendChild($extContent);

        // --- Datos básicos del documento ---
        $this->agregarNodo($doc, $root, 'cbc:UBLVersionID', '2.1');
        
        $customID = $this->agregarNodo($doc, $root, 'cbc:CustomizationID', '2.0');
        $customID->setAttribute('schemeAgencyName', 'PE:SUNAT');

        $profileID = $this->agregarNodo($doc, $root, 'cbc:ProfileID', '0101');
        $profileID->setAttribute('schemeName', 'SUNAT:Identificador de Tipo de Operación');
        $profileID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $profileID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo51');

        $this->agregarNodo($doc, $root, 'cbc:ID', ($comprobante['serie'] ?? '') . '-' . str_pad($comprobante['correlativo'] ?? '', 8, '0', STR_PAD_LEFT));
        
        $this->agregarNodo($doc, $root, 'cbc:IssueDate', $comprobante['fecha_emision'] ?? '');
        $this->agregarNodo($doc, $root, 'cbc:IssueTime', '00:00:00');
        $this->agregarNodo($doc, $root, 'cbc:DueDate', $comprobante['fecha_emision'] ?? '');

        $typeCode = $this->agregarNodo($doc, $root, 'cbc:InvoiceTypeCode', $comprobante['tipodoc'] ?? '');
        $typeCode->setAttribute('listID', '0101');
        $typeCode->setAttribute('listAgencyName', 'PE:SUNAT');
        $typeCode->setAttribute('listName', 'Tipo de Documento');
        $typeCode->setAttribute('listURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo01');

        $note = $this->agregarNodo($doc, $root, 'cbc:Note', $comprobante['total_texto'] ?? '');
        $note->setAttribute('languageLocaleID', '1000');

        $currency = $this->agregarNodo($doc, $root, 'cbc:DocumentCurrencyCode', $comprobante['moneda'] ?? '');
        $currency->setAttribute('listID', 'ISO 4217 Alpha');
        $currency->setAttribute('listAgencyName', 'United Nations Economic Commission for Europe');
        $currency->setAttribute('listName', 'Currency');

        $this->agregarNodo($doc, $root, 'cbc:LineCountNumeric', count($detalle));

        // --- Firma de referencia ---
        $signature = $doc->createElement('cac:Signature');
        $root->appendChild($signature);
        $this->agregarNodo($doc, $signature, 'cbc:ID', 'IDSignSP');
        $this->agregarNodo($doc, $signature, 'cbc:Note', 'Elaborado por Sistema Facturacion');

        $signatoryParty = $doc->createElement('cac:SignatoryParty');
        $signature->appendChild($signatoryParty);
        $partyIdentification = $doc->createElement('cac:PartyIdentification');
        $signatoryParty->appendChild($partyIdentification);
        $this->agregarNodo($doc, $partyIdentification, 'cbc:ID', $emisor['ruc'] ?? '');

        $partyName = $doc->createElement('cac:PartyName');
        $signatoryParty->appendChild($partyName);
        $this->agregarNodo($doc, $partyName, 'cbc:Name', $emisor['razon_social'] ?? '');

        $digitalSignatureAttachment = $doc->createElement('cac:DigitalSignatureAttachment');
        $signature->appendChild($digitalSignatureAttachment);
        $externalReference = $doc->createElement('cac:ExternalReference');
        $digitalSignatureAttachment->appendChild($externalReference);
        $this->agregarNodo($doc, $externalReference, 'cbc:URI', '#SignatureSP');

        // --- Emisor (AccountingSupplierParty) ---
        $supplier = $doc->createElement('cac:AccountingSupplierParty');
        $root->appendChild($supplier);
        $party = $doc->createElement('cac:Party');
        $supplier->appendChild($party);

        $partyIdentification = $doc->createElement('cac:PartyIdentification');
        $party->appendChild($partyIdentification);
        $idEmisor = $this->agregarNodo($doc, $partyIdentification, 'cbc:ID', $emisor['ruc'] ?? '');
        $idEmisor->setAttribute('schemeID', '6');
        $idEmisor->setAttribute('schemeName', 'Documento de Identidad');
        $idEmisor->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $idEmisor->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        if (!empty($emisor['nombre_comercial'])) {
            $partyName = $doc->createElement('cac:PartyName');
            $party->appendChild($partyName);
            $this->agregarNodo($doc, $partyName, 'cbc:Name', $emisor['nombre_comercial'] ?? '');
        }

        $partyTaxScheme = $doc->createElement('cac:PartyTaxScheme');
        $party->appendChild($partyTaxScheme);
        $this->agregarNodo($doc, $partyTaxScheme, 'cbc:RegistrationName', $emisor['razon_social'] ?? '');

        $companyID = $this->agregarNodo($doc, $partyTaxScheme, 'cbc:CompanyID', $emisor['ruc'] ?? '');
        $companyID->setAttribute('schemeID', '6');
        $companyID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $companyID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $companyID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $taxScheme = $doc->createElement('cac:TaxScheme');
        $partyTaxScheme->appendChild($taxScheme);
        $taxID = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', $emisor['ruc'] ?? '');
        $taxID->setAttribute('schemeID', '6');
        $taxID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $taxID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $taxID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $legalEntity = $doc->createElement('cac:PartyLegalEntity');
        $party->appendChild($legalEntity);
        $this->agregarNodo($doc, $legalEntity, 'cbc:RegistrationName', $emisor['razon_social'] ?? '');

        $registrationAddress = $doc->createElement('cac:RegistrationAddress');
        $legalEntity->appendChild($registrationAddress);
        $this->agregarNodo($doc, $registrationAddress, 'cbc:ID', $emisor['ubigeo'] ?? '');
        $this->agregarNodo($doc, $registrationAddress, 'cbc:AddressTypeCode', '0000');
        $addressLine = $doc->createElement('cac:AddressLine');
        $registrationAddress->appendChild($addressLine);
        $this->agregarNodo($doc, $addressLine, 'cbc:Line', $emisor['direccion'] ?? '');
        $country = $doc->createElement('cac:Country');
        $registrationAddress->appendChild($country);
        $idPais = $this->agregarNodo($doc, $country, 'cbc:IdentificationCode', 'PE');
        $idPais->setAttribute('listID', 'ISO 3166-1');
        $idPais->setAttribute('listAgencyName', 'United Nations Economic Commission for Europe');
        $idPais->setAttribute('listName', 'Country');

        // --- Cliente (AccountingCustomerParty) ---
        $customer = $doc->createElement('cac:AccountingCustomerParty');
        $root->appendChild($customer);
        $party = $doc->createElement('cac:Party');
        $customer->appendChild($party);

        $partyIdentification = $doc->createElement('cac:PartyIdentification');
        $party->appendChild($partyIdentification);
        // 🔥 FIX: usar $numDocCliente en lugar de $cliente['ruc']
        $idCliente = $this->agregarNodo($doc, $partyIdentification, 'cbc:ID', $numDocCliente);
        $idCliente->setAttribute('schemeID', $cliente['tipodoc'] ?? '');
        $idCliente->setAttribute('schemeName', 'Documento de Identidad');
        $idCliente->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $idCliente->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $partyTaxScheme = $doc->createElement('cac:PartyTaxScheme');
        $party->appendChild($partyTaxScheme);
        $this->agregarNodo($doc, $partyTaxScheme, 'cbc:RegistrationName', $cliente['razon_social'] ?? '');

        // 🔥 FIX
        $companyID = $this->agregarNodo($doc, $partyTaxScheme, 'cbc:CompanyID', $numDocCliente);
        $companyID->setAttribute('schemeID', $cliente['tipodoc'] ?? '');
        $companyID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $companyID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $companyID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $taxScheme = $doc->createElement('cac:TaxScheme');
        $partyTaxScheme->appendChild($taxScheme);
        // 🔥 FIX
        $taxID = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', $numDocCliente);
        $taxID->setAttribute('schemeID', $cliente['tipodoc'] ?? '');
        $taxID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $taxID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $taxID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $legalEntity = $doc->createElement('cac:PartyLegalEntity');
        $party->appendChild($legalEntity);
        $this->agregarNodo($doc, $legalEntity, 'cbc:RegistrationName', $cliente['razon_social'] ?? '');

        $registrationAddress = $doc->createElement('cac:RegistrationAddress');
        $legalEntity->appendChild($registrationAddress);
        $addressLine = $doc->createElement('cac:AddressLine');
        $registrationAddress->appendChild($addressLine);
        $this->agregarNodo($doc, $addressLine, 'cbc:Line', $cliente['direccion'] ?? '');
        $country = $doc->createElement('cac:Country');
        $registrationAddress->appendChild($country);
        $this->agregarNodo($doc, $country, 'cbc:IdentificationCode', $cliente['pais'] ?? 'PE');

        // --- Forma de pago ---
        if (($comprobante['forma_pago'] ?? '') == 'Contado') {
            $paymentTerms = $doc->createElement('cac:PaymentTerms');
            $root->appendChild($paymentTerms);
            $this->agregarNodo($doc, $paymentTerms, 'cbc:ID', 'FormaPago');
            $this->agregarNodo($doc, $paymentTerms, 'cbc:PaymentMeansID', 'Contado');
        } elseif (($comprobante['forma_pago'] ?? '') == 'Credito') {
            $paymentTerms = $doc->createElement('cac:PaymentTerms');
            $root->appendChild($paymentTerms);
            $this->agregarNodo($doc, $paymentTerms, 'cbc:ID', 'FormaPago');
            $this->agregarNodo($doc, $paymentTerms, 'cbc:PaymentMeansID', 'Credito');
            $amount = $this->agregarNodo($doc, $paymentTerms, 'cbc:Amount', $comprobante['monto_pendiente'] ?? '0');
            $amount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            foreach ((array)$cuotas as $cuota) {
                $paymentTerms = $doc->createElement('cac:PaymentTerms');
                $root->appendChild($paymentTerms);
                $this->agregarNodo($doc, $paymentTerms, 'cbc:ID', 'FormaPago');
                $this->agregarNodo($doc, $paymentTerms, 'cbc:PaymentMeansID', $cuota['cuota'] ?? '');
                $amount = $this->agregarNodo($doc, $paymentTerms, 'cbc:Amount', $cuota['monto'] ?? '0');
                $amount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
                $this->agregarNodo($doc, $paymentTerms, 'cbc:PaymentDueDate', $cuota['fecha'] ?? '');
            }
        }

        // --- Totales de impuestos ---
        $taxTotal = $doc->createElement('cac:TaxTotal');
        $root->appendChild($taxTotal);
        $taxAmount = $this->agregarNodo($doc, $taxTotal, 'cbc:TaxAmount', number_format($comprobante['igv'] ?? 0, 2, '.', ''));
        $taxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

        if (($comprobante['total_opgravadas'] ?? 0) > 0) {
            $taxSubtotal = $doc->createElement('cac:TaxSubtotal');
            $taxTotal->appendChild($taxSubtotal);
            $taxableAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxableAmount', number_format($comprobante['total_opgravadas'] ?? 0, 2, '.', ''));
            $taxableAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $subTaxAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxAmount', number_format($comprobante['igv'] ?? 0, 2, '.', ''));
            $subTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $taxCategory = $doc->createElement('cac:TaxCategory');
            $taxSubtotal->appendChild($taxCategory);

            $taxCatID = $this->agregarNodo($doc, $taxCategory, 'cbc:ID', 'S');
            $taxCatID->setAttribute('schemeID', 'UN/ECE 5305');
            $taxCatID->setAttribute('schemeName', 'Tax Category Identifier');
            $taxCatID->setAttribute('schemeAgencyName', 'United Nations Economic Commission for Europe');

            $taxScheme = $doc->createElement('cac:TaxScheme');
            $taxCategory->appendChild($taxScheme);
            $idTax = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', '1000');
            $idTax->setAttribute('schemeID', 'UN/ECE 5153');
            $idTax->setAttribute('schemeAgencyID', '6');
            $this->agregarNodo($doc, $taxScheme, 'cbc:Name', 'IGV');
            $this->agregarNodo($doc, $taxScheme, 'cbc:TaxTypeCode', 'VAT');
        }

        // --- Totales monetarios ---
        $legalTotal = $doc->createElement('cac:LegalMonetaryTotal');
        $root->appendChild($legalTotal);
        $lineExt = $this->agregarNodo($doc, $legalTotal, 'cbc:LineExtensionAmount', number_format(($comprobante['total_opgravadas'] ?? 0) + ($comprobante['total_opexoneradas'] ?? 0) + ($comprobante['total_opinafectas'] ?? 0), 2, '.', ''));
        $lineExt->setAttribute('currencyID', $comprobante['moneda'] ?? '');
        $taxInclusive = $this->agregarNodo($doc, $legalTotal, 'cbc:TaxInclusiveAmount', number_format($comprobante['total'] ?? 0, 2, '.', ''));
        $taxInclusive->setAttribute('currencyID', $comprobante['moneda'] ?? '');
        $payable = $this->agregarNodo($doc, $legalTotal, 'cbc:PayableAmount', number_format($comprobante['total'] ?? 0, 2, '.', ''));
        $payable->setAttribute('currencyID', $comprobante['moneda'] ?? '');

        // --- Detalle de líneas ---
        foreach ($detalle as $item) {
            $invoiceLine = $doc->createElement('cac:InvoiceLine');
            $root->appendChild($invoiceLine);
            $this->agregarNodo($doc, $invoiceLine, 'cbc:ID', $item['item'] ?? '');

            $quantity = $this->agregarNodo($doc, $invoiceLine, 'cbc:InvoicedQuantity', number_format($item['cantidad'] ?? 0, 2, '.', ''));
            $quantity->setAttribute('unitCode', $item['unidad'] ?? '');
            $quantity->setAttribute('unitCodeListID', 'UN/ECE rec 20');
            $quantity->setAttribute('unitCodeListAgencyName', 'United Nations Economic Commission for Europe');

            $lineExtAmount = $this->agregarNodo($doc, $invoiceLine, 'cbc:LineExtensionAmount', number_format($item['valor_total'] ?? 0, 2, '.', ''));
            $lineExtAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $pricingReference = $doc->createElement('cac:PricingReference');
            $invoiceLine->appendChild($pricingReference);
            $altPrice = $doc->createElement('cac:AlternativeConditionPrice');
            $pricingReference->appendChild($altPrice);
            $priceAmount = $this->agregarNodo($doc, $altPrice, 'cbc:PriceAmount', number_format($item['precio_unitario'] ?? 0, 2, '.', ''));
            $priceAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $priceType = $this->agregarNodo($doc, $altPrice, 'cbc:PriceTypeCode', $item['tipo_precio'] ?? '');
            $priceType->setAttribute('listName', 'Tipo de Precio');
            $priceType->setAttribute('listAgencyName', 'PE:SUNAT');
            $priceType->setAttribute('listURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo16');

            $itemTaxTotal = $doc->createElement('cac:TaxTotal');
            $invoiceLine->appendChild($itemTaxTotal);
            $itemTaxAmount = $this->agregarNodo($doc, $itemTaxTotal, 'cbc:TaxAmount', number_format($item['igv'] ?? 0, 2, '.', ''));
            $itemTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $itemTaxSubtotal = $doc->createElement('cac:TaxSubtotal');
            $itemTaxTotal->appendChild($itemTaxSubtotal);
            $itemTaxable = $this->agregarNodo($doc, $itemTaxSubtotal, 'cbc:TaxableAmount', number_format($item['valor_total'] ?? 0, 2, '.', ''));
            $itemTaxable->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $itemSubTaxAmount = $this->agregarNodo($doc, $itemTaxSubtotal, 'cbc:TaxAmount', number_format($item['igv'] ?? 0, 2, '.', ''));
            $itemSubTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $itemTaxCategory = $doc->createElement('cac:TaxCategory');
            $itemTaxSubtotal->appendChild($itemTaxCategory);

            $taxCatID = $this->agregarNodo($doc, $itemTaxCategory, 'cbc:ID', 'S');
            $taxCatID->setAttribute('schemeID', 'UN/ECE 5305');
            $taxCatID->setAttribute('schemeName', 'Tax Category Identifier');
            $taxCatID->setAttribute('schemeAgencyName', 'United Nations Economic Commission for Europe');

            $this->agregarNodo($doc, $itemTaxCategory, 'cbc:Percent', $item['porcentaje_igv'] ?? '');
            $this->agregarNodo($doc, $itemTaxCategory, 'cbc:TaxExemptionReasonCode', $item['codigo_afectacion_alt'] ?? '');

            $itemTaxScheme = $doc->createElement('cac:TaxScheme');
            $itemTaxCategory->appendChild($itemTaxScheme);
            $idTax = $this->agregarNodo($doc, $itemTaxScheme, 'cbc:ID', $item['codigo_afectacion'] ?? '');
            $idTax->setAttribute('schemeID', 'UN/ECE 5153');
            $idTax->setAttribute('schemeAgencyID', '6');
            $this->agregarNodo($doc, $itemTaxScheme, 'cbc:Name', $item['nombre_afectacion'] ?? '');
            $this->agregarNodo($doc, $itemTaxScheme, 'cbc:TaxTypeCode', $item['tipo_afectacion'] ?? '');

            $itemNode = $doc->createElement('cac:Item');
            $invoiceLine->appendChild($itemNode);
            $this->agregarNodo($doc, $itemNode, 'cbc:Description', $item['descripcion'] ?? '');
            $sellersItem = $doc->createElement('cac:SellersItemIdentification');
            $itemNode->appendChild($sellersItem);
            $this->agregarNodo($doc, $sellersItem, 'cbc:ID', $item['codigo'] ?? '');

            $price = $doc->createElement('cac:Price');
            $invoiceLine->appendChild($price);
            $priceAmount = $this->agregarNodo($doc, $price, 'cbc:PriceAmount', number_format($item['valor_unitario'] ?? 0, 2, '.', ''));
            $priceAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
        }

        $doc->standalone = false;
        $doc->save($nombreXML . '.XML');
    }

    /**
     * Genera el XML de una Nota de Crédito Electrónica (UBL 2.1)
     */
    public function CrearXMLNotaCredito($nombrexml, $emisor, $cliente, $comprobante, $detalle)
    {
        $doc = new DOMDocument('1.0', 'ISO-8859-1');
        $doc->formatOutput = true;

        // 🔥 FIX: Resolver número de documento del cliente
        $numDocCliente = $cliente['nrodoc'] ?? $cliente['ruc'] ?? '';

        // Raíz
        $root = $doc->createElement('CreditNote');
        $root->setAttribute('xmlns', 'urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2');
        $root->setAttribute('xmlns:cac', 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2');
        $root->setAttribute('xmlns:cbc', 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2');
        $root->setAttribute('xmlns:ccts', 'urn:un:unece:uncefact:documentation:2');
        $root->setAttribute('xmlns:ds', 'http://www.w3.org/2000/09/xmldsig#');
        $root->setAttribute('xmlns:ext', 'urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2');
        $root->setAttribute('xmlns:qdt', 'urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2');
        $root->setAttribute('xmlns:sac', 'urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1');
        $root->setAttribute('xmlns:udt', 'urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2');
        $root->setAttribute('xmlns:xsi', 'http://www.w3.org/2001/XMLSchema-instance');
        $doc->appendChild($root);

        $extensions = $doc->createElement('ext:UBLExtensions');
        $root->appendChild($extensions);
        $ext = $doc->createElement('ext:UBLExtension');
        $extensions->appendChild($ext);
        $extContent = $doc->createElement('ext:ExtensionContent');
        $ext->appendChild($extContent);

        // --- Datos básicos ---
        $this->agregarNodo($doc, $root, 'cbc:UBLVersionID', '2.1');
        $this->agregarNodo($doc, $root, 'cbc:CustomizationID', '2.0');
        $this->agregarNodo($doc, $root, 'cbc:ID', ($comprobante['serie'] ?? '') . '-' . str_pad($comprobante['correlativo'] ?? '', 8, '0', STR_PAD_LEFT));
        $this->agregarNodo($doc, $root, 'cbc:IssueDate', $comprobante['fecha_emision'] ?? '');
        $this->agregarNodo($doc, $root, 'cbc:IssueTime', '00:00:01');

        $note = $this->agregarNodo($doc, $root, 'cbc:Note', $comprobante['total_texto'] ?? '');
        $note->setAttribute('languageLocaleID', '1000');

        $currency = $this->agregarNodo($doc, $root, 'cbc:DocumentCurrencyCode', $comprobante['moneda'] ?? '');
        $currency->setAttribute('listID', 'ISO 4217 Alpha');
        $currency->setAttribute('listAgencyName', 'United Nations Economic Commission for Europe');
        $currency->setAttribute('listName', 'Currency');

        $discrepancy = $doc->createElement('cac:DiscrepancyResponse');
        $root->appendChild($discrepancy);
        $this->agregarNodo($doc, $discrepancy, 'cbc:ReferenceID', ($comprobante['serie_ref'] ?? '') . '-' . ($comprobante['correlativo_ref'] ?? ''));
        $this->agregarNodo($doc, $discrepancy, 'cbc:ResponseCode', $comprobante['codmotivo'] ?? '');
        $this->agregarNodo($doc, $discrepancy, 'cbc:Description', $comprobante['descripcion'] ?? '');

        $billingRef = $doc->createElement('cac:BillingReference');
        $root->appendChild($billingRef);
        $invoiceDocRef = $doc->createElement('cac:InvoiceDocumentReference');
        $billingRef->appendChild($invoiceDocRef);
        $this->agregarNodo($doc, $invoiceDocRef, 'cbc:ID', ($comprobante['serie_ref'] ?? '') . '-' . ($comprobante['correlativo_ref'] ?? ''));
        $this->agregarNodo($doc, $invoiceDocRef, 'cbc:DocumentTypeCode', $comprobante['tipodoc_ref'] ?? '');

        // --- Firma de referencia ---
        $signature = $doc->createElement('cac:Signature');
        $root->appendChild($signature);
        $this->agregarNodo($doc, $signature, 'cbc:ID', $emisor['ruc'] ?? '');
        $this->agregarNodo($doc, $signature, 'cbc:Note', $emisor['nombre_comercial'] ?? '');

        $signatoryParty = $doc->createElement('cac:SignatoryParty');
        $signature->appendChild($signatoryParty);
        $partyIdentification = $doc->createElement('cac:PartyIdentification');
        $signatoryParty->appendChild($partyIdentification);
        $this->agregarNodo($doc, $partyIdentification, 'cbc:ID', $emisor['ruc'] ?? '');
        $partyName = $doc->createElement('cac:PartyName');
        $signatoryParty->appendChild($partyName);
        $this->agregarNodo($doc, $partyName, 'cbc:Name', $emisor['razon_social'] ?? '');

        $digitalSignatureAttachment = $doc->createElement('cac:DigitalSignatureAttachment');
        $signature->appendChild($digitalSignatureAttachment);
        $externalReference = $doc->createElement('cac:ExternalReference');
        $digitalSignatureAttachment->appendChild($externalReference);
        $this->agregarNodo($doc, $externalReference, 'cbc:URI', '#SIGN-EMPRESA');

        // --- Emisor ---
        $supplier = $doc->createElement('cac:AccountingSupplierParty');
        $root->appendChild($supplier);
        $party = $doc->createElement('cac:Party');
        $supplier->appendChild($party);

        $partyIdentification = $doc->createElement('cac:PartyIdentification');
        $party->appendChild($partyIdentification);
        $idEmisor = $this->agregarNodo($doc, $partyIdentification, 'cbc:ID', $emisor['ruc'] ?? '');
        $idEmisor->setAttribute('schemeID', $emisor['tipodoc'] ?? '6');
        $idEmisor->setAttribute('schemeName', 'Documento de Identidad');
        $idEmisor->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $idEmisor->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        if (!empty($emisor['nombre_comercial'])) {
            $partyName = $doc->createElement('cac:PartyName');
            $party->appendChild($partyName);
            $this->agregarNodo($doc, $partyName, 'cbc:Name', $emisor['nombre_comercial'] ?? '');
        }

        $partyTaxScheme = $doc->createElement('cac:PartyTaxScheme');
        $party->appendChild($partyTaxScheme);
        $this->agregarNodo($doc, $partyTaxScheme, 'cbc:RegistrationName', $emisor['razon_social'] ?? '');

        $companyID = $this->agregarNodo($doc, $partyTaxScheme, 'cbc:CompanyID', $emisor['ruc'] ?? '');
        $companyID->setAttribute('schemeID', '6');
        $companyID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $companyID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $companyID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $taxScheme = $doc->createElement('cac:TaxScheme');
        $partyTaxScheme->appendChild($taxScheme);
        $taxID = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', $emisor['ruc'] ?? '');
        $taxID->setAttribute('schemeID', '6');
        $taxID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $taxID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $taxID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $legalEntity = $doc->createElement('cac:PartyLegalEntity');
        $party->appendChild($legalEntity);
        $this->agregarNodo($doc, $legalEntity, 'cbc:RegistrationName', $emisor['razon_social'] ?? '');

        $registrationAddress = $doc->createElement('cac:RegistrationAddress');
        $legalEntity->appendChild($registrationAddress);
        $this->agregarNodo($doc, $registrationAddress, 'cbc:ID', $emisor['ubigeo'] ?? '');
        $this->agregarNodo($doc, $registrationAddress, 'cbc:AddressTypeCode', '0000');
        $addressLine = $doc->createElement('cac:AddressLine');
        $registrationAddress->appendChild($addressLine);
        $this->agregarNodo($doc, $addressLine, 'cbc:Line', $emisor['direccion'] ?? '');
        $country = $doc->createElement('cac:Country');
        $registrationAddress->appendChild($country);
        $idPais = $this->agregarNodo($doc, $country, 'cbc:IdentificationCode', 'PE');
        $idPais->setAttribute('listID', 'ISO 3166-1');
        $idPais->setAttribute('listAgencyName', 'United Nations Economic Commission for Europe');
        $idPais->setAttribute('listName', 'Country');

        // --- Cliente ---
        $customer = $doc->createElement('cac:AccountingCustomerParty');
        $root->appendChild($customer);
        $party = $doc->createElement('cac:Party');
        $customer->appendChild($party);

        $partyIdentification = $doc->createElement('cac:PartyIdentification');
        $party->appendChild($partyIdentification);
        // 🔥 FIX
        $idCliente = $this->agregarNodo($doc, $partyIdentification, 'cbc:ID', $numDocCliente);
        $idCliente->setAttribute('schemeID', $cliente['tipodoc'] ?? '');
        $idCliente->setAttribute('schemeName', 'Documento de Identidad');
        $idCliente->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $idCliente->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $partyTaxScheme = $doc->createElement('cac:PartyTaxScheme');
        $party->appendChild($partyTaxScheme);
        $this->agregarNodo($doc, $partyTaxScheme, 'cbc:RegistrationName', $cliente['razon_social'] ?? '');

        // 🔥 FIX
        $companyID = $this->agregarNodo($doc, $partyTaxScheme, 'cbc:CompanyID', $numDocCliente);
        $companyID->setAttribute('schemeID', $cliente['tipodoc'] ?? '');
        $companyID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $companyID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $companyID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $taxScheme = $doc->createElement('cac:TaxScheme');
        $partyTaxScheme->appendChild($taxScheme);
        // 🔥 FIX
        $taxID = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', $numDocCliente);
        $taxID->setAttribute('schemeID', $cliente['tipodoc'] ?? '');
        $taxID->setAttribute('schemeName', 'SUNAT:Identificador de Documento de Identidad');
        $taxID->setAttribute('schemeAgencyName', 'PE:SUNAT');
        $taxID->setAttribute('schemeURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo06');

        $legalEntity = $doc->createElement('cac:PartyLegalEntity');
        $party->appendChild($legalEntity);
        $this->agregarNodo($doc, $legalEntity, 'cbc:RegistrationName', $cliente['razon_social'] ?? '');

        $registrationAddress = $doc->createElement('cac:RegistrationAddress');
        $legalEntity->appendChild($registrationAddress);
        $addressLine = $doc->createElement('cac:AddressLine');
        $registrationAddress->appendChild($addressLine);
        $this->agregarNodo($doc, $addressLine, 'cbc:Line', $cliente['direccion'] ?? '');
        $country = $doc->createElement('cac:Country');
        $registrationAddress->appendChild($country);
        $this->agregarNodo($doc, $country, 'cbc:IdentificationCode', $cliente['pais'] ?? 'PE');

        // --- Totales de impuestos ---
        $taxTotal = $doc->createElement('cac:TaxTotal');
        $root->appendChild($taxTotal);
        $taxAmount = $this->agregarNodo($doc, $taxTotal, 'cbc:TaxAmount', number_format($comprobante['igv'] ?? 0, 2, '.', ''));
        $taxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

        if (($comprobante['total_opgravadas'] ?? 0) > 0) {
            $taxSubtotal = $doc->createElement('cac:TaxSubtotal');
            $taxTotal->appendChild($taxSubtotal);
            $taxableAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxableAmount', number_format($comprobante['total_opgravadas'] ?? 0, 2, '.', ''));
            $taxableAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $subTaxAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxAmount', number_format($comprobante['igv'] ?? 0, 2, '.', ''));
            $subTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $taxCategory = $doc->createElement('cac:TaxCategory');
            $taxSubtotal->appendChild($taxCategory);

            $taxCatID = $this->agregarNodo($doc, $taxCategory, 'cbc:ID', 'S');
            $taxCatID->setAttribute('schemeID', 'UN/ECE 5305');
            $taxCatID->setAttribute('schemeName', 'Tax Category Identifier');
            $taxCatID->setAttribute('schemeAgencyName', 'United Nations Economic Commission for Europe');

            $taxScheme = $doc->createElement('cac:TaxScheme');
            $taxCategory->appendChild($taxScheme);
            $idTax = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', '1000');
            $idTax->setAttribute('schemeID', 'UN/ECE 5153');
            $idTax->setAttribute('schemeAgencyID', '6');
            $this->agregarNodo($doc, $taxScheme, 'cbc:Name', 'IGV');
            $this->agregarNodo($doc, $taxScheme, 'cbc:TaxTypeCode', 'VAT');
        }

        if (($comprobante['total_opexoneradas'] ?? 0) > 0) {
            $taxSubtotal = $doc->createElement('cac:TaxSubtotal');
            $taxTotal->appendChild($taxSubtotal);
            $taxableAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxableAmount', number_format($comprobante['total_opexoneradas'] ?? 0, 2, '.', ''));
            $taxableAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $subTaxAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxAmount', '0.00');
            $subTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $taxCategory = $doc->createElement('cac:TaxCategory');
            $taxSubtotal->appendChild($taxCategory);
            $taxCatID = $this->agregarNodo($doc, $taxCategory, 'cbc:ID', 'E');
            $taxCatID->setAttribute('schemeID', 'UN/ECE 5305');
            $taxCatID->setAttribute('schemeName', 'Tax Category Identifier');
            $taxCatID->setAttribute('schemeAgencyName', 'United Nations Economic Commission for Europe');

            $taxScheme = $doc->createElement('cac:TaxScheme');
            $taxCategory->appendChild($taxScheme);
            $idTax = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', '9997');
            $idTax->setAttribute('schemeID', 'UN/ECE 5153');
            $idTax->setAttribute('schemeAgencyID', '6');
            $this->agregarNodo($doc, $taxScheme, 'cbc:Name', 'EXO');
            $this->agregarNodo($doc, $taxScheme, 'cbc:TaxTypeCode', 'VAT');
        }

        if (($comprobante['total_opinafectas'] ?? 0) > 0) {
            $taxSubtotal = $doc->createElement('cac:TaxSubtotal');
            $taxTotal->appendChild($taxSubtotal);
            $taxableAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxableAmount', number_format($comprobante['total_opinafectas'] ?? 0, 2, '.', ''));
            $taxableAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $subTaxAmount = $this->agregarNodo($doc, $taxSubtotal, 'cbc:TaxAmount', '0.00');
            $subTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $taxCategory = $doc->createElement('cac:TaxCategory');
            $taxSubtotal->appendChild($taxCategory);
            $taxCatID = $this->agregarNodo($doc, $taxCategory, 'cbc:ID', 'E');
            $taxCatID->setAttribute('schemeID', 'UN/ECE 5305');
            $taxCatID->setAttribute('schemeName', 'Tax Category Identifier');
            $taxCatID->setAttribute('schemeAgencyName', 'United Nations Economic Commission for Europe');

            $taxScheme = $doc->createElement('cac:TaxScheme');
            $taxCategory->appendChild($taxScheme);
            $idTax = $this->agregarNodo($doc, $taxScheme, 'cbc:ID', '9998');
            $idTax->setAttribute('schemeID', 'UN/ECE 5153');
            $idTax->setAttribute('schemeAgencyID', '6');
            $this->agregarNodo($doc, $taxScheme, 'cbc:Name', 'INA');
            $this->agregarNodo($doc, $taxScheme, 'cbc:TaxTypeCode', 'FRE');
        }

        // --- Totales monetarios ---
        $legalTotal = $doc->createElement('cac:LegalMonetaryTotal');
        $root->appendChild($legalTotal);
        $payable = $this->agregarNodo($doc, $legalTotal, 'cbc:PayableAmount', number_format($comprobante['total'] ?? 0, 2, '.', ''));
        $payable->setAttribute('currencyID', $comprobante['moneda'] ?? '');

        // --- Detalle de líneas ---
        foreach ($detalle as $item) {
            $creditNoteLine = $doc->createElement('cac:CreditNoteLine');
            $root->appendChild($creditNoteLine);
            $this->agregarNodo($doc, $creditNoteLine, 'cbc:ID', $item['item'] ?? '');

            $quantity = $this->agregarNodo($doc, $creditNoteLine, 'cbc:CreditedQuantity', number_format($item['cantidad'] ?? 0, 2, '.', ''));
            $quantity->setAttribute('unitCode', $item['unidad'] ?? '');
            $quantity->setAttribute('unitCodeListID', 'UN/ECE rec 20');
            $quantity->setAttribute('unitCodeListAgencyName', 'United Nations Economic Commission for Europe');

            $lineExtAmount = $this->agregarNodo($doc, $creditNoteLine, 'cbc:LineExtensionAmount', number_format($item['valor_total'] ?? 0, 2, '.', ''));
            $lineExtAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $pricingReference = $doc->createElement('cac:PricingReference');
            $creditNoteLine->appendChild($pricingReference);
            $altPrice = $doc->createElement('cac:AlternativeConditionPrice');
            $pricingReference->appendChild($altPrice);
            $priceAmount = $this->agregarNodo($doc, $altPrice, 'cbc:PriceAmount', number_format($item['precio_unitario'] ?? 0, 2, '.', ''));
            $priceAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $priceType = $this->agregarNodo($doc, $altPrice, 'cbc:PriceTypeCode', $item['tipo_precio'] ?? '');
            $priceType->setAttribute('listName', 'Tipo de Precio');
            $priceType->setAttribute('listAgencyName', 'PE:SUNAT');
            $priceType->setAttribute('listURI', 'urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo16');

            $itemTaxTotal = $doc->createElement('cac:TaxTotal');
            $creditNoteLine->appendChild($itemTaxTotal);
            $itemTaxAmount = $this->agregarNodo($doc, $itemTaxTotal, 'cbc:TaxAmount', number_format($item['igv'] ?? 0, 2, '.', ''));
            $itemTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $itemTaxSubtotal = $doc->createElement('cac:TaxSubtotal');
            $itemTaxTotal->appendChild($itemTaxSubtotal);
            $itemTaxable = $this->agregarNodo($doc, $itemTaxSubtotal, 'cbc:TaxableAmount', number_format($item['valor_total'] ?? 0, 2, '.', ''));
            $itemTaxable->setAttribute('currencyID', $comprobante['moneda'] ?? '');
            $itemSubTaxAmount = $this->agregarNodo($doc, $itemTaxSubtotal, 'cbc:TaxAmount', number_format($item['igv'] ?? 0, 2, '.', ''));
            $itemSubTaxAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');

            $itemTaxCategory = $doc->createElement('cac:TaxCategory');
            $itemTaxSubtotal->appendChild($itemTaxCategory);

            $taxCatID = $this->agregarNodo($doc, $itemTaxCategory, 'cbc:ID', 'S');
            $taxCatID->setAttribute('schemeID', 'UN/ECE 5305');
            $taxCatID->setAttribute('schemeName', 'Tax Category Identifier');
            $taxCatID->setAttribute('schemeAgencyName', 'United Nations Economic Commission for Europe');

            $this->agregarNodo($doc, $itemTaxCategory, 'cbc:Percent', $item['porcentaje_igv'] ?? '');
            $this->agregarNodo($doc, $itemTaxCategory, 'cbc:TaxExemptionReasonCode', $item['codigo_afectacion_alt'] ?? '');

            $itemTaxScheme = $doc->createElement('cac:TaxScheme');
            $itemTaxCategory->appendChild($itemTaxScheme);
            $idTax = $this->agregarNodo($doc, $itemTaxScheme, 'cbc:ID', $item['codigo_afectacion'] ?? '');
            $idTax->setAttribute('schemeID', 'UN/ECE 5153');
            $idTax->setAttribute('schemeAgencyID', '6');
            $this->agregarNodo($doc, $itemTaxScheme, 'cbc:Name', $item['nombre_afectacion'] ?? '');
            $this->agregarNodo($doc, $itemTaxScheme, 'cbc:TaxTypeCode', $item['tipo_afectacion'] ?? '');

            $itemNode = $doc->createElement('cac:Item');
            $creditNoteLine->appendChild($itemNode);
            $this->agregarNodo($doc, $itemNode, 'cbc:Description', $item['descripcion'] ?? '');
            $sellersItem = $doc->createElement('cac:SellersItemIdentification');
            $itemNode->appendChild($sellersItem);
            $this->agregarNodo($doc, $sellersItem, 'cbc:ID', $item['codigo'] ?? '');

            $price = $doc->createElement('cac:Price');
            $creditNoteLine->appendChild($price);
            $priceAmount = $this->agregarNodo($doc, $price, 'cbc:PriceAmount', number_format($item['valor_unitario'] ?? 0, 2, '.', ''));
            $priceAmount->setAttribute('currencyID', $comprobante['moneda'] ?? '');
        }

        $doc->standalone = false;
        $doc->save($nombrexml . '.XML');
    }

    // Nota de débito - UBL DebitNote
    // 🔥 FIX: también se resuelve $numDocCliente para el nodo del cliente
    function CrearXMLNotaDebito($nombrexml, $emisor, $cliente, $comprobante, $detalle)
    {
        $numDocCliente = $cliente['nrodoc'] ?? $cliente['ruc'] ?? '';

        $doc = new DOMDocument();
        $doc->formatOutput = FALSE;
        $doc->preserveWhiteSpace = TRUE;
        $doc->encoding = 'utf-8';    

        $xml = '<?xml version="1.0" encoding="UTF-8"?>
        <DebitNote xmlns="urn:oasis:names:specification:ubl:schema:xsd:DebitNote-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2">
          <ext:UBLExtensions>
             <ext:UBLExtension>
                <ext:ExtensionContent />
             </ext:UBLExtension>
          </ext:UBLExtensions>
          <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
          <cbc:CustomizationID>2.0</cbc:CustomizationID>
          <cbc:ID>'.($comprobante['serie'] ?? '').'-'.($comprobante['correlativo'] ?? '').'</cbc:ID>
          <cbc:IssueDate>'.($comprobante['fecha_emision'] ?? '').'</cbc:IssueDate>
          <cbc:IssueTime>00:00:03</cbc:IssueTime>
          <cbc:Note languageLocaleID="1000"><![CDATA['.($comprobante['total_texto'] ?? '').']]></cbc:Note>
          <cbc:DocumentCurrencyCode>'.($comprobante['moneda'] ?? '').'</cbc:DocumentCurrencyCode>
          <cac:DiscrepancyResponse>
             <cbc:ReferenceID>'.($comprobante['serie_ref'] ?? '').'-'.($comprobante['correlativo_ref'] ?? '').'</cbc:ReferenceID>
             <cbc:ResponseCode>'.($comprobante['codmotivo'] ?? '').'</cbc:ResponseCode>
             <cbc:Description>'.($comprobante['descripcion'] ?? '').'</cbc:Description>
          </cac:DiscrepancyResponse>
          <cac:BillingReference>
             <cac:InvoiceDocumentReference>
                <cbc:ID>'.($comprobante['serie_ref'] ?? '').'-'.($comprobante['correlativo_ref'] ?? '').'</cbc:ID>
                <cbc:DocumentTypeCode>'.($comprobante['tipodoc_ref'] ?? '').'</cbc:DocumentTypeCode>
             </cac:InvoiceDocumentReference>
          </cac:BillingReference>
          <cac:Signature>
             <cbc:ID>'.($emisor['ruc'] ?? '').'</cbc:ID>
             <cbc:Note><![CDATA['.($emisor['nombre_comercial'] ?? '').']]></cbc:Note>
             <cac:SignatoryParty>
                <cac:PartyIdentification>
                   <cbc:ID>'.($emisor['ruc'] ?? '').'</cbc:ID>
                </cac:PartyIdentification>
                <cac:PartyName>
                   <cbc:Name><![CDATA['.($emisor['razon_social'] ?? '').']]></cbc:Name>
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
                   <cbc:ID schemeID="'.($emisor['tipodoc'] ?? '').'">'.($emisor['ruc'] ?? '').'</cbc:ID>
                </cac:PartyIdentification>
                <cac:PartyName>
                   <cbc:Name><![CDATA['.($emisor['nombre_comercial'] ?? '').']]></cbc:Name>
                </cac:PartyName>
                <cac:PartyLegalEntity>
                   <cbc:RegistrationName><![CDATA['.($emisor['razon_social'] ?? '').']]></cbc:RegistrationName>
                   <cac:RegistrationAddress>
                      <cbc:ID>'.($emisor['ubigeo'] ?? '').'</cbc:ID>
                      <cbc:AddressTypeCode>0000</cbc:AddressTypeCode>
                      <cbc:CitySubdivisionName>NONE</cbc:CitySubdivisionName>
                      <cbc:CityName>'.($emisor['provincia'] ?? '').'</cbc:CityName>
                      <cbc:CountrySubentity>'.($emisor['departamento'] ?? '').'</cbc:CountrySubentity>
                      <cbc:District>'.($emisor['distrito'] ?? '').'</cbc:District>
                      <cac:AddressLine>
                         <cbc:Line><![CDATA['.($emisor['direccion'] ?? '').']]></cbc:Line>
                      </cac:AddressLine>
                      <cac:Country>
                         <cbc:IdentificationCode>'.($emisor['pais'] ?? '').'</cbc:IdentificationCode>
                      </cac:Country>
                   </cac:RegistrationAddress>
                </cac:PartyLegalEntity>
             </cac:Party>
          </cac:AccountingSupplierParty>
          <cac:AccountingCustomerParty>
             <cac:Party>
                <cac:PartyIdentification>
                   <cbc:ID schemeID="'.($cliente['tipodoc'] ?? '').'">'.$numDocCliente.'</cbc:ID>
                </cac:PartyIdentification>
                <cac:PartyLegalEntity>
                   <cbc:RegistrationName><![CDATA['.($cliente['razon_social'] ?? '').']]></cbc:RegistrationName>
                   <cac:RegistrationAddress>
                      <cac:AddressLine>
                         <cbc:Line><![CDATA['.($cliente['direccion'] ?? '').']]></cbc:Line>
                      </cac:AddressLine>
                      <cac:Country>
                         <cbc:IdentificationCode>'.($cliente['pais'] ?? '').'</cbc:IdentificationCode>
                      </cac:Country>
                   </cac:RegistrationAddress>
                </cac:PartyLegalEntity>
             </cac:Party>
          </cac:AccountingCustomerParty>
          <cac:TaxTotal>
             <cbc:TaxAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($comprobante['igv'] ?? 0).'</cbc:TaxAmount>
             <cac:TaxSubtotal>
                <cbc:TaxableAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($comprobante['total_opgravadas'] ?? 0).'</cbc:TaxableAmount>
                <cbc:TaxAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($comprobante['igv'] ?? 0).'</cbc:TaxAmount>
                <cac:TaxCategory>
                   <cac:TaxScheme>
                      <cbc:ID>1000</cbc:ID>
                      <cbc:Name>IGV</cbc:Name>
                      <cbc:TaxTypeCode>VAT</cbc:TaxTypeCode>
                   </cac:TaxScheme>
                </cac:TaxCategory>
             </cac:TaxSubtotal>
          </cac:TaxTotal>
          <cac:RequestedMonetaryTotal>
             <cbc:PayableAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($comprobante['total'] ?? 0).'</cbc:PayableAmount>
          </cac:RequestedMonetaryTotal>';
          
          foreach($detalle as $k=>$v){
             $xml.='<cac:DebitNoteLine>
                <cbc:ID>'.($v['item'] ?? '').'</cbc:ID>
                <cbc:DebitedQuantity unitCode="'.($v['unidad'] ?? '').'">'.($v['cantidad'] ?? 0).'</cbc:DebitedQuantity>
                <cbc:LineExtensionAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($v['valor_total'] ?? 0).'</cbc:LineExtensionAmount>
                <cac:PricingReference>
                   <cac:AlternativeConditionPrice>
                      <cbc:PriceAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($v['precio_unitario'] ?? 0).'</cbc:PriceAmount>
                      <cbc:PriceTypeCode>'.($v['tipo_precio'] ?? '').'</cbc:PriceTypeCode>
                   </cac:AlternativeConditionPrice>
                </cac:PricingReference>
                <cac:TaxTotal>
                   <cbc:TaxAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($v['igv'] ?? 0).'</cbc:TaxAmount>
                   <cac:TaxSubtotal>
                      <cbc:TaxableAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($v['valor_total'] ?? 0).'</cbc:TaxableAmount>
                      <cbc:TaxAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($v['igv'] ?? 0).'</cbc:TaxAmount>
                      <cac:TaxCategory>
                         <cbc:Percent>'.($v['porcentaje_igv'] ?? '').'</cbc:Percent>
                         <cbc:TaxExemptionReasonCode>10</cbc:TaxExemptionReasonCode>
                         <cac:TaxScheme>
                            <cbc:ID>'.($v['codigo_afectacion'] ?? '').'</cbc:ID>
                            <cbc:Name>'.($v['nombre_afectacion'] ?? '').'</cbc:Name>
                            <cbc:TaxTypeCode>'.($v['tipo_afectacion'] ?? '').'</cbc:TaxTypeCode>
                         </cac:TaxScheme>
                      </cac:TaxCategory>
                   </cac:TaxSubtotal>
                </cac:TaxTotal>
                <cac:Item>
                   <cbc:Description><![CDATA['.($v['descripcion'] ?? '').']]></cbc:Description>
                   <cac:SellersItemIdentification>
                      <cbc:ID>'.($v['codigo'] ?? '').'</cbc:ID>
                   </cac:SellersItemIdentification>
                </cac:Item>
                <cac:Price>
                   <cbc:PriceAmount currencyID="'.($comprobante['moneda'] ?? '').'">'.($v['valor_unitario'] ?? 0).'</cbc:PriceAmount>
                </cac:Price>
             </cac:DebitNoteLine>';
          }
 
          $xml.='</DebitNote>';
 
          $doc->loadXML($xml);
          $doc->save($nombrexml.'.XML'); 
    }

    // Resumen diario - UBL SummaryDocuments
    function CrearXMLResumenDocumentos($emisor, $cabecera, $detalle, $nombrexml)
    {
         $doc = new DOMDocument();
         $doc->formatOutput = FALSE;
         $doc->preserveWhiteSpace = TRUE;
         $doc->encoding = 'utf-8';   
   
         $xml = '<?xml version="1.0" encoding="UTF-8"?>
            <SummaryDocuments xmlns="urn:sunat:names:specification:ubl:peru:schema:xsd:SummaryDocuments-1" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2" xmlns:sac="urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1" xmlns:qdt="urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2" xmlns:udt="urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2">
           <ext:UBLExtensions>
               <ext:UBLExtension>
                   <ext:ExtensionContent />
               </ext:UBLExtension>
           </ext:UBLExtensions>
           <cbc:UBLVersionID>2.0</cbc:UBLVersionID>
           <cbc:CustomizationID>1.1</cbc:CustomizationID>
           <cbc:ID>'.($cabecera['tipodoc'] ?? '').'-'.($cabecera['serie'] ?? '').'-'.($cabecera['correlativo'] ?? '').'</cbc:ID>
           <cbc:ReferenceDate>'.($cabecera['fecha_emision'] ?? '').'</cbc:ReferenceDate>
           <cbc:IssueDate>'.($cabecera['fecha_envio'] ?? '').'</cbc:IssueDate>
           <cac:Signature>
               <cbc:ID>'.($cabecera['tipodoc'] ?? '').'-'.($cabecera['serie'] ?? '').'-'.($cabecera['correlativo'] ?? '').'</cbc:ID>
               <cac:SignatoryParty>
                   <cac:PartyIdentification>
                       <cbc:ID>'.($emisor['ruc'] ?? '').'</cbc:ID>
                   </cac:PartyIdentification>
                   <cac:PartyName>
                       <cbc:Name><![CDATA['.($emisor['razon_social'] ?? '').']]></cbc:Name>
                   </cac:PartyName>
               </cac:SignatoryParty>
               <cac:DigitalSignatureAttachment>
                   <cac:ExternalReference>
                       <cbc:URI>'.($cabecera['tipodoc'] ?? '').'-'.($cabecera['serie'] ?? '').'-'.($cabecera['correlativo'] ?? '').'</cbc:URI>
                   </cac:ExternalReference>
               </cac:DigitalSignatureAttachment>
           </cac:Signature>
           <cac:AccountingSupplierParty>
               <cbc:CustomerAssignedAccountID>'.($emisor['ruc'] ?? '').'</cbc:CustomerAssignedAccountID>
               <cbc:AdditionalAccountID>'.($emisor['tipodoc'] ?? '').'</cbc:AdditionalAccountID>
               <cac:Party>
                   <cac:PartyLegalEntity>
                       <cbc:RegistrationName><![CDATA['.($emisor['razon_social'] ?? '').']]></cbc:RegistrationName>
                   </cac:PartyLegalEntity>
               </cac:Party>
           </cac:AccountingSupplierParty>';
   
           foreach ($detalle as $k => $v) {
              $xml.='<sac:SummaryDocumentsLine>
                  <cbc:LineID>'.($v['item'] ?? '').'</cbc:LineID>
                  <cbc:DocumentTypeCode>'.($v['tipodoc'] ?? '').'</cbc:DocumentTypeCode>
                  <cbc:ID>'.($v['serie'] ?? '').'-'.($v['correlativo'] ?? '').'</cbc:ID>
                  <cac:Status>
                     <cbc:ConditionCode>'.($v['condicion'] ?? '').'</cbc:ConditionCode>
                  </cac:Status>                
                  <sac:TotalAmount currencyID="'.($v['moneda'] ?? '').'">'.($v['importe_total'] ?? 0).'</sac:TotalAmount><sac:BillingPayment>
                            <cbc:PaidAmount currencyID="'.($v['moneda'] ?? '').'">'.($v['valor_total'] ?? 0).'</cbc:PaidAmount>
                            <cbc:InstructionID>'.($v['tipo_total'] ?? '').'</cbc:InstructionID>
                        </sac:BillingPayment><cac:TaxTotal>
                      <cbc:TaxAmount currencyID="'.($v['moneda'] ?? '').'">'.($v['igv_total'] ?? 0).'</cbc:TaxAmount>';
                      
                      if(($v['codigo_afectacion'] ?? '')!='1000'){
                      $xml.='<cac:TaxSubtotal>
                          <cbc:TaxAmount currencyID="'.($v['moneda'] ?? '').'">'.($v['igv_total'] ?? 0).'</cbc:TaxAmount>
                          <cac:TaxCategory>
                              <cac:TaxScheme>
                                  <cbc:ID>'.($v['codigo_afectacion'] ?? '').'</cbc:ID>
                                  <cbc:Name>'.($v['nombre_afectacion'] ?? '').'</cbc:Name>
                                  <cbc:TaxTypeCode>'.($v['tipo_afectacion'] ?? '').'</cbc:TaxTypeCode>
                              </cac:TaxScheme>
                          </cac:TaxCategory>
                      </cac:TaxSubtotal>';
                     }
   
                      $xml.='<cac:TaxSubtotal>
                          <cbc:TaxAmount currencyID="'.($v['moneda'] ?? '').'">'.($v['igv_total'] ?? 0).'</cbc:TaxAmount>
                          <cac:TaxCategory>
                              <cac:TaxScheme>
                                  <cbc:ID>1000</cbc:ID>
                                  <cbc:Name>IGV</cbc:Name>
                                  <cbc:TaxTypeCode>VAT</cbc:TaxTypeCode>
                              </cac:TaxScheme>
                          </cac:TaxCategory>
                      </cac:TaxSubtotal>';
   
                  $xml.='</cac:TaxTotal>
              </sac:SummaryDocumentsLine>';
           }
           
         $xml.='</SummaryDocuments>';
   
         $doc->loadXML($xml);
         $doc->save($nombrexml.'.XML'); 
    }

    // Bajas - UBL VoidedDocuments
    function CrearXmlBajaDocumentos($emisor, $cabecera, $detalle, $nombrexml)
    {
         $doc = new DOMDocument();
         $doc->formatOutput = FALSE;
         $doc->preserveWhiteSpace = TRUE;
         $doc->encoding = 'utf-8';   
   
         $xml = '<?xml version="1.0" encoding="UTF-8"?>
         <VoidedDocuments xmlns="urn:sunat:names:specification:ubl:peru:schema:xsd:VoidedDocuments-1" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2" xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2" xmlns:sac="urn:sunat:names:specification:ubl:peru:schema:xsd:SunatAggregateComponents-1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
           <ext:UBLExtensions>
               <ext:UBLExtension>
                   <ext:ExtensionContent />
               </ext:UBLExtension>
           </ext:UBLExtensions>
           <cbc:UBLVersionID>2.0</cbc:UBLVersionID>
           <cbc:CustomizationID>1.0</cbc:CustomizationID>
           <cbc:ID>'.($cabecera['tipodoc'] ?? '').'-'.($cabecera['serie'] ?? '').'-'.($cabecera['correlativo'] ?? '').'</cbc:ID>
           <cbc:ReferenceDate>'.($cabecera['fecha_emision'] ?? '').'</cbc:ReferenceDate>
           <cbc:IssueDate>'.($cabecera['fecha_envio'] ?? '').'</cbc:IssueDate>
           <cac:Signature>
               <cbc:ID>'.($cabecera['tipodoc'] ?? '').'-'.($cabecera['serie'] ?? '').'-'.($cabecera['correlativo'] ?? '').'</cbc:ID>
               <cac:SignatoryParty>
                   <cac:PartyIdentification>
                       <cbc:ID>'.($emisor['ruc'] ?? '').'</cbc:ID>
                   </cac:PartyIdentification>
                   <cac:PartyName>
                       <cbc:Name><![CDATA['.($emisor['razon_social'] ?? '').']]></cbc:Name>
                   </cac:PartyName>
               </cac:SignatoryParty>
               <cac:DigitalSignatureAttachment>
                   <cac:ExternalReference>
                       <cbc:URI>'.($cabecera['tipodoc'] ?? '').'-'.($cabecera['serie'] ?? '').'-'.($cabecera['correlativo'] ?? '').'</cbc:URI>
                   </cac:ExternalReference>
               </cac:DigitalSignatureAttachment>
           </cac:Signature>
           <cac:AccountingSupplierParty>
               <cbc:CustomerAssignedAccountID>'.($emisor['ruc'] ?? '').'</cbc:CustomerAssignedAccountID>
               <cbc:AdditionalAccountID>'.($emisor['tipodoc'] ?? '').'</cbc:AdditionalAccountID>
               <cac:Party>
                   <cac:PartyLegalEntity>
                       <cbc:RegistrationName><![CDATA['.($emisor['razon_social'] ?? '').']]></cbc:RegistrationName>
                   </cac:PartyLegalEntity>
               </cac:Party>
           </cac:AccountingSupplierParty>';
   
           foreach ($detalle as $k => $v) {
              $xml.='<sac:VoidedDocumentsLine>
                  <cbc:LineID>'.($v['item'] ?? '').'</cbc:LineID>
                  <cbc:DocumentTypeCode>'.($v['tipodoc'] ?? '').'</cbc:DocumentTypeCode>
                  <sac:DocumentSerialID>'.($v['serie'] ?? '').'</sac:DocumentSerialID>
                  <sac:DocumentNumberID>'.($v['correlativo'] ?? '').'</sac:DocumentNumberID>
                  <sac:VoidReasonDescription><![CDATA['.($v['motivo'] ?? '').']]></sac:VoidReasonDescription>
              </sac:VoidedDocumentsLine>';
           }
           
         $xml.='</VoidedDocuments>';
   
         $doc->loadXML($xml);
         $doc->save($nombrexml.'.XML'); 
    }

    public function CrearXMLGuiaRemision($rutaCompletaSinExt, $emisor, $datosGuia, $detalle)
    {
        $eol = "\r\n";
        $xml = '<?xml version="1.0" encoding="ISO-8859-1" standalone="no"?>' . $eol;
        $xml .= '<DespatchAdvice xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"';
        $xml .= ' xmlns:xsd="http://www.w3.org/2001/XMLSchema"';
        $xml .= ' xmlns:ds="http://www.w3.org/2000/09/xmldsig#"';
        $xml .= ' xmlns:qdt="urn:oasis:names:specification:ubl:schema:xsd:QualifiedDatatypes-2"';
        $xml .= ' xmlns:ext="urn:oasis:names:specification:ubl:schema:xsd:CommonExtensionComponents-2"';
        $xml .= ' xmlns:udt="urn:un:unece:uncefact:data:specification:UnqualifiedDataTypesSchemaModule:2"';
        $xml .= ' xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"';
        $xml .= ' xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"';
        $xml .= ' xmlns="urn:oasis:names:specification:ubl:schema:xsd:DespatchAdvice-2">' . $eol;

        // --- Extensiones ---
        $xml .= '  <ext:UBLExtensions>' . $eol;
        $xml .= '    <ext:UBLExtension>' . $eol;
        $xml .= '      <ext:ExtensionContent>' . $eol;
        $xml .= '      </ext:ExtensionContent>' . $eol;
        $xml .= '    </ext:UBLExtension>' . $eol;
        $xml .= '  </ext:UBLExtensions>' . $eol;

        // --- Datos básicos ---
        $xml .= '  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>' . $eol;
        $xml .= '  <cbc:CustomizationID>2.0</cbc:CustomizationID>' . $eol;
        $id = ($datosGuia['serie'] ?? '') . '-' . str_pad($datosGuia['correlativo'] ?? '', 8, '0', STR_PAD_LEFT);
        $xml .= '  <cbc:ID>' . $id . '</cbc:ID>' . $eol;
        $xml .= '  <cbc:IssueDate>' . ($datosGuia['fecha_emision'] ?? '') . '</cbc:IssueDate>' . $eol;
        
        try {
            $timezone = new DateTimeZone('America/Lima');
            $now = new DateTime('now', $timezone);
            $horaActual = $now->format('H:i:s');
        } catch (Exception $e) {
            $horaActual = date('H:i:s');
        }
        $horaEmision = !empty($datosGuia['hora_emision']) ? $datosGuia['hora_emision'] : $horaActual;
        $xml .= '  <cbc:IssueTime>' . $horaEmision . '</cbc:IssueTime>' . $eol;

        $xml .= '  <cbc:DespatchAdviceTypeCode>09</cbc:DespatchAdviceTypeCode>' . $eol;
        $observacion = $datosGuia['observaciones'] ?? 'NOTA GUIA DE REMISION REMITENTE';
        $xml .= '  <cbc:Note><![CDATA[' . $observacion . ']]></cbc:Note>' . $eol;

        // --- Firma ---
        $xml .= '  <cac:Signature>' . $eol;
        $xml .= '    <cbc:ID>IDSignSP</cbc:ID>' . $eol;
        $xml .= '    <cbc:Note>' . ($emisor['contacto'] ?? 'Elaborado por Sistema Facturacion') . '</cbc:Note>' . $eol;
        $xml .= '    <cac:SignatoryParty>' . $eol;
        $xml .= '      <cac:PartyIdentification>' . $eol;
        $xml .= '        <cbc:ID>' . ($emisor['ruc'] ?? '') . '</cbc:ID>' . $eol;
        $xml .= '      </cac:PartyIdentification>' . $eol;
        $xml .= '      <cac:PartyName>' . $eol;
        $xml .= '        <cbc:Name><![CDATA[' . ($emisor['razon_social'] ?? '') . ']]></cbc:Name>' . $eol;
        $xml .= '      </cac:PartyName>' . $eol;
        $xml .= '    </cac:SignatoryParty>' . $eol;
        $xml .= '    <cac:DigitalSignatureAttachment>' . $eol;
        $xml .= '      <cac:ExternalReference>' . $eol;
        $xml .= '        <cbc:URI>#SignatureSP</cbc:URI>' . $eol;
        $xml .= '      </cac:ExternalReference>' . $eol;
        $xml .= '    </cac:DigitalSignatureAttachment>' . $eol;
        $xml .= '  </cac:Signature>' . $eol;

        // --- Remitente ---
        $xml .= '  <cac:DespatchSupplierParty>' . $eol;
        $xml .= '    <cac:Party>' . $eol;
        $xml .= '      <cac:PartyIdentification>' . $eol;
        $xml .= '        <cbc:ID schemeID="' . ($datosGuia['tipo_documento_emisor'] ?? '6') . '">' . ($emisor['ruc'] ?? '') . '</cbc:ID>' . $eol;
        $xml .= '      </cac:PartyIdentification>' . $eol;
        $xml .= '      <cac:PartyLegalEntity>' . $eol;
        $xml .= '        <cbc:RegistrationName><![CDATA[' . ($emisor['razon_social'] ?? '') . ']]></cbc:RegistrationName>' . $eol;
        $xml .= '      </cac:PartyLegalEntity>' . $eol;
        $xml .= '    </cac:Party>' . $eol;
        $xml .= '  </cac:DespatchSupplierParty>' . $eol;

        // --- Destinatario ---
        $xml .= '  <cac:DeliveryCustomerParty>' . $eol;
        $xml .= '    <cac:Party>' . $eol;
        $xml .= '      <cac:PartyIdentification>' . $eol;
        $xml .= '        <cbc:ID schemeID="' . ($datosGuia['tipodoc_destinatario'] ?? '') . '">' . ($datosGuia['ruc_destinatario'] ?? '') . '</cbc:ID>' . $eol;
        $xml .= '      </cac:PartyIdentification>' . $eol;
        $xml .= '      <cac:PartyLegalEntity>' . $eol;
        $xml .= '        <cbc:RegistrationName><![CDATA[' . ($datosGuia['razon_social_destinatario'] ?? '') . ']]></cbc:RegistrationName>' . $eol;
        $xml .= '      </cac:PartyLegalEntity>' . $eol;
        $xml .= '    </cac:Party>' . $eol;
        $xml .= '  </cac:DeliveryCustomerParty>' . $eol;

        // --- Proveedor (opcional) ---
        if (!empty($datosGuia['proveedor_ruc'] ?? '') && !empty($datosGuia['proveedor_razon_social'] ?? '')) {
            $xml .= '  <cac:SellerSupplierParty>' . $eol;
            $xml .= '    <cbc:CustomerAssignedAccountID schemeID="' . ($datosGuia['proveedor_tipodoc'] ?? '6') . '">' . $datosGuia['proveedor_ruc'] . '</cbc:CustomerAssignedAccountID>' . $eol;
            $xml .= '    <cac:Party>' . $eol;
            $xml .= '      <cac:PartyLegalEntity>' . $eol;
            $xml .= '        <cbc:RegistrationName><![CDATA[' . $datosGuia['proveedor_razon_social'] . ']]></cbc:RegistrationName>' . $eol;
            $xml .= '      </cac:PartyLegalEntity>' . $eol;
            $xml .= '    </cac:Party>' . $eol;
            $xml .= '  </cac:SellerSupplierParty>' . $eol;
        }

        // --- Shipment ---
        $xml .= '  <cac:Shipment>' . $eol;
        $xml .= '    <cbc:ID>' . ($datosGuia['identificador_gr'] ?? '1') . '</cbc:ID>' . $eol;
        $xml .= '    <cbc:HandlingCode>' . ($datosGuia['codmotivo'] ?? '') . '</cbc:HandlingCode>' . $eol;

        if (!empty($datosGuia['descripcion_motivo'] ?? '')) {
            $xml .= '    <cbc:HandlingInstructions>' . $datosGuia['descripcion_motivo'] . '</cbc:HandlingInstructions>' . $eol;
            if (in_array($datosGuia['codmotivo'], ['08', '09', '19'])) {
                $xml .= '    <cbc:Information>' . $datosGuia['descripcion_motivo'] . '</cbc:Information>' . $eol;
            }
        }

        $peso_valor = ($datosGuia['peso_total'] ?? 0) == intval($datosGuia['peso_total'] ?? 0) ? intval($datosGuia['peso_total'] ?? 0) : number_format($datosGuia['peso_total'] ?? 0, 3, '.', '');
        $xml .= '    <cbc:GrossWeightMeasure unitCode="' . ($datosGuia['unidad_peso'] ?? '') . '">' . $peso_valor . '</cbc:GrossWeightMeasure>' . $eol;

        if (!empty($datosGuia['num_bultos'] ?? '')) {
            $xml .= '    <cbc:TotalTransportHandlingUnitQuantity>' . $datosGuia['num_bultos'] . '</cbc:TotalTransportHandlingUnitQuantity>' . $eol;
        }

        $split_indicator = isset($datosGuia['split_consignment_indicator']) ? ($datosGuia['split_consignment_indicator'] ? '1' : '0') : '0';
        $xml .= '    <cbc:SplitConsignmentIndicator>' . $split_indicator . '</cbc:SplitConsignmentIndicator>' . $eol;

        if (!empty($datosGuia['nota_transbordo'] ?? '')) {
            $xml .= '    <cbc:Note>' . $datosGuia['nota_transbordo'] . '</cbc:Note>' . $eol;
        }
        if (!empty($datosGuia['nota_vehiculo_m1l'] ?? '')) {
            $xml .= '    <cbc:Note>' . $datosGuia['nota_vehiculo_m1l'] . '</cbc:Note>' . $eol;
        }

        // --- ShipmentStage ---
        $xml .= '    <cac:ShipmentStage>' . $eol;
        $xml .= '      <cbc:ID>1</cbc:ID>' . $eol;

        $modalidad = $datosGuia['modalidad_transporte'] ?? '01';
        $xml .= '      <cbc:TransportModeCode listName="Modalidad de traslado" listAgencyName="PE:SUNAT" listURI="urn:pe:gob:sunat:cpe:see:gem:catalogos:catalogo18">' . $modalidad . '</cbc:TransportModeCode>' . $eol;

        $xml .= '      <cac:TransitPeriod>' . $eol;
        $xml .= '        <cbc:StartDate>' . ($datosGuia['fecha_traslado'] ?? '') . '</cbc:StartDate>' . $eol;
        $xml .= '      </cac:TransitPeriod>' . $eol;

        if (!empty($datosGuia['transportista_ruc'] ?? '') && !empty($datosGuia['transportista_razon_social'] ?? '')) {
            $xml .= '      <cac:CarrierParty>' . $eol;
            $xml .= '        <cac:PartyIdentification>' . $eol;
            $xml .= '          <cbc:ID schemeID="6">' . $datosGuia['transportista_ruc'] . '</cbc:ID>' . $eol;
            $xml .= '        </cac:PartyIdentification>' . $eol;
            $xml .= '        <cac:PartyLegalEntity>' . $eol;
            $xml .= '          <cbc:RegistrationName><![CDATA[' . $datosGuia['transportista_razon_social'] . ']]></cbc:RegistrationName>' . $eol;
            $xml .= '        </cac:PartyLegalEntity>' . $eol;
            $xml .= '      </cac:CarrierParty>' . $eol;
        }

        if (!empty($datosGuia['vehiculo_placa'] ?? '')) {
            $xml .= '      <cac:TransportMeans>' . $eol;
            $xml .= '        <cac:RoadTransport>' . $eol;
            $xml .= '          <cbc:LicensePlateID>' . $datosGuia['vehiculo_placa'] . '</cbc:LicensePlateID>' . $eol;
            $xml .= '        </cac:RoadTransport>' . $eol;
            $xml .= '      </cac:TransportMeans>' . $eol;
        }

        if (!empty($datosGuia['conductor_nro_doc'] ?? '')) {
            $xml .= '      <cac:DriverPerson>' . $eol;
            $xml .= '        <cbc:ID schemeID="' . ($datosGuia['conductor_tipo_doc'] ?? '1') . '">' . $datosGuia['conductor_nro_doc'] . '</cbc:ID>' . $eol;

            $nombreCompleto = $datosGuia['conductor_nombre'] ?? '';
            if (!empty($nombreCompleto)) {
                $partes = explode(' ', $nombreCompleto, 2);
                $primerNombre = $partes[0] ?? '';
                $apellidos = $partes[1] ?? '';
                $xml .= '        <cbc:FirstName><![CDATA[' . $primerNombre . ']]></cbc:FirstName>' . $eol;
                if (!empty($apellidos)) {
                    $xml .= '        <cbc:FamilyName><![CDATA[' . $apellidos . ']]></cbc:FamilyName>' . $eol;
                }
            }

            $xml .= '        <cbc:JobTitle>Principal</cbc:JobTitle>' . $eol;

            if (!empty($datosGuia['conductor_licencia'] ?? '')) {
                $xml .= '        <cac:IdentityDocumentReference>' . $eol;
                $xml .= '          <cbc:ID>' . $datosGuia['conductor_licencia'] . '</cbc:ID>' . $eol;
                $xml .= '        </cac:IdentityDocumentReference>' . $eol;
            }

            $xml .= '      </cac:DriverPerson>' . $eol;
        }

        if ($modalidad == '01') {
            $fechaEvento = $datosGuia['fecha_entrega'] ?? $datosGuia['fecha_traslado'] ?? date('Y-m-d');
            $xml .= '      <cac:LoadingTransportEvent>' . $eol;
            $xml .= '        <cbc:OccurrenceDate>' . $fechaEvento . '</cbc:OccurrenceDate>' . $eol;
            $xml .= '      </cac:LoadingTransportEvent>' . $eol;
        }

        $xml .= '    </cac:ShipmentStage>' . $eol;

        // --- Delivery ---
        $xml .= '    <cac:Delivery>' . $eol;
        if (!empty($datosGuia['ubigeo_llegada'] ?? '') && !empty($datosGuia['direccion_llegada'] ?? '')) {
            $xml .= '      <cac:DeliveryAddress>' . $eol;
            $xml .= '        <cbc:ID>' . $datosGuia['ubigeo_llegada'] . '</cbc:ID>' . $eol;
            $xml .= '        <cac:AddressLine>' . $eol;
            $xml .= '          <cbc:Line><![CDATA[' . $datosGuia['direccion_llegada'] . ']]></cbc:Line>' . $eol;
            $xml .= '        </cac:AddressLine>' . $eol;
            $xml .= '      </cac:DeliveryAddress>' . $eol;
        }
        if (!empty($datosGuia['ubigeo_partida'] ?? '') && !empty($datosGuia['direccion_partida'] ?? '')) {
            $xml .= '      <cac:Despatch>' . $eol;
            $xml .= '        <cac:DespatchAddress>' . $eol;
            $xml .= '          <cbc:ID>' . $datosGuia['ubigeo_partida'] . '</cbc:ID>' . $eol;
            $xml .= '          <cac:AddressLine>' . $eol;
            $xml .= '            <cbc:Line><![CDATA[' . $datosGuia['direccion_partida'] . ']]></cbc:Line>' . $eol;
            $xml .= '          </cac:AddressLine>' . $eol;
            $xml .= '        </cac:DespatchAddress>' . $eol;
            $xml .= '      </cac:Despatch>' . $eol;
        }
        $xml .= '    </cac:Delivery>' . $eol;

        // --- TransportHandlingUnit ---
        if (!empty($datosGuia['vehiculo_placa'] ?? '')) {
            $xml .= '    <cac:TransportHandlingUnit>' . $eol;
            $xml .= '      <cac:TransportEquipment>' . $eol;
            $xml .= '        <cbc:ID>' . $datosGuia['vehiculo_placa'] . '</cbc:ID>' . $eol;
            $xml .= '      </cac:TransportEquipment>' . $eol;
            if (!empty($datosGuia['vehiculo_placa_secundaria'] ?? '')) {
                $xml .= '      <cac:AttachedTransportEquipment>' . $eol;
                $xml .= '        <cbc:ID>' . $datosGuia['vehiculo_placa_secundaria'] . '</cbc:ID>' . $eol;
                $xml .= '      </cac:AttachedTransportEquipment>' . $eol;
            }
            $xml .= '    </cac:TransportHandlingUnit>' . $eol;
        }

        // --- Puerto/Aeropuerto ---
        if (!empty($datosGuia['codigo_puerto_aeropuerto'] ?? '')) {
            $xml .= '    <cac:FirstArrivalPortLocation>' . $eol;
            $xml .= '      <cbc:ID>' . $datosGuia['codigo_puerto_aeropuerto'] . '</cbc:ID>' . $eol;
            $xml .= '    </cac:FirstArrivalPortLocation>' . $eol;
        }

        $xml .= '  </cac:Shipment>' . $eol;

        // --- Detalle de bienes ---
        $itemNum = 1;
        foreach ($detalle as $item) {
            $xml .= '  <cac:DespatchLine>' . $eol;
            $xml .= '    <cbc:ID>' . $itemNum++ . '</cbc:ID>' . $eol;
            $cantidad = number_format($item['cantidad'] ?? 0, 2, '.', '');
            $unidad = $item['unidad'] ?? 'NIU';
            $xml .= '    <cbc:DeliveredQuantity unitCode="' . $unidad . '">' . $cantidad . '</cbc:DeliveredQuantity>' . $eol;
            $xml .= '    <cac:OrderLineReference>' . $eol;
            $xml .= '      <cbc:LineID>' . $cantidad . '</cbc:LineID>' . $eol;
            $xml .= '    </cac:OrderLineReference>' . $eol;
            $xml .= '    <cac:Item>' . $eol;
            $descripcion = $item['descripcion'] ?? '';
            $xml .= '      <cbc:Description><![CDATA[' . $descripcion . ']]></cbc:Description>' . $eol;
            $xml .= '      <cbc:Name><![CDATA[' . $descripcion . ']]></cbc:Name>' . $eol;
            if (!empty($item['codigo_producto'] ?? '')) {
                $xml .= '      <cac:SellersItemIdentification>' . $eol;
                $xml .= '        <cbc:ID>' . $item['codigo_producto'] . '</cbc:ID>' . $eol;
                $xml .= '      </cac:SellersItemIdentification>' . $eol;
            }
            $xml .= '    </cac:Item>' . $eol;
            $xml .= '  </cac:DespatchLine>' . $eol;
        }

        $xml .= '</DespatchAdvice>';

        file_put_contents($rutaCompletaSinExt . '.XML', $xml);
    }

    /**
     * Función auxiliar para agregar un nodo de texto simple (sin CDATA).
     */
    private function agregarNodo($doc, $parent, $tagName, $value)
    {
        $value = $value ?? '';
        $node = $doc->createElement($tagName, $value);
        $parent->appendChild($node);
        return $node;
    }     
}
?>