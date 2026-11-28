import { Component, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ApiTaller } from '../nucleo/api';
import { Avisos } from '../nucleo/avisos';
import { Presupuesto } from '../nucleo/modelos';
import { EstadoVacio } from '../comun/estado-vacio';

/**
 * Listado de presupuestos. Solo lo ve el jefe.
 *
 * A diferencia de los albaranes, aquí SÍ hay botón de nuevo: un presupuesto no
 * nace de ningún trabajo, se hace desde cero.
 */
@Component({
  selector: 'app-lista-presupuestos',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatIconModule, MatTooltipModule,
    MatProgressBarModule,
    EstadoVacio,
  ],
  templateUrl: './lista-presupuestos.html',
  styleUrl: './lista-presupuestos.scss',
})
export class ListaPresupuestos {
  private readonly api = inject(ApiTaller);
  private readonly avisos = inject(Avisos);

  readonly presupuestos = signal<Presupuesto[]>([]);
  readonly cargando = signal(true);
  readonly fallo = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.fallo.set(null);

    this.api.presupuestos().subscribe({
      next: (lista) => {
        // Sin número: el más reciente primero, y entre los del mismo día, el
        // último que se hizo.
        this.presupuestos.set(
          [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id),
        );
        this.cargando.set(false);
      },
      error: (fallo) => {
        this.cargando.set(false);
        this.fallo.set(this.avisos.textoDe(fallo, 'No se han podido cargar los presupuestos'));
      },
    });
  }
}
