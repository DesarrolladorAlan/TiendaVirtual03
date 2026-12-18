# Integración de la Tienda Virtual con tu ERP PHP + MySQL SUNAT (`u619026678_db_k7m2x9`)

Estos archivos conectan directamente el catálogo de productos, stock por local, clientes, pedidos web (proformas SUNAT) y pagos contra entrega con tu base de datos existente en Hostinger sin alterar ninguna de tus tablas actuales.

## Qué se conecta automáticamente
1. **Catálogo compartido (`producto` y `stock_local`)**:
   - Todo producto activo (`estado = 1`) creado desde tu sistema de facturación aparece en la tienda web.
   - Todo producto que subas desde el Panel Vendedor se guarda en `producto` y `stock_local`.
2. **Pedidos de clientes (`cliente`, `venta`, `detalle`, `venta_formas_pago`)**:
   - Si el cliente pide **Boleta (`03`)** o **Factura (`01`)**, se busca o registra en `cliente` con su `tipodoc` (`1` DNI, `6` RUC), `nrodoc` y `razon_social`.
   - El pedido se inserta en `venta` bloqueando e incrementando automáticamente la serie de Proforma (`tipocomp = '10'`, serie `P001`..), con `es_proforma = 1`, `tipo_destino = '03'` o `'01'`, `op_gravadas`, `igv` (18%), `total`, `entrega_tipo = 'DELIVERY' | 'LOCAL'` y `entrega_local_id`.
   - Si pagó todo por adelantado (Visa/Yape/Plin/Crédito), queda `monto_pendiente = 0`, `pago_verificado = 1` y se registra en `venta_formas_pago`.
   - Si eligió **Efectivo contra entrega** o **Adelanto + Saldo contra entrega**, el adelanto va a `venta_formas_pago` y el saldo restante se guarda en `venta.monto_pendiente`.
   - Desde tu sistema PHP de facturación (`ventas.php` / `proforma.php`) o desde el Panel Vendedor de la tienda, conviertes esa proforma en Boleta (`03` / `B001`) o Factura (`01` / `F001`) electrónica ante SUNAT, y emites Guías de Remisión (`09` / `T001`) o Notas de Crédito (`07` / `FC01` / `BC01`).

## Pasos rápidos en Hostinger
1. Entra a **phpMyAdmin** en tu hPanel, selecciona `u619026678_db_k7m2x9` e importa `tienda_extension.sql`.
2. Edita `config_tienda.php` con tu usuario y contraseña de MySQL de Hostinger.
3. Compila el frontend con `npm run build` y sube el contenido de `dist/` junto con `api.php`, `config_tienda.php` y `.htaccess` a tu carpeta pública en Hostinger (por ejemplo `public_html/tienda/` o la raíz `public_html/`).
4. Si tus imágenes actuales del ERP se guardan en otra carpeta (ej. `../sistema/uploads/productos/`), ajusta `TIENDA_ERP_IMAGE_PREFIX` en `config_tienda.php`.
