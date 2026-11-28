package com.taller.herreria.presupuesto;

import com.taller.herreria.documento.Documento;
import com.taller.herreria.documento.GeneradorPdf;
import java.text.Normalizer;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Documento PDF del presupuesto, el que se entrega al cliente.
 *
 * Decidido con el taller: lleva cliente, fecha, concepto y el TOTAL, siempre.
 * Ni número (el presupuesto no tiene), ni desglose de materiales y horas, ni
 * firma ni fotos.
 */
@Service
@Transactional(readOnly = true)
public class PdfPresupuesto {

    private final PresupuestoRepository repositorio;
    private final RespuestaPresupuesto respuesta;
    private final GeneradorPdf generadorPdf;

    public PdfPresupuesto(PresupuestoRepository repositorio, RespuestaPresupuesto respuesta,
                          GeneradorPdf generadorPdf) {
        this.repositorio = repositorio;
        this.respuesta = respuesta;
        this.generadorPdf = generadorPdf;
    }

    public Documento generar(Long id) {
        Presupuesto presupuesto = repositorio.buscarOFallar(id);
        // HashMap y no Map.of: el DNI puede faltar y Map.of no admite nulos.
        Map<String, Object> datos = new HashMap<>();
        datos.put("fecha", GeneradorPdf.fecha(presupuesto.getFecha()));
        datos.put("cliente", GeneradorPdf.texto(presupuesto.getCliente().getNombre()));
        // Solo si lo tiene: sin DNI, la línea no sale (en vez de un guion).
        datos.put("dniCliente", presupuesto.getCliente().tieneDni()
                ? presupuesto.getCliente().getDni() : null);
        datos.put("descripcion", GeneradorPdf.texto(presupuesto.getDescripcion()));
        datos.put("costeTotal", GeneradorPdf.euros(respuesta.costeTotal(presupuesto)));
        return new Documento(nombreDelFichero(presupuesto),
                generadorPdf.generar("presupuesto", datos));
    }

    /**
     * "presupuesto-ferreteria-perez-2026-11-28.pdf": sin número, que no tiene,
     * y sin tildes ni espacios, que algunos programas de correo estropean.
     */
    static String nombreDelFichero(Presupuesto presupuesto) {
        String cliente = Normalizer.normalize(presupuesto.getCliente().getNombre(), Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("(^-+|-+$)", "");
        return "presupuesto-" + cliente + "-" + presupuesto.getFecha() + ".pdf";
    }
}
