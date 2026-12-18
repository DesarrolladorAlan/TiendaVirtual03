<?php
$ruta_zip = 'C:\\laragon\\www\\allmex\\ApiFacturacion\\xml\\10409869136-01-F001-00000027.ZIP';
$contenido = file_get_contents($ruta_zip);
echo base64_encode($contenido);
?>