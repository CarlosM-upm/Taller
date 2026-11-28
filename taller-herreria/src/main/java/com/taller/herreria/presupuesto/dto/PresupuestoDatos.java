package com.taller.herreria.presupuesto.dto;

import com.taller.herreria.material.dto.MaterialDto;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * El presupuesto ENTERO, tal como está en el formulario: sirve para crearlo
 * (POST) y para guardarlo después (PUT, que lo sustituye todo).
 *
 * PUT y no PATCH, a diferencia del albarán: la pantalla siempre manda todos los
 * campos, y así un campo vaciado (unas horas que ya no van, por ejemplo) se
 * guarda vacío. Con PATCH, nulo significa "no toques esto" y no habría forma de
 * quitarlo.
 *
 * Sin fecha, la de hoy. Sin materiales, ninguna línea.
 */
public record PresupuestoDatos(
        LocalDate fecha,
        @NotNull(message = "El cliente es obligatorio") Long clienteId,
        @NotBlank(message = "La descripción es obligatoria") String descripcion,
        BigDecimal horas,
        List<@Valid MaterialDto> materiales,
        BigDecimal precioHora,
        BigDecimal importeExtra
) { }
