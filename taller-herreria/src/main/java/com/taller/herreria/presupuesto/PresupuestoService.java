package com.taller.herreria.presupuesto;

import com.taller.herreria.cliente.ClienteService;
import com.taller.herreria.material.LineasMaterial;
import com.taller.herreria.material.Material;
import com.taller.herreria.presupuesto.dto.PresupuestoDatos;
import com.taller.herreria.presupuesto.dto.PresupuestoResponse;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/**
 * Crear, consultar, guardar y borrar presupuestos (territorio del jefe: la regla
 * vive en SecurityConfig).
 *
 * El cliente se busca con buscarOFallar y NO con paraElegir, a propósito: este
 * exige DNI, y un presupuesto se le puede hacer a un cliente que aún no lo
 * tiene (decidido con el taller).
 */
@Service
@Transactional
public class PresupuestoService {

    private final PresupuestoRepository repositorio;
    private final ClienteService clienteService;
    private final LineasMaterial lineasMaterial;
    private final RespuestaPresupuesto respuesta;

    public PresupuestoService(PresupuestoRepository repositorio, ClienteService clienteService,
                              LineasMaterial lineasMaterial, RespuestaPresupuesto respuesta) {
        this.repositorio = repositorio;
        this.clienteService = clienteService;
        this.lineasMaterial = lineasMaterial;
        this.respuesta = respuesta;
    }

    @Transactional(readOnly = true)
    public List<PresupuestoResponse> listar() {
        return repositorio.findAll().stream().map(respuesta::de).toList();
    }

    @Transactional(readOnly = true)
    public PresupuestoResponse obtener(Long id) {
        return respuesta.de(repositorio.buscarOFallar(id));
    }

    public PresupuestoResponse crear(PresupuestoDatos datos) {
        LocalDate fecha = datos.fecha() != null ? datos.fecha() : LocalDate.now();
        Presupuesto presupuesto = new Presupuesto(fecha,
                clienteService.buscarOFallar(datos.clienteId()), datos.descripcion().trim());
        aplicarImportes(presupuesto, datos);
        repositorio.save(presupuesto);
        reemplazarMateriales(presupuesto, datos);
        return respuesta.de(presupuesto);
    }

    /**
     * Lo sustituye entero por lo que trae el formulario (ver PresupuestoDatos).
     * La fecha es la excepción: si no viene, se queda la que tenía.
     */
    public PresupuestoResponse guardar(Long id, PresupuestoDatos datos) {
        Presupuesto presupuesto = repositorio.buscarOFallar(id);
        if (datos.fecha() != null) presupuesto.setFecha(datos.fecha());
        presupuesto.setCliente(clienteService.buscarOFallar(datos.clienteId()));
        presupuesto.setDescripcion(datos.descripcion().trim());
        aplicarImportes(presupuesto, datos);
        reemplazarMateriales(presupuesto, datos);
        return respuesta.de(presupuesto);
    }

    public void borrar(Long id) {
        Presupuesto presupuesto = repositorio.buscarOFallar(id);
        lineasMaterial.borrarDe(Material.OrigenTipo.PRESUPUESTO, presupuesto.getId());
        repositorio.delete(presupuesto);
    }

    /** Las mismas reglas que en el albarán: solo el importe extra admite negativo. */
    private static void aplicarImportes(Presupuesto presupuesto, PresupuestoDatos datos) {
        presupuesto.setHoras(noNegativo(datos.horas(), "Las horas no pueden ser negativas"));
        presupuesto.setPrecioHora(noNegativo(datos.precioHora(),
                "El precio por hora no puede ser negativo"));
        presupuesto.setImporteExtra(datos.importeExtra());
    }

    /** Las líneas salen del catálogo, con su precio (ver LineasMaterial). */
    private void reemplazarMateriales(Presupuesto presupuesto, PresupuestoDatos datos) {
        lineasMaterial.reemplazar(Material.OrigenTipo.PRESUPUESTO, presupuesto.getId(),
                datos.materiales() != null ? datos.materiales() : List.of());
    }

    private static BigDecimal noNegativo(BigDecimal valor, String mensaje) {
        if (valor != null && valor.compareTo(BigDecimal.ZERO) < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, mensaje);
        }
        return valor;
    }
}
