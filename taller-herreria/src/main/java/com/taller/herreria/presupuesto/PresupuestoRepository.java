package com.taller.herreria.presupuesto;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

public interface PresupuestoRepository extends JpaRepository<Presupuesto, Long> {

    /**
     * El presupuesto, o 404 con un mensaje para el jefe. Va aquí, como en el
     * albarán, porque lo necesitan el servicio y el PDF.
     */
    default Presupuesto buscarOFallar(Long id) {
        return findById(id).orElseThrow(() -> new ResponseStatusException(
                HttpStatus.NOT_FOUND, "No existe el presupuesto " + id));
    }
}
