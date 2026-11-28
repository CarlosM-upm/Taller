import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ApiTaller } from '../nucleo/api';
import { Avisos } from '../nucleo/avisos';
import { Descargas } from '../nucleo/descargas';
import { Maestros } from '../nucleo/maestros';
import { MaterialLinea, Presupuesto, PresupuestoDatos } from '../nucleo/modelos';
import { aNumero, redondear } from '../nucleo/numeros';
import { costeSumado } from '../comun/coste-en-vivo';
import { confirmar } from '../comun/dialogo-confirmar';
import { FilasMateriales } from '../comun/filas-materiales';
import { SelectorCliente } from '../comun/selector-cliente';
import { formularioDe, nombreDelPdf, validar } from './campos-del-presupuesto';

/**
 * Ficha del presupuesto, y también su alta: con /presupuestos/nuevo se abre
 * directamente en edición, vacía y con la fecha de hoy. Así el formulario es
 * uno solo y no dos copias que acaben siendo distintas.
 *
 * Como el albarán, pero sin número, trabajador, firma ni fotos, y sin casilla
 * para el total: en el PDF sale siempre (decidido con el taller). El cliente
 * puede no tener DNI.
 */
@Component({
  selector: 'app-detalle-presupuesto',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule, MatTooltipModule,
    MatInputModule,
    MatProgressBarModule,
    FilasMateriales,
    SelectorCliente,
  ],
  templateUrl: './detalle-presupuesto.html',
  styleUrl: './detalle-presupuesto.scss',
})
export class DetallePresupuesto implements OnInit {
  private readonly api = inject(ApiTaller);
  private readonly router = inject(Router);
  private readonly dialogo = inject(MatDialog);
  private readonly avisos = inject(Avisos);
  private readonly descargas = inject(Descargas);

  /** El id, o "nuevo". */
  readonly id = input.required<string>();
  readonly esNuevo = computed(() => this.id() === 'nuevo');

  readonly maestros = inject(Maestros);

  readonly presupuesto = signal<Presupuesto | null>(null);
  readonly cargando = signal(false);
  readonly ocupado = signal(false);
  readonly fallo = signal<string | null>(null);

  readonly editando = signal(false);
  readonly fecha = signal('');
  readonly clienteId = signal<number | null>(null);
  readonly descripcion = signal('');
  readonly horas = signal('');
  readonly materiales = signal<MaterialLinea[]>([]);
  readonly precioHora = signal('');
  readonly importeExtra = signal('');

  /** Lo que se manda al servidor, tal como está el formulario. */
  private readonly datos = computed<PresupuestoDatos>(() => ({
    fecha: this.fecha(),
    clienteId: this.clienteId(),
    descripcion: this.descripcion().trim(),
    horas: aNumero(this.horas()),
    materiales: this.materiales(),
    precioHora: aNumero(this.precioHora()),
    importeExtra: aNumero(this.importeExtra()),
  }));

  /**
   * Los avisos de lo que falta salen al intentar guardar, y desde ahí se
   * comprueban al momento: en cuanto se arregla un campo, su aviso se va. Si el
   * servidor rechaza algo más, lo dice en el aviso de abajo.
   */
  private readonly intentado = signal(false);
  readonly errores = computed(() => (this.intentado() ? validar(this.datos()) : {}));

  /** Como en el albarán: "Sin cambios" hasta que se toca algo. */
  private readonly alEmpezar = signal('');
  readonly hayCambios = computed(() => JSON.stringify(this.datos()) !== this.alEmpezar());

  /** El coste mientras se teclea, sin esperar a guardar (ver coste-en-vivo.ts). */
  readonly costeSumadoEnVivo = computed(() =>
    costeSumado(this.materiales(), aNumero(this.horas()), aNumero(this.precioHora())),
  );

  readonly costeTotalEnVivo = computed(() =>
    redondear(this.costeSumadoEnVivo() + (aNumero(this.importeExtra()) ?? 0)),
  );

