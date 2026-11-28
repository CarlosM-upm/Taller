package com.taller.herreria.presupuesto;

import com.taller.herreria.material.Coste;
import com.taller.herreria.material.Material;
import com.taller.herreria.material.MaterialRepository;
import com.taller.herreria.material.dto.MaterialDto;
import com.taller.herreria.presupuesto.dto.PresupuestoResponse;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Convierte un presupuesto en lo que sale por la API, con su coste. La cuenta
 * es la del albarán (material/Coste): la usan la respuesta y el PDF.
 */
@Component
@Transactional(readOnly = true)
public class RespuestaPresupuesto {

    private final MaterialRepository materialRepository;

    public RespuestaPresupuesto(MaterialRepository materialRepository) {
        this.materialRepository = materialRepository;
    }

    public PresupuestoResponse de(Presupuesto p) {
        List<Material> materiales = materialesDe(p);
        BigDecimal sumado = Coste.sumado(materiales, p.getHoras(), p.getPrecioHora());
        return new PresupuestoResponse(p.getId(), p.getFecha(),
                p.getCliente().getId(), p.getCliente().getNombre(), p.getCliente().getDni(),
                p.getDescripcion(), p.getHoras(),
                materiales.stream().map(MaterialDto::de).toList(),
                p.getPrecioHora(), sumado, p.getImporteExtra(),
                sumado.add(Coste.extra(p.getImporteExtra())));
    }

    /** Materiales + mano de obra + importe extra: lo que sale en el PDF. */
    public BigDecimal costeTotal(Presupuesto p) {
        return Coste.sumado(materialesDe(p), p.getHoras(), p.getPrecioHora())
                .add(Coste.extra(p.getImporteExtra()));
    }

    private List<Material> materialesDe(Presupuesto p) {
        return materialRepository.findByOrigenTipoAndOrigenIdOrderByIdAsc(
                Material.OrigenTipo.PRESUPUESTO, p.getId());
    }
}
