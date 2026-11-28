package com.taller.herreria.material;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Lo que cuesta un documento con precios: el albarán y el presupuesto.
 *
 * Está en un solo sitio para que los dos, y la pantalla y el PDF de cada uno,
 * no puedan dar nunca totales distintos con los mismos datos. Se redondea
 * línea a línea (ver Material.importe), no solo al final: si el cliente suma a
 * mano lo que ve, tiene que cuadrar.
 *
 * Nada de esto se guarda en ninguna columna: se calcula cada vez a partir de
 * las líneas, las horas y el importe extra. Guardarlo obligaría a reescribirlo
 * con cada cambio de precio, y bastaría un fallo para que el documento dijera
 * un total que no cuadra con sus propias líneas.
 */
public final class Coste {

    private Coste() { }

    /** Horas por precio por hora, a dos decimales. Cero si falta alguno de los dos. */
    public static BigDecimal manoDeObra(BigDecimal horas, BigDecimal precioHora) {
        if (horas == null || precioHora == null) return BigDecimal.ZERO;
        return horas.multiply(precioHora).setScale(2, RoundingMode.HALF_UP);
    }

    /** Materiales más mano de obra. */
    public static BigDecimal sumado(List<Material> materiales, BigDecimal horas, BigDecimal precioHora) {
        BigDecimal suma = manoDeObra(horas, precioHora);
        for (Material material : materiales) {
            suma = suma.add(material.importe());
        }
        return suma;
    }

    /** El importe extra que se suma al final (negativo si es un descuento), o cero. */
    public static BigDecimal extra(BigDecimal importeExtra) {
        return importeExtra == null ? BigDecimal.ZERO : importeExtra;
    }
}
