package com.taller.herreria.albaran.dto;

import jakarta.validation.constraints.Size;

/**
 * Si el albarán está facturado y con qué número de factura. El número es texto
 * libre ("F-2026/031"), opcional y puede repetirse en varios albaranes: una
 * factura puede juntar varios. Si no está facturado, el número se borra.
 */
public record AlbaranFacturacion(
        boolean facturado,
        @Size(max = 50, message = "El número de factura no puede pasar de 50 caracteres")
        String numeroFactura
) { }
