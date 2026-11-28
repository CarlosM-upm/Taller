package com.taller.herreria.presupuesto.dto;

import com.taller.herreria.material.dto.MaterialDto;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * El coste va calculado, no guardado, igual que en el albarán: así lo que se ve
 * en la aplicación y lo que sale en el PDF no pueden discrepar nunca.
 */
public record PresupuestoResponse(
        Long id,
        LocalDate fecha,
        Long clienteId,
        String cliente,
        /** El del cliente, si lo tiene: no se guarda en el presupuesto. */
        String dniCliente,
        String descripcion,
        BigDecimal horas,
        List<MaterialDto> materiales,
        BigDecimal precioHora,
        /** Materiales + mano de obra. No editable: es la suma. */
        BigDecimal costeSumado,
        /** Lo que añade el jefe a mano. */
        BigDecimal importeExtra,
        /** costeSumado + importeExtra. Es lo que sale en el PDF, siempre. */
        BigDecimal costeTotal
) { }
