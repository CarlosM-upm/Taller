import { Component, computed, inject, input, linkedSignal, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { ApiTaller } from '../nucleo/api';
import { Avisos } from '../nucleo/avisos';
import { Albaran } from '../nucleo/modelos';

/**
 * Si el albarán está facturado, y con qué número de factura. Va en la ficha,
 * sin pasar por el lápiz, y no sale en el PDF (decidido con el taller).
 *
 * El número es texto libre y opcional: se puede marcar facturado y apuntarlo
 * después. Como en las fichas, "Sin cambios" hasta que se toca algo.
 */
@Component({
  selector: 'app-facturacion-del-albaran',
  imports: [FormsModule, MatButtonModule, MatCardModule, MatFormFieldModule, MatInputModule, MatSlideToggleModule],
  templateUrl: './facturacion-del-albaran.html',
  styleUrl: './facturacion-del-albaran.scss',
})
export class FacturacionDelAlbaran {
  private readonly api = inject(ApiTaller);
  private readonly avisos = inject(Avisos);

  readonly albaran = input.required<Albaran>();
  /** De dos direcciones con la ficha, como en las otras tarjetas. */
  readonly ocupado = model(false);
  /** El albarán tal como lo devuelve el servidor tras guardar. */
  readonly cambio = output<Albaran>();

  /** Lo que hay en pantalla. Vuelve a lo guardado cada vez que llega el albarán. */
  readonly facturado = linkedSignal(() => this.albaran().facturado);
  readonly numero = linkedSignal(() => this.albaran().numeroFactura ?? '');

  readonly hayCambios = computed(() => {
    const a = this.albaran();
    if (this.facturado() !== a.facturado) return true;
    return this.facturado() && this.numero().trim() !== (a.numeroFactura ?? '');
  });

  cancelar(): void {
    this.facturado.set(this.albaran().facturado);
    this.numero.set(this.albaran().numeroFactura ?? '');
  }

  guardar(): void {
    if (this.ocupado() || !this.hayCambios()) return;
    this.ocupado.set(true);
    const numero = this.numero().trim();
    this.api
      .guardarFacturacion(this.albaran().id, {
        facturado: this.facturado(),
        numeroFactura: this.facturado() && numero ? numero : null,
      })
      .subscribe({
        next: (actualizado) => {
          this.ocupado.set(false);
          this.cambio.emit(actualizado);
          this.avisos.correcto('Facturación guardada');
        },
        error: (fallo) => {
          this.ocupado.set(false);
          this.avisos.error(fallo, 'No se ha podido guardar la facturación');
        },
      });
  }
}