  /** Los inputs no existen en el constructor: ver el comentario de DetallePedido. */
  ngOnInit(): void {
    this.maestros.asegurarCargados();
    if (this.esNuevo()) this.rellenar(null);
    else this.cargar();
  }

  cargar(): void {
    this.cargando.set(true);
    this.fallo.set(null);
    this.api.presupuesto(Number(this.id())).subscribe({
      next: (presupuesto) => {
        this.presupuesto.set(presupuesto);
        this.cargando.set(false);
      },
      error: (fallo) => {
        this.cargando.set(false);
        this.fallo.set(this.avisos.textoDe(fallo, 'No se ha podido cargar el presupuesto'));
      },
    });
  }

  empezarEdicion(): void {
    const p = this.presupuesto();
    if (p) this.rellenar(p);
  }

  /** Nuevo: vuelve a la lista. Editando: deja la ficha como estaba. */
  cancelar(): void {
    if (this.esNuevo()) {
      this.router.navigate(['/presupuestos']);
      return;
    }
    this.editando.set(false);
    this.intentado.set(false);
  }

  guardar(): void {
    if (this.ocupado()) return;
    this.intentado.set(true);
    if (Object.keys(this.errores()).length > 0) return;
    const datos = this.datos();

    this.ocupado.set(true);
    const p = this.presupuesto();
    const peticion = p ? this.api.guardarPresupuesto(p.id, datos) : this.api.crearPresupuesto(datos);
    peticion.subscribe({
      next: (guardado) => {
        this.presupuesto.set(guardado);
        this.editando.set(false);
        this.ocupado.set(false);
        this.avisos.correcto('Presupuesto guardado');
        // Del alta a su ficha, sin dejar "nuevo" en el historial: Atrás
        // vuelve a la lista y no a un formulario vacío.
        if (!p) this.router.navigate(['/presupuestos', guardado.id], { replaceUrl: true });
      },
      error: (fallo) => {
        this.ocupado.set(false);
        this.avisos.error(fallo, 'No se ha podido guardar el presupuesto');
      },
    });
  }

  /** El documento que se entrega al cliente: concepto y total. */
  descargarPdf(): void {
    const p = this.presupuesto();
    if (!p || this.ocupado()) return;
    this.ocupado.set(true);
    this.descargas
      .descargar(this.api.urlPdfPresupuesto(p.id), nombreDelPdf(p),
        'No se ha podido descargar el presupuesto en PDF')
      .then(() => this.ocupado.set(false));
  }

  borrar(): void {
    const p = this.presupuesto();
    if (!p || this.ocupado()) return;
    confirmar(this.dialogo, {
      titulo: 'Borrar el presupuesto',
      mensaje: `Se borrará el presupuesto de ${p.cliente}. No se puede deshacer.`,
      aceptar: 'Borrar',
      peligroso: true,
    }).then((seguro) => {
      if (!seguro) return;
      this.ocupado.set(true);
      this.api.borrarPresupuesto(p.id).subscribe({
        next: () => {
          this.avisos.correcto('Presupuesto borrado');
          this.router.navigate(['/presupuestos']);
        },
        error: (fallo) => {
          this.ocupado.set(false);
          this.avisos.error(fallo, 'No se ha podido borrar el presupuesto');
        },
      });
    });
  }

  /** El formulario con lo guardado, o vacío y con la fecha de hoy si es nuevo. */
  private rellenar(p: Presupuesto | null): void {
    const f = formularioDe(p);
    this.fecha.set(f.fecha);
    this.clienteId.set(f.clienteId);
    this.descripcion.set(f.descripcion);
    this.horas.set(f.horas);
    this.materiales.set(f.materiales);
    this.precioHora.set(f.precioHora);
    this.importeExtra.set(f.importeExtra);
    this.intentado.set(false);
    this.alEmpezar.set(JSON.stringify(this.datos()));
    this.editando.set(true);
  }
}
