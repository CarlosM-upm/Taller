import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ApiTaller } from '../nucleo/api';
import { Avisos } from '../nucleo/avisos';
import { Maestros } from '../nucleo/maestros';
import { Albaran } from '../nucleo/modelos';
import { EstadoVacio } from '../comun/estado-vacio';
import { SelectorCliente } from '../comun/selector-cliente';

/**
 * Listado de albaranes. Solo lo ve el jefe.
 *
 * No hay botón de "nuevo": un albarán nace siempre de un trabajo enviado,
 * nunca desde cero. Se genera desde la ficha del trabajo.
 */
@Component({
  selector: 'app-lista-albaranes',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatIconModule, MatTooltipModule,
    MatProgressBarModule,
    EstadoVacio,
    SelectorCliente,
  ],
  templateUrl: './lista-albaranes.html',
  styleUrl: './lista-albaranes.scss',
})
export class ListaAlbaranes implements OnInit {
  /** Pueden ser varios si el albarán unifica trabajos de distintas personas. */
  nombresTrabajadores(albaran: Albaran): string {
    return albaran.trabajadores.map((t) => t.nombre).join(', ');
  }

  private readonly api = inject(ApiTaller);
  private readonly avisos = inject(Avisos);
  readonly maestros = inject(Maestros);

  readonly albaranes = signal<Albaran[]>([]);

  /** Filtro por cliente, como en Trabajos (pedido por el taller). */
  readonly clienteId = signal<number | null>(null);

  readonly visibles = computed(() => {
    const cliente = this.clienteId();
    const lista = this.albaranes();
    return cliente === null ? lista : lista.filter((a) => a.clienteId === cliente);
  });

  /** Solo los clientes que tienen algún albarán: los demás darían una lista vacía. */
  readonly clientesDelFiltro = computed(() => {
    const conAlbaranes = new Set(this.albaranes().map((a) => a.clienteId));
    return this.maestros.clientes().filter((c) => conAlbaranes.has(c.id));
  });
  readonly cargando = signal(true);
  readonly fallo = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  ngOnInit(): void {
    this.maestros.asegurarCargados();
  }

  cargar(): void {
    this.cargando.set(true);
    this.fallo.set(null);

    this.api.albaranes().subscribe({
      next: (lista) => {
        // Por número descendente: el último emitido es el que se busca.
        this.albaranes.set([...lista].sort((a, b) => b.numero - a.numero));
        this.cargando.set(false);
      },
      error: (fallo) => {
        this.cargando.set(false);
        this.fallo.set(this.avisos.textoDe(fallo, 'No se han podido cargar los albaranes'));
      },
    });
  }
}
