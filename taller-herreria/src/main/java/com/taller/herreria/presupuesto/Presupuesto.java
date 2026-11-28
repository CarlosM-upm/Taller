package com.taller.herreria.presupuesto;

import com.taller.herreria.cliente.Cliente;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Presupuesto: lo que podría costar un trabajo, para dárselo al cliente antes de
 * hacerlo. Solo lo hace el jefe, y desde cero.
 *
 * Se parece al albarán (cliente, descripción, materiales con precio, horas,
 * precio por hora e importe extra), pero NO depende de nada: no nace de un
 * trabajo ni se convierte en él. Y, decidido con el taller, no lleva número,
 * trabajador, firma ni fotos.
 *
 * Las líneas de material viven en la tabla común (`materiales`, con origenTipo
 * PRESUPUESTO), como las del trabajo y el albarán.
 */
@Entity
@Table(name = "presupuestos")
public class Presupuesto {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** La elige el jefe; si no la indica, la de hoy. */
    @Column(nullable = false)
    private LocalDate fecha;

    /**
     * Referencia, no copia, como en el resto de documentos: renombrar al cliente
     * en Ajustes se refleja aquí. Puede no tener DNI: un presupuesto no es un
     * documento fiscal (decidido con el taller).
     */
    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;

    /** Lo que se haría: es el "Concepto" del PDF. */
    @Column(nullable = false, length = 4000)
    private String descripcion;

    @Column(precision = 7, scale = 2)
    private BigDecimal horas;

    @Column(precision = 10, scale = 2)
    private BigDecimal precioHora;

    /** Desplazamiento, un extra pactado… Admite negativo para un descuento. */
    @Column(precision = 10, scale = 2)
    private BigDecimal importeExtra;

    protected Presupuesto() { } // requerido por JPA

    public Presupuesto(LocalDate fecha, Cliente cliente, String descripcion) {
        this.fecha = fecha;
        this.cliente = cliente;
        this.descripcion = descripcion;
    }

    public Long getId() { return id; }
    public LocalDate getFecha() { return fecha; }
    public Cliente getCliente() { return cliente; }
    public String getDescripcion() { return descripcion; }
    public BigDecimal getHoras() { return horas; }
    public BigDecimal getPrecioHora() { return precioHora; }
    public BigDecimal getImporteExtra() { return importeExtra; }

    public void setFecha(LocalDate fecha) { this.fecha = fecha; }
    public void setCliente(Cliente cliente) { this.cliente = cliente; }
    public void setDescripcion(String descripcion) { this.descripcion = descripcion; }
    public void setHoras(BigDecimal horas) { this.horas = horas; }
    public void setPrecioHora(BigDecimal precioHora) { this.precioHora = precioHora; }
    public void setImporteExtra(BigDecimal importeExtra) { this.importeExtra = importeExtra; }
}
