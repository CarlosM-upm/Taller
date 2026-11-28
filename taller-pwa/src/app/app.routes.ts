import { Routes } from '@angular/router';
import { guardiaEntrado, guardiaJefe, guardiaNoEntrado } from './nucleo/guardias';

/**
 * Todas las pantallas se cargan con loadComponent (carga diferida): la tablet
 * solo descarga lo que abre, y el equipo del jefe no arrastra lo suyo hasta
 * que entra en albaranes.
 */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guardiaNoEntrado],
    loadComponent: () => import('./sesion/login').then((m) => m.Login),
  },
  {
    path: '',
    canActivate: [guardiaEntrado],
    loadComponent: () => import('./armazon/armazon').then((m) => m.Armazon),
    children: [
      // Se entra en Trabajos, que es lo que más se usa, aunque en la barra de abajo
      // vaya segundo: el orden de la barra no se toca.
      { path: '', pathMatch: 'full', redirectTo: 'trabajos' },
      {
        path: 'pedidos',
        loadComponent: () => import('./pedidos/lista-pedidos').then((m) => m.ListaPedidos),
      },
      {
        // Antes que ':id', o "nuevo" se interpretaría como un identificador.
        path: 'pedidos/nuevo',
        loadComponent: () =>
          import('./pedidos/formulario-pedido').then((m) => m.FormularioPedido),
      },
      {
        path: 'pedidos/:id',
        loadComponent: () => import('./pedidos/detalle-pedido').then((m) => m.DetallePedido),
      },
      {
        path: 'trabajos',
        loadComponent: () => import('./trabajos/lista-trabajos').then((m) => m.ListaTrabajos),
      },
      {
        // Antes que ':id', o "nuevo" se tomaría por un identificador.
        path: 'trabajos/nuevo',
        loadComponent: () =>
          import('./trabajos/formulario-trabajo').then((m) => m.FormularioTrabajo),
      },
      {
        path: 'trabajos/:id',
        loadComponent: () => import('./trabajos/detalle-trabajo').then((m) => m.DetalleTrabajo),
      },
      {
        path: 'albaranes',
        canActivate: [guardiaJefe],
        loadComponent: () => import('./albaranes/lista-albaranes').then((m) => m.ListaAlbaranes),
      },
      {
        path: 'albaranes/:id',
        canActivate: [guardiaJefe],
        loadComponent: () => import('./albaranes/detalle-albaran').then((m) => m.DetalleAlbaran),
      },
      {
        path: 'presupuestos',
        canActivate: [guardiaJefe],
        loadComponent: () =>
          import('./presupuestos/lista-presupuestos').then((m) => m.ListaPresupuestos),
      },
      {
        // También /presupuestos/nuevo: la misma ficha, empezando ya en edición.
        path: 'presupuestos/:id',
        canActivate: [guardiaJefe],
        loadComponent: () =>
          import('./presupuestos/detalle-presupuesto').then((m) => m.DetallePresupuesto),
      },
      {
        path: 'configuracion',
        canActivate: [guardiaJefe],
        loadComponent: () => import('./configuracion/configuracion').then((m) => m.Configuracion),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
