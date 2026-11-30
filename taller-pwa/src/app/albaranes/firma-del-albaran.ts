import { Component, computed, inject, input, model, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { ApiTaller } from '../nucleo/api';
import { Avisos } from '../nucleo/avisos';
import { Albaran } from '../nucleo/modelos';
import { LienzoFirma } from '../comun/lienzo-firma';
import { SrcSeguro } from '../comun/src-seguro';

/**
 * La firma del cliente en la ficha del albarán: recogerla o volver a
 * recogerla. Como la tarjeta de firma del trabajo, pero aquí todo es del jefe.
 */
@Component({
  selector: 'app-firma-del-albaran',
  imports: [MatButtonModule, MatCardModule, MatIconModule, SrcSeguro],
  templateUrl: './firma-del-albaran.html',
  styleUrl: './firma-del-albaran.scss',
})
export class FirmaDelAlbaran {
  private readonly api = inject(ApiTaller);
  private readonly dialogo = inject(MatDialog);
  private readonly avisos = inject(Avisos);

  readonly albaran = input.required<Albaran>();
  /** De dos direcciones con la ficha, como en las otras tarjetas. */
  readonly ocupado = model(false);
  /** El albarán tal como lo devuelve el servidor tras firmar. */
  readonly cambio = output<Albaran>();

  /**
   * Con marca de tiempo para saltarse la caché del navegador: sin ella, al
   * firmar de nuevo se seguiría viendo la firma anterior (misma URL). Se
   * recalcula cada vez que llega el albarán actualizado.
   */
  readonly urlFirma = computed(() => {
    const a = this.albaran();
    return a.tieneFirma ? `${this.api.urlFirma(a.id)}?v=${Date.now()}` : '';
  });

  firmar(): void {
    if (this.ocupado()) return;
    const id = this.albaran().id;
    this.dialogo
      .open(LienzoFirma, { width: '640px', maxWidth: '96vw', disableClose: true })
      .afterClosed()
      .subscribe((firma: Blob | null | undefined) => {
        if (!firma) return;
        this.ocupado.set(true);
        this.api.guardarFirma(id, firma).subscribe({
          next: (actualizado) => {
            this.ocupado.set(false);
            this.cambio.emit(actualizado);
            this.avisos.correcto('Firma guardada');
          },
          error: (fallo) => {
            this.ocupado.set(false);
            this.avisos.error(fallo, 'No se ha podido guardar la firma');
          },
        });
      });
  }
}
