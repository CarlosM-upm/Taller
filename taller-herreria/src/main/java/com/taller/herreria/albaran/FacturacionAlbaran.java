package com.taller.herreria.albaran;

import com.taller.herreria.albaran.dto.AlbaranFacturacion;
import com.taller.herreria.albaran.dto.AlbaranResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Marcar un albarán como facturado (o no) y apuntar su número de factura.
 *
 * Va aparte de la edición del albarán (AlbaranService) a propósito: no toca
 * nada del documento, se hace desde la ficha sin entrar a editar, y es
 * información interna del taller que no sale en el PDF (decidido con el
 * taller). Por eso tampoco pasa por el PATCH, donde un nulo significa "no lo
 * toques" y no habría forma de quitar el número.
 */
@Service
@Transactional
public class FacturacionAlbaran {

    private final AlbaranRepository albaranRepository;
    private final RespuestaAlbaran respuesta;

    public FacturacionAlbaran(AlbaranRepository albaranRepository, RespuestaAlbaran respuesta) {
        this.albaranRepository = albaranRepository;
        this.respuesta = respuesta;
    }

    public AlbaranResponse guardar(Long id, AlbaranFacturacion datos) {
        Albaran albaran = albaranRepository.buscarOFallar(id);
        String numero = datos.numeroFactura();
        albaran.setFacturacion(datos.facturado(),
                numero == null || numero.isBlank() ? null : numero.trim());
        return respuesta.de(albaran);
    }
}
