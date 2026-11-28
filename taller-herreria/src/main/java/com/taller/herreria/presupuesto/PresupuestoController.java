package com.taller.herreria.presupuesto;

import com.taller.herreria.documento.RespuestaPdf;
import com.taller.herreria.presupuesto.dto.PresupuestoDatos;
import com.taller.herreria.presupuesto.dto.PresupuestoResponse;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Endpoints REST de presupuestos (todo territorio del jefe con la capa de seguridad). */
@RestController
@RequestMapping("/api/presupuestos")
public class PresupuestoController {

    private final PresupuestoService servicio;
    private final PdfPresupuesto pdf;

    public PresupuestoController(PresupuestoService servicio, PdfPresupuesto pdf) {
        this.servicio = servicio;
        this.pdf = pdf;
    }

    @GetMapping
    public List<PresupuestoResponse> listar() {
        return servicio.listar();
    }

    @GetMapping("/{id}")
    public PresupuestoResponse obtener(@PathVariable Long id) {
        return servicio.obtener(id);
    }

    /** Se crea desde cero, desde su pestaña: no nace de ningún trabajo. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PresupuestoResponse crear(@Valid @RequestBody PresupuestoDatos datos) {
        return servicio.crear(datos);
    }

    /** Lo sustituye entero (ver PresupuestoDatos: por qué PUT y no PATCH). */
    @PutMapping("/{id}")
    public PresupuestoResponse guardar(@PathVariable Long id,
                                       @Valid @RequestBody PresupuestoDatos datos) {
        return servicio.guardar(id, datos);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void borrar(@PathVariable Long id) {
        servicio.borrar(id);
    }

    /** El documento que se entrega al cliente. */
    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable Long id) {
        return RespuestaPdf.de(pdf.generar(id));
    }
}
