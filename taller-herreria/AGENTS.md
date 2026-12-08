# AGENTS.md — Taller de Herrería

Contexto del proyecto para agentes de IA que trabajen sobre este repositorio.
Léelo entero antes de proponer cambios: contiene decisiones de diseño ya cerradas
que **no deben revertirse sin preguntar**.

---

## 1. Qué es este proyecto

Aplicación de gestión para un **taller de herrería de tres trabajadores más el jefe**.
Registra **pedidos** que llegan, **trabajos realizados** y **albaranes**, y además
**presupuestos** (lo que podría costar un trabajo, para dárselo al cliente antes).

Arquitectura: **API REST** con toda la lógica de negocio en el servidor y el cliente
separado (una PWA en Angular, en la carpeta hermana `taller-pwa/`, que se empaqueta
dentro del jar del backend — ver §7).

### Entorno de despliegue (condiciona muchas decisiones)

- El servidor es un **mini-PC físico dentro del taller**. No hay nube.
- **Se enciende solo al dar corriente** por la mañana ("cuando se encienden los plomos"):
  BIOS configurada con *Restore on AC Power Loss = Power On*, y los servicios se lanzan
  solos al arrancar.
- Tablet y servidor se comunican por la **red local**. El taller **sí tiene línea de
  internet** en el router (se usa para instalar y actualizar el servidor), pero la
  aplicación **no depende de ella para nada**: si la línea se cae, el taller sigue
  trabajando igual. Mantenlo así.
- **Se apaga cada día** al bajar los plomos, y por eso las sesiones de usuario se guardan
  en base de datos (ver §5): así nadie tiene que volver a identificarse cada mañana.
- **No hay SAI ni copias de seguridad automáticas.** Es una decisión del dueño del
  proyecto, tomada a conciencia; el porqué y sus consecuencias están en §8. La rutina
  acordada para apagar es **pulsar el botón del mini-PC y esperar** a que se apague antes
  de cortar la corriente: una pulsación corta hace un apagado limpio.

---

## 2. Stack

| Capa | Tecnología |
|---|---|
| Backend | Java 21 + Spring Boot 3.4 + Maven |
| Base de datos | PostgreSQL 17 en Docker |
| Cliente | PWA en Angular 22 + Angular Material (carpeta `taller-pwa/`) |
| Documentos | PDF: plantilla HTML con Thymeleaf + openhtmltopdf (no Word — ver §8) |
| Servidor | Ubuntu + systemd: base de datos y aplicación (carpeta `infra/`) |

### Particularidades del entorno de desarrollo

- **Maven no está instalado.** Usa siempre el wrapper: `.\mvnw.cmd` en Windows,
  `./mvnw` en Linux/Mac. Nunca sugieras `mvn` a secas.
- **PostgreSQL corre en el puerto 5433**, no en el 5432. La máquina de desarrollo tiene
  un PostgreSQL nativo ocupando el 5432. `docker-compose.yml` mapea `"5433:5432"` y
  `application.yml` apunta al 5433; deben coincidir siempre.
- **La URL de la BD usa `127.0.0.1`, no `localhost`.** En Windows `localhost` resuelve
  primero a `::1` (IPv6), donde hay un relay de WSL escuchando, y la conexión acaba en
  un PostgreSQL que no es el del contenedor. El síntoma es un
  `password authentication failed` desconcertante. No lo cambies a `localhost`.
- La máquina de desarrollo es **Windows**; el destino final es **Linux**.
- Las pruebas manuales de la API se hacen con **Postman**.

### Arranque

Desarrollo, tres cosas a la vez:

```
docker compose up -d          # PostgreSQL (carpeta taller-herreria)
.\mvnw.cmd spring-boot:run    # API en el 8080. NO compila la PWA: arranca al instante
npm start                     # PWA en el 4200 (carpeta taller-pwa)
```

Empaquetar para el taller, un único jar con la PWA dentro:

```
.\mvnw.cmd package            # -> target/herreria-0.0.1-SNAPSHOT.jar
java -jar target\herreria-0.0.1-SNAPSHOT.jar
```

`docker compose down` para parar. **Nunca sugieras `down -v`** sin avisar de forma
explícita: borra el volumen y con él todos los datos.

**Antes de `package`, para `ng serve`.** `npm ci` borra `node_modules` entero, y si el
servidor de desarrollo está en marcha tiene `esbuild.exe` abierto: en Windows eso da un
`EPERM: operation not permitted` que no dice en ningún momento cuál es la causa real.

---

## 3. Estructura del código

Organización **por funcionalidad**, no por capa. Cada entidad tiene su carpeta con todo
lo suyo dentro:

```
src/main/java/com/taller/herreria/
├── HerreriaApplication.java
├── cliente/     Cliente y su CRUD. Lo mantiene el jefe desde Ajustes
├── trabajador/  Trabajador y su CRUD. Igual que cliente
├── catalogo/     Catálogo de materiales y sus familias. Lo mantiene el jefe
├── material/    Líneas de material de trabajos, albaranes y presupuestos;
│                LineasMaterial (las reglas para construirlas desde el catálogo) y
│                Coste (la cuenta del albarán y del presupuesto), cada una en un sitio
├── pedido/      Pedido, Repository, Service, Controller, dto/
├── trabajo/     Trabajo, Repository, Controller, dto/ y el servicio partido: TrabajoService
│                (ciclo borrador -> enviado), DatosTrabajo (aplicar el formulario),
│                FirmaTrabajo, FotosTrabajo, PdfTrabajo, RespuestaTrabajo y
│                PermisosTrabajo (la regla "enviado = solo el jefe", en un sitio)
├── albaran/     Albaran, Repository, 2 Controllers, dto/ y el servicio partido en cinco:
│                AltaAlbaran (crear desde trabajos), AlbaranService (consultar,
│                editar, borrar y firma), FotosAlbaran, PdfAlbaran y RespuestaAlbaran
│                (respuesta de la API, con el coste de material/Coste)
├── presupuesto/ Presupuesto, Repository, Controller, dto/, PresupuestoService (crear,
│                guardar, borrar), PdfPresupuesto y RespuestaPresupuesto
├── documento/   GeneradorPdf, Documento y RespuestaPdf (los comparten las tres)
├── foto/        Foto, FotoRepository y ValidadorImagen (los comparten las tres)
├── config/      Configuracion: el contador de albaranes
├── comun/       Transversal: manejo de errores, CORS, reenvío de la PWA y
│                RecuentoDocumentos (el "tiene 2 pedidos, 1 trabajo" al no poder borrar)
└── seguridad/   Usuario, TokenAcceso, filtro, SecurityConfig, AuthService

src/main/resources/db/migration/          Migraciones de Flyway (V1__, V2__…)
src/main/resources/templates/documentos/  Plantillas HTML de los PDF
```

El cliente vive fuera del proyecto Maven, en `Taller/taller-pwa/`:

```
taller-pwa/src/app/
├── nucleo/          sesión, API, interceptores, guardias, fotos, descargas,
│                   borrador local, maestros (clientes y trabajadores en caché) y
│                   numeros (aNumero/aTexto/redondear: los números se teclean con coma),
│                   busqueda (normalizar/contiene: cómo se busca en toda la app) y
│                   precios-catalogo (los precios del catálogo, solo para el jefe)
├── comun/           fotos, galería, confirmaciones, lienzo de firma, appSrcSeguro,
│                   selectorCliente (buscar o desplegar), selectorMaestro (desplegable
│                   del trabajador), paginacion, filasMateriales (líneas con "+"),
│                   tarjetaFotos (la tarjeta de fotos de las tres fichas), estadoVacio
│                   (lo que se ve cuando una lista no tiene nada), coste-en-vivo (la
│                   cuenta del servidor repetida mientras se teclea, para albarán y
│                   presupuesto) y la función confirmar() de dialogo-confirmar
├── armazon/         barra superior, aviso de sin red y navegación según el rol
├── sesion/          pantalla de login
├── pedidos/         listado, alta y ficha
├── trabajos/        listado con filtro por estado y cliente, selección múltiple
│                   para unificar, alta a medias y ficha con envío; la ficha delega en
│                   firma-del-trabajo, albaran-del-trabajo, para-enviar (qué falta) y
│                   borrado-del-trabajo (la pregunta antes de borrar, con su albarán);
│                   campos-del-trabajo lee horas y vacíos para el alta y la ficha
├── albaranes/       listado con pestañas Todos / Sin facturar / Facturados y filtro
│                   por cliente, ficha con precios que delega en firma-del-albaran y
│                   facturacion-del-albaran, y generación desde uno o varios trabajos;
│                   facturado.ts (la etiqueta y el aviso de "ya facturado") y
│                   origen-del-albaran (de qué trabajos salió, y si ya se borraron)
├── presupuestos/    listado y una sola ficha para crear (/presupuestos/nuevo), ver,
│                   editar, descargar y borrar; campos-del-presupuesto (fecha de hoy,
│                   qué falta, nombre del PDF)
└── configuracion/   Ajustes, en una sola página: clientes con buscador y páginas de 15,
                    trabajadores, familias, catálogo (por familia o todas, con buscador
                    y páginas de 15), contador de albaranes y contraseña
```

Y fuera de los dos proyectos, en la raíz del repositorio:

```
DESPLIEGUE.md   Guía paso a paso para montarlo en el taller (necesita el hardware)
infra/
└── systemd/    Dos unidades encadenadas: la base de datos y la aplicación
```

Capas y responsabilidades:

- **Controller** — solo traduce HTTP. No lleva lógica de negocio.
- **Service** — todas las reglas de negocio. Es donde va lo importante.
- **Repository** — acceso a datos vía Spring Data JPA.
- **DTOs** — `record` de Java, en el subpaquete `dto/` de cada entidad.
  Las entidades JPA **nunca** se exponen directamente en la API.

### Convenciones

- **El dominio se nombra en castellano** (`Pedido`, `Trabajo`, `Albaran`, `trabajador`,
  `descripcion`, `esBorrador()`). Manténlo. No traduzcas a inglés.
- Los errores se lanzan con `ResponseStatusException` y **mensajes en castellano**
  pensados para que un humano los entienda. `comun/ManejadorErrores` los convierte en
  un JSON uniforme (`RespuestaError`). **Sin ese manejador el mensaje no viaja**: por
  defecto Spring Boot usa `server.error.include-message: never`.
- Las entidades tienen constructor `protected` vacío (requisito de JPA) y setters solo
  para los campos que de verdad son editables.
- Comentarios en castellano, explicando el *porqué* de las reglas de negocio.

### Formato de error de la API

Todas las respuestas de error, incluidas las de seguridad, tienen esta forma:

```json
{
  "momento": "2026-09-07T20:43:00.14",
  "codigo": 400,
  "error": "Bad Request",
  "mensaje": "No se puede enviar: faltan campos por rellenar: cliente, horas",
  "ruta": "/api/trabajos/3/enviar",
  "campos": { "contrasena": "indique la contraseña" }
}
```

`campos` solo aparece cuando el fallo viene de una validación `@Valid`.
Los rechazos por token o permiso **no** pasan por `ManejadorErrores` (ocurren en la
cadena de filtros, antes del controlador): se generan en `SecurityConfig`, que escribe
el mismo formato a mano. Si cambias uno, cambia el otro.

---

## 4. Modelo de datos y reglas de negocio

Estas reglas fueron acordadas explícitamente. **No las cambies por iniciativa propia.**

### Pedido

Campos: `fecha`, `trabajador`, `cliente`, `descripcion`, fotos.

- La **fecha es automática** (la pone el servidor al crear). Columna `updatable = false`:
  no se teclea ni se edita nunca.
- El resto de campos se rellenan a mano y son obligatorios al crear.
- **No tiene relación con Trabajo.** Son entidades sueltas a propósito; el pedido no se
  "convierte" en trabajo. No añadas esa relación.

### Trabajo (trabajo realizado)

Campos: `estado`, `fecha`, `cliente`, `trabajador`, `descripcion`, `materiales`, `horas`, fotos.

- Ciclo **BORRADOR → ENVIADO**. Nace como borrador y **puede guardarse a medias**: al
  crear y al editar un borrador, todos los campos son opcionales. Es el caso de uso
  "empiezo hoy y lo termino otro día".
- **La fecha se estampa solo al enviar**, no al crear. Mientras es borrador, va vacía.
- La **validación de completitud ocurre en el envío**, no antes: `enviar()` comprueba que
  estén cliente, trabajador, descripción, materiales y horas, y si falta algo devuelve la
  lista exacta de lo que falta.
- No se puede enviar dos veces (segundo intento → 409).
- `materiales` es una **lista de líneas** (nombre + cantidad), no un texto libre.
  Cambió al añadir los precios: con "2 m de perfil, 4 tornillos" en una sola cadena
  no hay nada que multiplicar ni que sumar al unificar varios trabajos. La cantidad
  es `BigDecimal` con 2 decimales, igual que las horas. Viven en la tabla `materiales`
  con el mismo esquema que las fotos (`origenTipo` + `origenId`).
- `horas` es **`BigDecimal` con 2 decimales**: decimal exacto, sin errores de redondeo al
  sumar. Acepta enteros (3 → 3.00). **No lo cambies a `double` ni a `float`.**

### Albaran

Campos: `numero`, `fecha`, `cliente`, `dniCliente`, `trabajadores` (varios),
`descripcion`, `materiales` con precio, `horas`, `precioHora`, `importeExtra`,
`incluirTotal`, `firma`,
`trabajoIds` (con `trabajosBorrados`), fotos, `facturado` y `numeroFactura`.

- **Nace siempre de un Trabajo ENVIADO**, nunca desde cero y nunca desde la tablet.
  Endpoint: `POST /api/trabajos/{id}/albaran`.
- Relación **varios a uno**: un albarán puede unificar VARIOS trabajos del mismo
  cliente (tabla `albaran_trabajos`). Un trabajo, eso sí, sigue pudiendo estar en un
  solo albarán —restricción única sobre `trabajo_id`—, que es lo que impide facturar
  dos veces lo mismo.
- Al unificar: descripciones concatenadas por fecha, trabajadores sin repetir, horas
  sumadas y materiales del mismo nombre agrupados sumando cantidades. El cliente es
  el único campo que no se puede mezclar: mezclarlo daría un albarán que no es de
  nadie, y se rechaza con 400.
- Es una **copia instantánea (snapshot)**, no una referencia viva. Al crearlo se copian
  cliente, trabajador, descripción y **también las fotos** (como fotos propias del albarán).
  Editar el albarán después **no debe afectar al trabajo original**. Esto es deliberado:
  preserva la integridad histórica del documento.
- **Un trabajo se puede borrar aunque esté en un albarán** (migración V10, pedido por
  el taller; antes daba 409 y había que borrar primero el albarán). Como el albarán es
  una copia, **no cambia**: ni sus datos, ni sus fotos, ni su firma, ni su PDF. Su fila
  en `albaran_trabajos` **se conserva** (V10 quitó la clave foránea hacia `trabajos`),
  así que la ficha sigue diciendo de dónde salió, con el borrado marcado: «Salió del
  trabajo nº 12 (ya borrado).» o «Unifica 3 trabajos (nº 12 ya borrado, 15, 18).»
  (`trabajosBorrados` en la respuesta; `albaranes/origen-del-albaran.ts`). Antes de
  borrar, la ficha del trabajo **avisa** en el mismo diálogo de borrar: en qué albarán
  está, si está facturado y con qué factura, y que el albarán no cambia
  (`trabajos/borrado-del-trabajo.ts`). Solo le pasa al jefe: un trabajo en un albarán
  está enviado.
- `dniCliente` **ya no se guarda en el albarán**: se lee del cliente al responder y al
  generar el PDF (migración V7). Antes lo tecleaba el jefe en cada albarán. No se
  genera un albarán de un cliente sin DNI (400, antes de gastar número de la serie).
- La **fecha es elegida** por el jefe (no automática). Si no se indica, se usa la de hoy,
  y sigue siendo editable después.
- `firma` es una imagen (la firma del cliente), guardada en la propia entidad.
- **Facturación** (migración V9, pedida por el taller): `facturado` y
  `numeroFactura`, información **interna que NO sale en el PDF**. El número es texto
  libre ("F-2026/031"), **opcional** (se puede marcar facturado y apuntarlo después) y
  **no es único**: una factura puede juntar varios albaranes. Se guarda con su propia
  operación, `PUT /api/albaranes/{id}/facturacion` (`FacturacionAlbaran`), aparte de
  la edición: no toca el documento, y fuera del PATCH se puede quitar el número. Al
  desmarcar facturado, el número se borra. En la PWA va en la tarjeta «Facturación»
  de la ficha (`albaranes/facturacion-del-albaran`), sin pasar por el lápiz, con
  "Sin cambios" / Cancelar + Guardar. La lista de albaranes tiene pestañas **Todos /
  Sin facturar / Facturados** (con la cifra de los sin facturar) y la etiqueta
  «Facturado · F-2026/031». Un albarán facturado **se puede editar y borrar, pero
  preguntando** (decidido con el taller): al guardar sale un diálogo con la factura, y
  al borrar el aviso va en el mismo diálogo de borrar (`albaranes/facturado.ts`).
- **Filtro por cliente en Trabajos**: en las **tres pestañas** (Todos, Sin terminar,
  Enviados) y para **los dos roles**, y solo ofrece los clientes que tienen algún
  trabajo **en la pestaña elegida** (decidido con el taller; antes estaba solo en
  Enviados, solo para el jefe y con todos los clientes). Si una pestaña no tiene
  trabajos con cliente, el filtro no sale. Al cambiar de pestaña el cliente elegido se
  queda si tiene trabajos en la nueva; si no, vuelve a "Todos los clientes".
- **Filtro por cliente en Albaranes**, igual (pedido por el taller): solo ofrece los
  clientes con algún albarán **en la pestaña elegida** (Todos / Sin facturar /
  Facturados), sin ninguno no sale, y "Todos los clientes" lo quita; al cambiar de
  pestaña, el cliente se queda si tiene albaranes en la nueva. Solo lo ve el jefe,
  como toda la sección.
- En la PWA, el albarán unificado se prepara en **Trabajos → Enviados filtrando por
  un cliente** (solo el jefe). Mientras no hay cliente elegido, debajo del filtro lo
  explica: "Para generar un albarán unificado es necesario filtrar por cliente"
  (pedido por el taller; el aviso es la entrada `ayuda` de `selectorCliente`). Con un
  cliente elegido salen casillas, y **la casilla marca** el trabajo para el albarán
  mientras que **tocar el resto de la tarjeta lo abre** para editarlo, igual que sin
  filtro (decidido con el taller: antes, con filtro, tocar la tarjeta solo marcaba y
  no había forma de abrir el trabajo). La etiqueta gris **«Ya en un albarán»** solo la
  ve el jefe: en la tablet el trabajo sale sin ella.

### Clientes y trabajadores

- Son **entidades**, no texto tecleado. Los mantiene el jefe desde Ajustes.
- Pedidos, trabajos y albaranes los **referencian**, así que renombrar uno se
  refleja en todos sus documentos, **incluidos albaranes ya firmados**. Es la
  excepción a que el albarán sea una instantánea, y es deliberada: sirve para
  corregir erratas. El resto de campos siguen siendo copia.
- **No se borran si tienen documentos**: 409 diciendo cuántos pedidos, trabajos y
  albaranes tiene, para saber dónde mirar.
- Nombres únicos sin distinguir mayúsculas. El problema que resolvían era tener al
  mismo cliente escrito como "Seica", "seica" y "SEICA " sin forma de agrupar sus
  trabajos, que es justo lo que hace falta para el albarán unificado.
- El GET lo pueden hacer los dos roles (la tablet puebla sus desplegables); crear,
  editar y borrar es solo del jefe.
- **El cliente lleva DNI, obligatorio** (V7). Se escribe al crearlo en Ajustes y sus
  albaranes lo leen de ahí: corregirlo lo corrige en **todos** sus albaranes, igual
  que el nombre (decidido así). `cliente/Dni` lo limpia (mayúsculas, sin espacios,
  puntos ni guiones) y lo comprueba: DNI y NIE **con su letra**, CIF tal cual (sin
  calcular el control, decidido). Un DNI de 7 cifras se rellena con un cero. Único:
  dos clientes con el mismo DNI son el mismo dado de alta dos veces (409).
- La columna admite nulo solo por los clientes anteriores a V7. **Un cliente sin DNI
  no se puede ELEGIR** en un pedido, trabajo o albarán (`ClienteService.paraElegir`,
  400), salvo que el documento ya lo tuviera: los formularios mandan el cliente
  aunque no cambie, y no se debe bloquear la edición de lo antiguo. En la PWA sale
  en gris con "(falta el DNI)" (`soloConDni` en `selectorCliente`, solo en
  formularios; los filtros lo muestran normal) y en Ajustes con "Falta el DNI".
- **Elegir un cliente = buscar o desplegar**, en el mismo campo (`comun/selector-cliente`,
  un `mat-autocomplete`): con ~270 clientes, deslizar no basta. Igual que el material:
  lo escrito tiene que estar **contenido** en el nombre, sin mayúsculas ni tildes
  ("perez" encuentra "Pérez"), y la flecha despliega la lista entera. El valor solo
  cambia al **tocar** un cliente; si se escribe y se sale sin elegir, el campo vuelve a
  enseñar el que había. El trabajador sigue con desplegable (`selectorMaestro`): son
  dos, decidido así. La forma de buscar está en `nucleo/busqueda` y la comparten
  clientes, materiales y los buscadores de Ajustes.
- **Ajustes, todo en una página** (se probaron pestañas y el taller prefirió una sola
  página). Lo que la mantiene manejable es que las listas largas van **por páginas de
  15** (decidido con el taller; antes eran 20). El número sale de una sola constante,
  `POR_PAGINA` en `comun/paginacion.ts`, que usan las dos listas: cámbialo ahí y no
  en cada lista. Son clientes, con buscador por nombre o DNI (sin puntos ni
  guiones) y el filtro "Solo los que no tienen DNI"; y materiales, que se ven **todos o
  los de una familia** ("Todas las familias" en el desplegable) con un buscador que
  filtra dentro de lo que se ve. Con "Todas", cada material lleva la etiqueta de su
  familia, y para AÑADIR hay que elegir antes la familia. El número de páginas crece
  solo con los datos.
- **Toda edición en Ajustes pregunta antes de guardar** (decidido con el taller), con
  `confirmar()` de `comun/dialogo-confirmar` y un mensaje que dice qué afecta: cliente y
  trabajador cambian en todos sus documentos, también los albaranes firmados; un
  material o una familia no cambian nada ya hecho; la numeración mueve la serie; la
  contraseña cierra todas las sesiones. Borrar ya preguntaba. Dar de alta no pregunta.
- **Se edita en el sitio**: al pulsar el lápiz, la fila se convierte en el recuadro de
  edición en su misma posición (también la de un material, cuyo formulario es una
  `ng-template` que usan la fila y "Añadir material"; este va arriba, justo debajo de
  la familia y el buscador, que es donde se elige en qué familia se añade). Lo que
  se edita va en `.recuadro-edicion` (global, en `styles.scss`): el verde suave del
  apartado activo de la barra de abajo (`secondary-container`) y un borde fino. Se
  probó un verde más intenso y el taller lo prefirió más discreto. Cada paginación lleva
  su nombre (`etiqueta`: "Páginas de clientes", "Páginas de materiales"): hay dos en la
  misma página y las pruebas, y los lectores de pantalla, tienen que distinguirlas.
- **El DNI no se manda a la tablet**: `GET /api/clientes` lleva solo `tieneDni`, y
  `GET /api/clientes/con-dni` (con el DNI) es del jefe. Mismo criterio que los
  precios del catálogo: dos URLs, y el reparto lo decide `SecurityConfig`.

### Catálogo de materiales

- Los materiales **ya no se teclean**: se eligen de un catálogo que mantiene el jefe
  en Ajustes, agrupado por **familias**. Cada material lleva **unidad** (m, ud, kg…).
- **Solo del catálogo**: una línea nueva sin `catalogoId` se rechaza con 400. La única
  excepción son las líneas que YA existían sin catálogo en ese mismo documento
  (anteriores a él, o cuyo material se borró): se conservan, para no bloquear la
  edición de trabajos antiguos, sin abrir la puerta a teclear materiales nuevos. Lo
  hace `material/LineasMaterial`, que comparten trabajos, albaranes y presupuestos.
- Precio total **por unidad** = precio + precio · extra% + transporte, a dos
  decimales. El transporte es por unidad (decidido): en el albarán se multiplica por
  la cantidad.
- **Se COPIA, no se enlaza.** Nombre, unidad y (en el albarán) precio se copian a la
  línea. Si el catálogo cambia, un albarán ya entregado no cambia su total: se cobró
  a otro precio. Es lo contrario que con el cliente, y con razón: un nombre mal
  escrito es un error que conviene corregir en todas partes; un precio de hace un
  mes era correcto. El precio se toma del catálogo al crear el albarán, y el jefe
  puede ajustarlo luego en esa línea.
- **Al elegir un material en una línea con precio** (albarán y presupuesto), la PWA
  pone el precio del catálogo al momento (`nucleo/precios-catalogo`, que lee
  `/api/catalogo/precios`, solo jefe), para que el total se vea mientras se prepara.
  Al cambiar de material se cambia también, porque el precio era del anterior. El
  servidor sigue poniendo el del catálogo si una línea llega sin precio.
- Borrar un material del catálogo **sí se permite** aunque se haya usado: la base
  deja `materiales.catalogo_id` a nulo y cada documento conserva su copia. Si se
  bloqueara como con los clientes, el catálogo acumularía para siempre todo lo usado.
  Una **familia** con materiales, en cambio, no se borra (409 diciendo cuántos).
- **La tablet no recibe precios**: `GET /api/catalogo` va sin ellos y
  `GET /api/catalogo/precios` es del jefe. Son dos URLs a propósito, no un `if` por
  rol en el controlador: así el reparto lo sigue decidiendo `SecurityConfig`.
- **Elegir un material = buscar o desplegar**, en el mismo campo (`comun/filas-materiales`,
  un `mat-autocomplete`, no un `mat-select`: con ~200 materiales desplegar y deslizar no
  basta). Al escribir salen los que **contienen** el texto en cualquier parte del nombre
  ("nill" → Tornillo, Anilla), sin distinguir mayúsculas ni tildes ("tuberia" encuentra
  "Tubería"), agrupados por familia. La flecha del campo borra la búsqueda a medias y
  despliega el catálogo entero. Texto escrito sin elegir de la lista **no cuenta** como
  material (lo avisa debajo del campo): sigue siendo "solo del catálogo". Delante de
  cada línea hay un desplegable de **familia** opcional: con una elegida, la lista y la
  búsqueda se quedan en ella; con "Todas", vuelve el catálogo entero. Solo filtra lo
  que se ve: no se guarda. En los dos desplegables de familia, "Todas" va como **0**
  y no como null: con null, `mat-select` lo trata como "sin elegir" y se queda en
  blanco (los ids empiezan en 1).

### Presupuesto

Campos: `fecha`, `cliente`, `descripcion`, `materiales` con precio, `horas`,
`precioHora`, `importeExtra`. Migración V8.

Decidido con el taller, y conviene no reabrirlo sin preguntar:

- **No depende de nada.** Se crea desde cero, desde su pestaña. No nace de un trabajo
  ni se convierte en él (como el pedido con el trabajo): no añadas esa relación.
- **Sin número, sin trabajador, sin firma y sin fotos.** Se probó a proponer una
  numeración solo interna y el taller prefirió que no la tuviera.
- **El cliente puede no tener DNI**: se busca con `ClienteService.buscarOFallar` y no
  con `paraElegir` (que lo exige). En la PWA el selector va sin `soloConDni`. En el PDF
  la línea del DNI solo sale si lo tiene.
- **El PDF lleva cliente, fecha, concepto (la descripción) y el TOTAL, siempre**: no hay
  casilla `incluirTotal`. El desglose de materiales y horas no se imprime, igual que en
  el albarán. El nombre del fichero es `presupuesto-<cliente>-<fecha>.pdf`, sin número.
- El coste es el mismo cálculo que el del albarán (`material/Coste`): no se guarda, se
  redondea línea a línea y el `importeExtra` admite negativo.
- Las líneas de material van en la tabla común con `origenTipo` PRESUPUESTO y **llevan
  precio**, como las del albarán (`OrigenTipo.llevaPrecio()`).
- Se guarda con **PUT** (sustituye todo) y no con PATCH: el formulario manda siempre
  todos los campos y así un campo vaciado (unas horas que ya no van) se guarda vacío.
  Con PATCH, nulo significa "no lo toques" y no habría forma de quitarlo. La fecha es
  la excepción: si no llega, se queda la que tenía.
- Un cliente con presupuestos **no se borra** (409 diciendo cuántos, con los demás
  documentos en `RecuentoDocumentos`).
- **Solo el jefe**: lleva precios. La tablet no ve la pestaña y la API le da 403.
- En la barra de abajo va **detrás de Pedidos**, a petición del taller: Pedidos ·
  Presupuestos · Trabajos · Albaranes · Ajustes. La app sigue abriéndose en Trabajos.

### Firma del cliente en el trabajo

- El trabajador la recoge en la obra, desde la tablet, **en borrador o ya enviado**.
- Rompe a propósito la regla de "trabajo enviado = solo el jefe", acotada: en un
  trabajo enviado el trabajador puede firmar **si aún no hay firma**, pero
  **sustituirla o quitarla es del jefe**. Si no, cualquiera podría cambiar una firma
  que el cliente ya puso.
- Un albarán de **un solo** trabajo **hereda** su firma. Uno **unificado no**: el
  cliente firmó cada visita, no el documento del mes con su total. Ese se firma de
  nuevo.

### Precios del albarán

- El jefe pone un precio a cada material y un precio a la hora. El coste **no se
  guarda en ninguna columna**: se calcula a partir de las líneas, las horas y el
  importe extra. Guardarlo obligaría a reescribirlo con cada cambio de precio, y
  bastaría un fallo para que el albarán dijera un total que no cuadra con sus
  propias líneas.
- Se redondea **línea a línea**, no solo al final: con cantidades decimales
  (12,5 m x 3,33 €) el producto tiene más de dos decimales, y redondeando solo el
  total no cuadraría si el cliente suma a mano lo que ve impreso.
- `importeExtra` admite negativo (es como se hace un descuento). El precio por hora
  y los de material, no.
- `incluirTotal` decide si el total sale en el PDF, y viene **desmarcado**. El
  desglose no se imprime nunca: solo puede salir el total.

### Numeración de albaranes — contador editable

- Serie **única y global** (no reinicia por año).
- Hay una fila única en `configuracion` con `proximoNumeroAlbaran`. Cada albarán nuevo
  toma ese valor y el contador avanza solo.
- El jefe puede **editar el número de un albarán concreto** y **ajustar el próximo número**
  (`PUT /api/config/proximo-numero-albaran`) para reencauzar la serie si algo salió mal.
  Esta capacidad de control manual es intencionada: no la sustituyas por un
  "máximo + 1" automático.
- El número es único a nivel de BD; los choques se detectan y devuelven 409.

### Fotos

- Las tres entidades admiten fotos: **5 en pedidos y trabajos, 15 en albaranes**
  (constante `MAX_FOTOS` de cada servicio). El albarán admite más porque al unificar
  junta las de varios trabajos, y tres visitas con cinco fotos no caben en cinco.
- Se guardan **dentro de PostgreSQL**, no en el sistema de ficheros. Decisión
  deliberada: así una sola copia de seguridad de la BD se lleva absolutamente todo.
- Tabla única `fotos` con `origenTipo` (PEDIDO/TRABAJO/ALBARAN) + `origenId`, con índice
  `idx_foto_origen` sobre ambas columnas.
- Borrar una entidad arrastra sus fotos.
- **Solo se admiten JPEG y PNG**, y se comprueban los **bytes de cabecera**, no la
  cabecera `Content-Type` que declara el cliente (es falsificable, y dejaba pasar
  `image/svg+xml`, que puede llevar scripts). Está centralizado en
  `foto/ValidadorImagen`. **El tipo MIME se deduce del contenido**: si el cliente
  declara `image/png` y envía un JPEG, se guarda y se sirve como `image/jpeg`.
- **Los listados NO deben traer las imágenes.** Usa `FotoRepository.idsPorOrigen(...)`,
  que proyecta solo los identificadores. El lazy en atributos básicos **no funciona**
  sin instrumentación de bytecode, que este proyecto no tiene.

### Cómo se almacenan las imágenes: `bytea`, nunca `@Lob`

`Foto.datos` y `Albaran.firma` son `byte[]` **sin `@Lob` y sin `fetch = LAZY`**, a
propósito. No lo cambies:

- Con `@Lob`, Hibernate mapea `byte[]` a **`oid` (large object)** en PostgreSQL, y
  entonces **borrar la fila no libera la imagen**: queda huérfana en `pg_largeobject`
  y la base de datos crece para siempre. Estaba ocurriendo: se encontraron 5 large
  objects huérfanos con la tabla `fotos` vacía. Ya está migrado a `bytea` y verificado
  (borrar una foto deja `pg_largeobject_metadata` en 0).
- Con `fetch = LAZY` tampoco: no funciona sin el plugin de instrumentación, y si se
  añadiera ese plugin **rompería las descargas** (`GET /api/albaranes/{id}/firma` y las
  tres de foto), porque con `open-in-view: false` el controlador lee los bytes fuera de
  la transacción y saltaría `LazyInitializationException`.

Nota sobre copias de seguridad: un `pg_dump` normal **sí** incluye los large objects
por defecto (comprobado), así que el problema del `oid` nunca fue la copia de
seguridad, sino la fuga de espacio. Con `bytea` las imágenes viajan dentro del `COPY`
de la tabla, y los volcados selectivos (`pg_dump -t fotos`) también las llevan.

**Requisito para la PWA:** las fotos deben **redimensionarse en el cliente** antes de
subirlas (algo así como 1600 px de ancho). Una foto de tablet pesa 4-8 MB; sin reducir,
cinco fotos por trabajo llenan la base de datos del taller en poco tiempo. Se decidió
hacerlo en el cliente y no en el servidor.

---

## 5. Autenticación y permisos

**Dos cuentas, no más.** No hay registro de usuarios ni gestión de altas.

| Cuenta | Rol | Uso |
|---|---|---|
| `tablet` | TRABAJADOR | Compartida por los tres trabajadores, en la tablet |
| `jefe` | JEFE | Ordenador del jefe. Acceso total |

- Contraseñas iniciales `tablet123` / `jefe123`, **provisionales**: hay que cambiarlas con
  `PUT /api/password` al poner el sistema en marcha.
- Hash **BCrypt**. Nunca en claro.
- **Sesión por token guardado en base de datos** (tabla `tokens_acceso`), enviado como
  `Authorization: Bearer <token>`.
  **Por qué en BD y no en memoria:** el servidor del taller se apaga cada noche; así las
  sesiones sobreviven al reinicio y nadie tiene que volver a hacer login cada mañana.
  **No lo cambies a sesiones en memoria ni a JWT sin estado.**
- La sesión **no caduca**; dura hasta que se hace logout explícito. Es intencionado: se
  busca la mínima fricción posible en el taller.
- **No hay trazabilidad de quién hizo qué.** Es una decisión consciente (son tres personas
  y no la necesitan). No añadas campos de auditoría tipo `creadoPor` sin preguntar.

### Reparto de permisos

Solo JEFE:
- Todo lo de albaranes, incluida su creación desde un trabajo.
- Todo lo de presupuestos (`/api/presupuestos/**`).
- La configuración del contador (`/api/config/**`).
- Editar y borrar pedidos (PATCH y DELETE sobre `/api/pedidos/**`).
- Los documentos PDF de las tres entidades. Los de albarán ya entran por la
  regla de `/api/albaranes/**`; los de pedido y trabajo están nombrados aparte
  en `SecurityConfig` porque el resto de esas rutas sí las ve el trabajador.

Ambos roles:
- Crear y consultar pedidos.
- Todo el ciclo de trabajos: crear, editar borradores, enviar, descartar borradores.

**Regla de edición por estado (importante):** en cuanto una entidad se finaliza y se envía,
pasa a ser territorio del jefe.
- Pedido: nace ya finalizado → el trabajador lo crea, pero editarlo es cosa del jefe.
  Eso incluye **borrar sus fotos**: el pedido no tiene estado borrador, así que si el
  trabajador sube una foto movida tiene que pedírselo al jefe. Es intencionado.
- Trabajo BORRADOR: el trabajador lo edita libremente.
- Trabajo ENVIADO: solo el jefe puede editarlo, borrarlo o tocar sus fotos.

**Regla de campos vacíos en los PATCH:** un PATCH solo ignora los campos ausentes
(`null`), así que había que decidir qué hacer con `""` o `"   "`.
- **Trabajo BORRADOR**: la cadena en blanco se guarda como `null`. Vaciar un campo a
  medio rellenar es legítimo, y así `camposQueFaltan()` lo detecta al enviar.
- **Trabajo ENVIADO, Pedido y Albarán**: se rechaza con 400. Son documentos ya cerrados
  y no pueden quedar incompletos.

Esta última regla **no se puede expresar solo con la URL** (depende del estado del objeto),
por eso vive en `PermisosTrabajo.exigirJefeSiEnviado()` y no en `SecurityConfig`. Si añades
operaciones nuevas sobre trabajos, aplícala también.

---

## 6. API

Raíz `/api`. Convenciones: `PATCH` para ediciones parciales (solo se tocan los campos
informados), sub-recursos para fotos, y operaciones de negocio como endpoints propios
cuando tienen reglas asociadas (p. ej. `enviar`, en vez de un PATCH del campo estado).

```
POST   /api/login                     abierto
POST   /api/logout
PUT    /api/password

GET    /api/clientes                  ambos roles — sin DNI, solo tieneDni
GET    /api/clientes/con-dni          JEFE — con el DNI, para Ajustes
POST   /api/clientes                  JEFE — nombre y DNI, los dos obligatorios
PUT    /api/clientes/{id}              JEFE — nombre y DNI; propagan a sus documentos
DELETE /api/clientes/{id}              JEFE — 409 si tiene documentos
GET    /api/trabajadores               ambos roles
GET    /api/familias-material          ambos roles
POST   /api/familias-material          JEFE
PUT    /api/familias-material/{id}     JEFE
DELETE /api/familias-material/{id}     JEFE — 409 si tiene materiales
GET    /api/catalogo                   ambos roles — SIN precios
GET    /api/catalogo/precios           JEFE — con precio, extra, transporte y total
POST   /api/catalogo                   JEFE
PUT    /api/catalogo/{id}              JEFE
DELETE /api/catalogo/{id}              JEFE — se permite aunque se haya usado
POST   /api/trabajadores               JEFE
PUT    /api/trabajadores/{id}          JEFE
DELETE /api/trabajadores/{id}          JEFE — 409 si tiene documentos

POST   /api/pedidos                   crear (fecha automática)
GET    /api/pedidos
GET    /api/pedidos/{id}
GET    /api/pedidos/{id}/pdf          JEFE
PATCH  /api/pedidos/{id}              JEFE
DELETE /api/pedidos/{id}              JEFE
POST   /api/pedidos/{id}/fotos        multipart, campo "fotos", máx 5
GET    /api/pedidos/{id}/fotos/{fid}
DELETE /api/pedidos/{id}/fotos/{fid}  JEFE

POST   /api/trabajos                  crear borrador (campos opcionales)
GET    /api/trabajos?estado=borrador|enviado&clienteId=N
GET    /api/trabajos/{id}
GET    /api/trabajos/{id}/pdf         JEFE
PATCH  /api/trabajos/{id}             enviado → solo JEFE
POST   /api/trabajos/{id}/enviar      valida completitud + estampa fecha
DELETE /api/trabajos/{id}             enviado → solo JEFE; también si está en un albarán
PUT    /api/trabajos/{id}/firma       firmar: tablet si borrador o sin firma; si no, JEFE
GET    /api/trabajos/{id}/firma
DELETE /api/trabajos/{id}/firma       borrador: ambos; enviado: JEFE
POST   /api/trabajos/{id}/fotos
GET    /api/trabajos/{id}/fotos/{fid}
DELETE /api/trabajos/{id}/fotos/{fid}

POST   /api/trabajos/{id}/albaran     JEFE — albarán desde UN trabajo
POST   /api/albaranes/unificado       JEFE — albarán desde VARIOS del mismo cliente
GET    /api/albaranes                 JEFE
GET    /api/albaranes/{id}            JEFE
GET    /api/albaranes/{id}/pdf        JEFE — el documento que se imprime
PATCH  /api/albaranes/{id}            JEFE — incluido el número
DELETE /api/albaranes/{id}            JEFE
PUT    /api/albaranes/{id}/facturacion  JEFE — { facturado, numeroFactura }; no sale en el PDF
PUT    /api/albaranes/{id}/firma      JEFE — multipart, campo "firma"
GET    /api/albaranes/{id}/firma      JEFE
POST   /api/albaranes/{id}/fotos      JEFE
GET    /api/albaranes/{id}/fotos/{fid}  JEFE
DELETE /api/albaranes/{id}/fotos/{fid}  JEFE

GET    /api/presupuestos              JEFE
POST   /api/presupuestos              JEFE — desde cero; sin fecha, la de hoy
GET    /api/presupuestos/{id}         JEFE
PUT    /api/presupuestos/{id}         JEFE — lo sustituye entero (ver Presupuesto)
DELETE /api/presupuestos/{id}         JEFE
GET    /api/presupuestos/{id}/pdf     JEFE — cliente, fecha, concepto y total

GET    /api/config/proximo-numero-albaran   JEFE
PUT    /api/config/proximo-numero-albaran   JEFE
```

---

## 7. La PWA (`taller-pwa/`)

Angular 22 con Material, componentes standalone, **signals** y **zoneless** (sin
zone.js). Sin NgRx: para esta aplicación sería sobreingeniería.

### Cómo llega al taller

Se empaqueta **dentro del jar de Spring Boot** y se sirve desde el propio backend.
Un solo servicio en el mini-PC, sin nginx que mantener en una máquina sin pantalla.
La tablet y el equipo del jefe abren `http://<ip-fija>:8080`.

**Matiz importante, descubierto al preparar el despliegue:** por `http://` a una IP
**no se puede instalar como PWA de verdad ni se registra el service worker**. Los
navegadores solo tratan como origen seguro `localhost` y `https://`. La aplicación
funciona entera (pedidos, trabajos, albaranes, fotos y firma); lo que no hay es
instalación real ni caché de la aplicación, así que en la tablet se usa "Añadir a
pantalla de inicio". Para tenerlas haría falta un certificado propio para la IP fija
instalado en los dos aparatos. Está explicado en `DESPLIEGUE.md` §10.

Consecuencia: en producción cliente y API comparten origen, así que **el CORS de
`comun/ConfiguracionCors` no llega a usarse**. En desarrollo tampoco, porque
`ng serve` usa el proxy de `proxy.conf.json`. Se mantiene como red de seguridad por
si algún día se sirve la PWA desde otro sitio, pero no es una pieza activa.

`comun/ReenvioPwa` devuelve `index.html` para cualquier ruta que no sea un fichero
real ni empiece por `api/`. Sin eso, recargar (F5) estando en `/trabajos/5` daría 404,
igual que abrir un favorito o reabrir la PWA instalada.

### Reglas que no se deben romper

- **Un componente con sus propios campos no se registra en el `<form>` del padre.**
  `filasMateriales` lleva `[ngModelOptions]="{ standalone: true }"` en cada input.
  Sin eso Angular suelta un `NG01354` por pulsación: un `ngModel` dentro de un
  componente hijo no puede engancharse al formulario del padre. Como las filas
  llevan su estado y emiten por `(cambio)`, no tienen nada que registrar.
- **Las filas de materiales NO se realimentan desde el padre.** Las líneas
  iniciales se leen una sola vez en `ngOnInit`. Si el padre devolviera la lista ya
  convertida a número en cada pulsación, un "2," a medio escribir volvería como
  "2" y sería imposible teclear decimales.
- **En un FORMULARIO no ofrezcas opción de vaciar un desplegable.** La tuvo
  ("(sin asignar)") y era mentira: el PATCH interpreta un id nulo como "no toques
  este campo", así que elegirla no vaciaba nada.
  **En un FILTRO sí hace falta**, y significa otra cosa: "todos". Para eso está
  `opcionTodos` en `selectorCliente`, que solo debe usarse en filtros. Al quitar la
  opción de los formularios se perdió también en el filtro de Enviados y no había
  forma de volver a ver los trabajos de todos los clientes.
- **Los colores salen del logotipo.** `src/_theme-colors.scss` se generó con
  `ng generate @angular/material:theme-color` a partir de #00460A (verde oscuro,
  principal) y #6EA028 (lima, terciario). **No se edita a mano**: si cambia el
  logo, se vuelve a generar. La barra superior usa el verde exacto del logo
  (`--taller-verde-logo`); el resto, los tonos que deriva Material, que garantizan
  el contraste.
- **El icono de la app es solo el símbolo**, no el logo entero: a 48 px el texto
  "NICOLÁS MORENO" es una mancha. Los iconos de `public/icons` se recortan del logo
  automáticamente. El logo completo va en el login, con `mix-blend-mode: multiply`
  para que su fondo blanco no se vea como un recuadro sobre la tarjeta.
- **Los maestros se recargan después de tocarlos en Ajustes**
  (`Maestros.recargar()`), o el resto de pantallas seguiría enseñando los nombres
  viejos en sus desplegables.

- **Las imágenes protegidas se cargan con la directiva `appSrcSeguro`, nunca con un
  `<img src>` normal.** El navegador pide las imágenes por su cuenta, al margen de
  HttpClient, así que **no manda la cabecera del token** y el servidor responde 401:
  ni fotos ni firmas llegaban a verse, y encima ese 401 echaba al usuario al login.
  La directiva las pide con HttpClient y las pinta como URL de objeto. Pasó, y lo
  encontró la comprobación de humo.
- **Los PDF se descargan con `nucleo/descargas`, nunca con un enlace directo ni
  `window.open`.** Es el mismo problema que el de las imágenes: el navegador
  pediría el fichero por su cuenta, sin la cabecera del token, y recibiría un
  401 que además echaría al usuario al login. El servicio lo pide con
  HttpClient y lo guarda desde una URL de objeto.
- **Un input obligatorio no se lee en el constructor.** Los `input.required()` de
  signals no tienen valor mientras se construye el componente: el router los inyecta
  después. Leerlos ahí lanza `NG0950`, el componente no llega a crearse y el router
  **aborta la navegación en silencio**. Lo que se ve es que pinchar en una lista no
  hace nada. Usa `ngOnInit`. Pasó con las dos fichas de detalle.
- **En los campos numéricos, `type="text"` con `inputmode="decimal"`, no
  `type="number"`.** Con `number`, Angular emite un número por `ngModelChange` mientras
  el componente trabaja con texto: el valor se veía escrito en pantalla y la aplicación
  seguía creyendo que el campo estaba vacío. Además `inputmode` abre igual el teclado
  numérico en la tablet y permite escribir "2,5" con coma, que es como se teclea aquí.
- **El lienzo de firma necesita `touch-action: none`.** Sin eso, arrastrar el dedo hace
  scroll en la página en lugar de dibujar y la firma no sale. Y hay que dimensionarlo
  según `devicePixelRatio`, o el trazo se ve borroso en la tablet.
- **El lienzo de firma se mide con `clientWidth`/`clientHeight`, no con
  `getBoundingClientRect`.** El diálogo se abre creciendo desde el 80% y el lienzo se
  prepara justo entonces: con la caja, el dibujo quedaba al 80% y se estiraba, y el
  trazo salía hasta 111px desviado del dedo. El punto del puntero descuenta la escala
  y el borde. Y **nada debajo del recuadro puede aparecer o desaparecer al firmar**: el
  diálogo está centrado y el recuadro se movía bajo el dedo (por eso se quitó "Todavía
  no hay nada firmado"). `firmarEnLienzo()` de las pruebas comprueba las dos cosas.
- **Nunca cargues tipografías ni iconos desde Google Fonts.** El taller tiene internet,
  pero la aplicación no debe depender de él: el día que se caiga la línea los iconos
  aparecerían como palabras sueltas ("delete", "photo_camera") y la tablet quedaría
  inservible con el servidor a dos metros y funcionando perfectamente.
  Roboto y los iconos van desde `node_modules`, declarados en `angular.json`.
  El `ng new` los pone en el CDN por defecto; ya se han quitado.
- **Las rutas de la API son relativas** (`/api/...`), nunca con host y puerto. Así el
  mismo código vale para el proxy de desarrollo y para el mismo origen en producción.
  Poner una IP obligaría a recompilar el cliente si cambia el servidor.
- **El service worker no cachea `/api`.** Es deliberado: en un taller, enseñar el
  listado de ayer como si fuera el de hoy hace más daño que un aviso de "sin conexión".
  Solo se cachea la aplicación, para que abra sin red.
- **Las fotos se reducen en el cliente** antes de subirlas (`nucleo/fotos.ts`): 1600 px
  de lado mayor y JPEG 0,8, de 4-8 MB a 300-500 KB. Y se corrige la orientación EXIF con
  `createImageBitmap(..., { imageOrientation: 'from-image' })`, o las fotos hechas en
  vertical se ven tumbadas.
- **Los guardias de ruta no son seguridad**, solo evitan enseñar pantallas inútiles.
  Quien manda es el backend, que responde 403 aunque se manipule el navegador. Nunca
  muevas una regla de permisos al cliente quitándola de `SecurityConfig`.
- Navegación **abajo**: es lo que alcanza el pulgar sujetando una tablet. Objetivos
  táctiles de 48-64 px, pensados para manos con guantes. No bajes la densidad de
  Material a valores negativos. El apartado activo se marca con un **recuadro** verde
  suave que ocupa todo su hueco, con el texto en verde (5:1). Se probó una píldora
  solo detrás del icono y el taller prefirió el recuadro.

### Aspecto común (`src/styles.scss`)

Lo que se repite en varias pantallas está una sola vez en `styles.scss`. Antes de dar
estilo a algo en un componente, mira si ya existe aquí:

- **Títulos**: `h2` es el de la pantalla y va dentro de `<div class="fila cabecera">`
  con sus botones (Volver, PDF, Recargar...); `h3` es el de cada tarjeta. Usan la
  escala de Material (`headline-small` y `title-medium`). No los redefinas en un
  componente: antes cada pantalla tenía su copia con márgenes distintos, y los `h3` de
  los componentes hijos de Ajustes se quedaban con el estilo del navegador.
- **Etiquetas de estado**: `.chip` más su tipo. `.chip-hecho` (Firmado),
  `.chip-pendiente` (Sin terminar, Sin firmar: solo contorno), `.chip-info` (Ya en un
  albarán, la familia de un material) y `.chip-aviso` (Falta el DNI). Un mismo estado
  se ve igual en todas las listas; solo lleva relleno lo hecho o lo que bloquea.
- **Lo que se está editando**: `.recuadro-edicion` (ver Clientes y trabajadores).
- **Pestañas de una lista**: `.filtro` en el `mat-button-toggle-group` (48px de alto,
  a partes iguales) y `.cuenta` para la cifra de lo pendiente. Las usan Trabajos y
  Albaranes.
- **Lista vacía**: el componente `comun/estado-vacio` (icono, título, una frase y, si
  tiene sentido, el botón para empezar), no un párrafo suelto.
- **Botones de solo icono**: siempre con `aria-label` y con `matTooltip` **con el mismo
  texto**. Si coinciden, Material no lo repite como descripción aparte (el lector de
  pantalla no lo dice dos veces, y las pruebas que buscan por texto no encuentran
  copias ocultas). El tooltip solo sale con ratón: `MAT_TOOLTIP_DEFAULT_OPTIONS` en
  `app.config.ts` lleva `touchGestures: 'off'`, porque en la tablet habría que dejar el
  dedo pulsado y en "Borrar" eso acaba borrando.
- **Números**: con el formato español (`LOCALE_ID` `'es'` en `app.config.ts`), con el
  pipe `number` (`'1.2-2'` en dinero, `'1.0-2'` en cantidades y horas) y la unidad del
  material detrás (`m`, `kg`, `ud` si no tiene).
- **Ajustes** tiene un índice pegado arriba (`.indice`, sticky) que salta a cada
  tarjeta por su `id="seccion-…"`, y 12px entre tarjetas, como el resto de pantallas.
- **Avisos y errores de debajo de un campo**: todo `mat-form-field` que muestre un
  `mat-hint` o un `mat-error` lleva 12px más por debajo (regla con `:has()` en
  `styles.scss`). Material reserva una franja estrecha para ese texto, el aviso la
  llena y la etiqueta del campo siguiente se le quedaba pegada. No hace falta nada
  en cada campo nuevo.
- **Ejemplos dentro de un campo** (`placeholder`): con **"p. ej."** delante cuando son
  un valor de ejemplo ("p. ej. 2,5"), y todo placeholder va en cursiva. Con "2,5" a
  secas, al pulsar en Horas parecía que ya estaban puestas.
- **Texto secundario**: `.ligero` (contadores, frases como "no tiene fotos") y `small`
  (DNI o unidad junto a un nombre) son globales, en `--mat-sys-on-surface-variant`
  (8,5:1). **No bajes el contraste con `opacity`**: el texto normal al 60% se queda en
  4,4:1, por debajo del mínimo de 4,5.
- **Guardar y Cancelar en las fichas** (Trabajo, Albarán y Pedido), iguales en las
  tres: sin tocar nada, el botón de guardar pone **"Sin cambios"** y está desactivado;
  en cuanto se cambia algo salen **Cancelar** (texto) y **Guardar** (relleno). En
  Albarán y Pedido, que se editan con el lápiz, Cancelar está siempre (es la forma de
  salir de la edición) y "Sin cambios" se decide comparando el formulario con cómo
  estaba al pulsar el lápiz (`formularioAlEmpezar`). En Trabajo, que siempre se puede
  editar, Cancelar vuelve a lo guardado y **rehace las filas de materiales** con un
  `@for` de un solo elemento (`filasNuevas`): solo leen sus líneas al crearse.
- **Contraste y tamaños, medidos** (WCAG 2.2 AA con axe-core, más medidas propias de
  objetivos táctiles y de bordes e iconos): sin fallos. Todo lo pulsable mide 48px o
  más contando la zona táctil invisible de Material (los botones de icono se ven de
  40 pero tocan en 48); los filtros de Trabajos llevan `button-toggle-overrides`
  porque Material los deja en 40. Los botones de icono sobre la barra verde llevan
  `icon-button-overrides` en blanco: el gris de Material no hereda el color de la
  barra y se quedaba en 1,2:1. El verde de los botones de texto (5-5,9:1) se deja así
  a propósito: cumple AA y es el verde del logo.

### Detalles del entorno que hacen perder tiempo

- **`ng serve` escucha solo en `::1`.** Desde el propio portátil hay que usar
  `localhost:4200`, no `127.0.0.1:4200`. Para probar desde la tablet:
  `npm start -- --host 0.0.0.0`.
- La versión de Node está fijada en el `pom.xml` (`node.version`). El plugin descarga
  esa misma versión al compilar, así el jar no depende de lo que cada uno tenga
  instalado. El mini-PC **no necesita Node**: recibe el jar ya montado.

### Comprobación de humo en navegador

```
npm run humo        # en taller-pwa, con la API arrancada en el 8080
```

Las pruebas están en `e2e/`, repartidas por área: `sesion`, `pedidos`, `trabajos`,
`albaranes`, `facturacion`, `presupuestos`, `ajustes`, `busqueda` y `filtros` (`.spec.ts`), con los ayudantes comunes en `e2e/comun/`
(`ayudantes.ts` y `datos-de-prueba.ts`) y la limpieza en `e2e/limpieza.ts`, que es el
`globalTeardown` de `playwright.config.ts`: se ejecuta **una sola vez al final**, no al
acabar cada fichero. Una sola área: `npx playwright test albaranes`.

Abren la aplicación en el Chrome instalado (no descargan navegadores),
entra, recorre las pantallas creando y borrando sus propios datos, y **falla si aparece
cualquier error en la consola del navegador o cualquier excepción sin capturar**. Son 37
comprobaciones: permisos por rol, pedidos, trabajos, el circuito completo hasta la firma
del albarán (y borrar después su trabajo, con el albarán intacto), subida y descarga de fotos, el contador de albaranes, la descarga de los
tres PDF (mirando que los primeros bytes sean `%PDF-`, porque un cuerpo de error
guardado con nombre .pdf también "se descarga"), el albarán unificado con sus precios,
el renombrado de un cliente propagándose a sus documentos, los varios trabajadores de
un albarán, el bloqueo de un trabajo ya facturado, el descarte de un borrador
guardado con el formato antiguo, el precio total del catálogo, la firma recogida
en la obra y heredada por el albarán, y volver a ver los enviados de todos los
clientes, la búsqueda de materiales por un trozo del nombre, y el DNI del cliente
(obligatorio, con la letra comprobada, sin repetirse, y corregido en un albarán ya
hecho al cambiarlo en Ajustes). Los clientes de prueba llevan un DNI válido al azar
(`dniDePrueba()`) y se crean con `anadirCliente()`. Las dos últimas de `sesion.spec.ts`
comprueban que el texto de un botón de solo icono sale al pasar el ratón y que en la
tablet (Android táctil emulado) no sale ni con una pulsación larga. Otras cuatro
miran el aspecto donde un descuido lo rompería sin dar error: el icono de la cuenta en
blanco (`sesion`), el aire bajo un aviso y el gris y tamaño del DNI (`ajustes`), los
filtros de Trabajos a 48px y el "p. ej." en cursiva (`trabajos`). Las dos de
`filtros.spec.ts` crean los datos por la API: la de Trabajos, un cliente con un trabajo
a medias, otro con uno enviado y otro sin trabajos, y comprueba como tablet qué
clientes ofrece el filtro en cada pestaña y que el elegido se queda o se quita al
cambiar; la de Albaranes, dos clientes con un trabajo enviado y un albarán solo del
primero, y comprueba que solo se ofrece ese y que filtra. Las tres de
`facturacion.spec.ts` crean un albarán por la API: una lo marca como facturado con su
número en la ficha y comprueba que pasa de Sin facturar a Facturados con su etiqueta;
otra, que editar y borrar uno facturado preguntan antes; y la tercera unifica dos
trabajos en un albarán facturado, borra uno desde su ficha (el aviso dice el albarán y
la factura) y comprueba que el albarán lo enumera como «ya borrado». Para crear datos
por la API están `apiDeJefe()` y `preparadoParaEnviar()` (trabajador y material,
`clienteConEnviado()` y `enviado()`) en `e2e/comun/datos-de-prueba.ts`. Las dos de
`presupuestos.spec.ts` hacen uno desde cero (avisos de lo que falta, precio del
catálogo al elegir el material, total de 100,00 €, PDF, editar vaciando las horas,
lista y borrado) y comprueban que Cancelar en uno nuevo no crea nada; la limpieza
final borra los presupuestos de prueba antes que sus clientes. Las cinco de `busqueda.spec.ts`
cubren el campo de cliente (buscar sin tildes, salir sin elegir, desplegar), los
clientes de Ajustes por nombre, por DNI y por páginas, los materiales de Ajustes en
todas las familias, el filtro de familia en las líneas de un trabajo, y "Todas las
familias" con las páginas del catálogo.

Para tocar un cliente concreto en Ajustes hay que **buscarlo antes**
(`getByLabel('Buscar cliente')`): con más de 15 puede estar en otra página. Las pruebas
de páginas crean 22 clientes o materiales (dos páginas) y los **borran en la misma prueba**,
no al final, para no empujar a otra página los de las siguientes. Como toda edición
de Ajustes pregunta, después de guardar se responde al diálogo con
`responderDialogo(page, 'Guardar')` (o `'Cancelar'`).

Las pruebas dan de alta sus propios clientes, trabajadores, familias y materiales
—ya no se teclean, se eligen— y **los borran al terminar**, en `e2e/limpieza.ts`
(los materiales antes que sus familias: una familia con materiales no se borra).

Dos detalles de los ayudantes que costaron una ejecución fallida cada uno:
`elegir()` busca el desplegable por rol `combobox`, no por etiqueta, y **espera a
que el panel se cierre**: si no, al elegir dos veces seguidas en el mismo
desplegable la etiqueta también nombra el panel que se está cerrando, o el
segundo clic cae durante la animación y se pierde. Y `anadirEnAjustes()` pulsa el
"Añadir" de su propio formulario, no el primero o el último de la página: con una
lista más en Ajustes, "el último" dejó de ser el que se creía. Sin esa limpieza se acumulaban
ficha tras ficha hasta llenar los desplegables de la base de desarrollo.

Cuando una prueba provoca un error de servidor **a propósito** (intentar borrar un
cliente que tiene documentos, por ejemplo) hay que pasarle el código esperado:
`vigilarErrores(page, [409])`. El navegador escribe en consola toda petición fallida
aunque la aplicación la gestione bien, y la regla de "cualquier error hace fallar la
prueba" no distingue sola.

Ojo: cada ejecución consume dos números de la serie de albaranes. El contador solo
avanza, y los albaranes de prueba se borran pero su número no se devuelve. Es
inofensivo en desarrollo; si molesta, se reencauza desde Ajustes.

Existe por un motivo concreto, y conviene recordarlo: las tres primeras pantallas se
dieron por buenas con decenas de comprobaciones contra la API con curl, y aun así tenían
fallos que dejaban pantallas en blanco, campos que no se recogían y fotos que nunca se
veían. **Probar la API no es probar la aplicación.** Si tocas la PWA, pasa esto antes de
darlo por hecho.

Las imágenes se comprueban con `naturalWidth`, no con `toBeVisible()`: un `<img>` con la
fuente rota sigue estando visible y pasaría por bueno.

Los botones se localizan por su `aria-label` exacto, no por el texto visible ("Borrar"):
en cuanto hay fotos en pantalla conviven varios botones "Borrar" (el general, el de cada
foto, el del diálogo de confirmación) y un selector por texto se vuelve ambiguo. Con eso,
el ayudante `borrarYConfirmar()` daba por bueno un borrado que en realidad no había
ocurrido — un falso positivo silencioso, justo lo que esta comprobación existe para evitar.

Los datos de prueba llevan la hora en el nombre y se borran al terminar. Si una ejecución
falla a mitad puede dejar algo: se reconoce porque el cliente empieza por `PRUEBA-HUMO`.

---

## 8. Trabajo pendiente

### Ya hecho (Fase 0 — cimientos, Fase 1 — imágenes, Fase 2 — seguridad probada)

Verificado arrancando la aplicación contra PostgreSQL real:

- `comun/ManejadorErrores` + `RespuestaError`: los mensajes en castellano por fin llegan
  al cliente, con formato uniforme.
- Peticiones sin token devuelven **401** (antes 403, por el `Http403ForbiddenEntryPoint`
  que Spring Security usa cuando no se registra un `AuthenticationEntryPoint`).
- **CORS** configurado en `comun/ConfiguracionCors`, orígenes en `taller.cors.origenes`.
- Proyección `idsPorOrigen` + índice `idx_foto_origen`: los listados ya no cargan las
  imágenes en memoria.
- Registro en fichero rotativo (`logs/herreria.log`, 30 días).
- `@Valid` en login y cambio de contraseña: los cuerpos incompletos dan 400, no 500.
- Puerto y host de la BD corregidos (5433 y `127.0.0.1`).
- **Imágenes migradas de `oid` a `bytea`** y fuga de large objects cerrada (verificado:
  borrar una foto deja `pg_largeobject_metadata` en 0).
- **`foto/ValidadorImagen`**: solo JPEG y PNG, comprobando bytes de cabecera, con el
  tipo MIME deducido del contenido. Sustituye a 4 copias de la misma comprobación.
- **Capa de seguridad probada de punta a punta: 35 comprobaciones, 35 correctas.**
  La matriz de permisos se comporta exactamente como dice §5. Además, verificado que
  **la sesión sobrevive al reinicio de la API** (se para, se arranca y el mismo token
  sigue valiendo) y que el logout explícito sí la invalida. Es la razón de guardar los
  tokens en base de datos, y funciona.
- **Andamiaje de la PWA**: login real contra la API, armazón con navegación por rol,
  núcleo completo (sesión, cliente de API con los 32 endpoints, interceptores de token
  y de errores, guardias, servicio de fotos) y listado de pedidos. Empaquetado dentro
  del jar y verificado ejecutándolo: 14 comprobaciones, 14 correctas.
- **Pedidos, completos en la PWA**: listado, alta con fotos, ficha, edición y borrado
  para el jefe, y borrado de fotos sueltas. Con componentes reutilizables en `comun/`
  (selector de fotos, galería con visor y diálogo de confirmación) que servirán igual
  para trabajos y albaranes. Verificado contra la API real: 19 comprobaciones.
- **Trabajos, completos en la PWA**: listado con filtro borrador/enviado, alta que
  admite guardar solo con lo que haya, ficha con guardado parcial, aviso de qué falta
  para poder enviar, envío con confirmación, fotos y borrado. La regla "enviado = solo
  el jefe" se refleja en la pantalla. Verificado: 30 comprobaciones.
- **Albaranes, completos en la PWA**: listado, ficha con edición del número y la fecha,
  DNI, fotos, borrado, y **firma del cliente en un lienzo**. Se generan desde la ficha
  de un trabajo enviado, que además enlaza al albarán si ya existe.
- **Dos reglas de negocio cerradas**: no se puede borrar un trabajo que ya generó
  albarán (409 diciendo cuál; **cambiada en V10**: ahora se puede, avisando), y
  cambiar la contraseña **cierra todas las sesiones** de ese usuario, incluida la de
  quien la cambia. El caso que importa es la cuenta
  `tablet`, compartida: si se va un trabajador y se cambia la contraseña, los tres
  tienen que salir de verdad.
- **Ajustes, en la PWA**: el jefe reencauza la numeración de albaranes y cambia su
  contraseña. Al cambiarla se le lleva al login, porque el servidor acaba de cerrar su
  sesión.
- **Capa PWA**: manifiesto en castellano e instalable, `nucleo/borrador-local` que
  guarda en el navegador el formulario de alta de pedido **antes** de enviarlo (si el
  wifi parpadea al guardar, lo tecleado no se pierde y se ofrece recuperarlo), y una
  banda de aviso cuando no hay red.
- **Flyway**, con `V1__esquema_inicial.sql` sacado con `pg_dump` de la base real para no
  dejarse nada. `ddl-auto` pasa de `update` a **`validate`**: el esquema lo manda Flyway
  y Hibernate solo comprueba que concuerda. Verificados los dos caminos: sobre la base
  de desarrollo que ya tenía tablas (baseline, no toca nada) y sobre una base vacía
  (aplica la V1 y la aplicación arranca y funciona).
- **Documentos PDF de las tres entidades, solo JEFE.** Decisión cerrada (llevaba dos
  aplazamientos): **plantilla HTML con Thymeleaf convertida con openhtmltopdf**, y no
  dibujarlo por código. El motivo es de mantenimiento: ajustar un albarán —márgenes,
  el logotipo, mover un bloque— es editar `templates/documentos/`, no recompilar Java.
  Llevan las **fotos al final** y, el albarán, la **firma del cliente**. La cabecera
  con los datos fiscales del taller sale de `taller.documento` en la configuración.
  Verificado de tres formas: la API devuelve los tres PDF y rechaza al trabajador con
  403; los documentos se han **rasterizado a imagen y mirado uno a uno** (que era el
  motivo de elegir HTML); y la comprobación de humo los descarga desde la interfaz.
  No se empaqueta ninguna tipografía: el CSS pide Helvetica, que es una de las fuentes
  estándar del PDF y cubre acentos y eñes.
  Dos cosas que cuestan tiempo si no se saben:
  **Thymeleaf cachea las plantillas**, así que tocar el HTML o el CSS y volver a pedir
  el PDF devuelve exactamente el mismo fichero: hay que reiniciar la aplicación para
  ver el cambio. Y **el lector de openhtmltopdf es de XML**, no de HTML: un `<img>` o
  un `<br>` sin cerrar no da una página fea, da una excepción al generar.
  Comprobado también el caso de varias páginas (cinco fotos y una descripción larga):
  la rejilla no parte ninguna foto, el pie numera bien ("Página 2 de 2") y los títulos
  llevan `page-break-after: avoid` porque "FOTOGRAFÍAS" se quedaba solo al final de una
  página, con medio folio en blanco y las fotos en la siguiente.
- **Infraestructura del servidor escrita y probada** (`infra/`, y `DESPLIEGUE.md` en la
  raíz):
  - Unidades `systemd` para la base de datos y la aplicación, encadenadas: la de la
    base de datos no se da por arrancada hasta que PostgreSQL **responde de verdad**
    (`pg_isready` en bucle), y la aplicación reintenta cada 10 s. Es el caso de la
    mañana: si la base tarda, nadie tiene que subir a tocar el mini-PC. Probadas en la
    WSL de este portátil, que lleva systemd real.
  - Hubo además **copia diaria a USB con prueba de restauración** (probada de verdad:
    se generaba, se verificaba y restauraba con las fotos dentro) y **configuración de
    NUT para el SAI**. Las dos se **retiraron** al simplificar el despliegue; el porqué
    está más abajo, en *Decisiones cerradas*. Siguen en el historial de git, en el
    commit «Infraestructura del servidor», por si algún día se recuperan.
- **Los secretos ya pueden salir del repositorio**: `docker-compose.yml` lee
  `POSTGRES_PASSWORD` de un `.env` (con `cambiame` como valor por defecto para
  desarrollo), y `application-local.yml.ejemplo` es la plantilla de lo que se rellena
  en el servidor. Ambos destinos están en `.gitignore` (verificado con
  `git check-ignore`).
- **Clientes y trabajadores como entidades**, con su CRUD en Ajustes, referenciados
  por los tres documentos. Renombrar propaga; borrar con documentos da 409.
  Migración V2, que siembra las tablas con los nombres que ya había escritos.
- **Materiales en líneas** (nombre + cantidad), migración V3. El texto libre que
  hubiera se convierte en una sola línea: trocearlo por comas no es fiable.
- **Albarán unificado** desde varios trabajos del mismo cliente, migración V4.
  La relación pasó de uno a uno a varios a uno.
- **Precios en el albarán**, migración V5: precio por material y por hora, coste
  calculado (no guardado), importe extra y casilla para incluir el total en el PDF.
- **El logotipo del taller en la cabecera de los PDF**, empaquetado en
  `resources/documentos/logo-taller.jpg`. Sustituye al nombre escrito porque la
  propia imagen ya lo lleva dentro. A 30 mm de alto: a 20 no se leía.
- **Catálogo de materiales por familias**, con unidad y precio por unidad
  (precio + extra% + transporte), y **firma del cliente en el trabajo**.
  Migración V6.
- **"Nicolás Moreno, Taller"**, los verdes del logo en toda la aplicación y el
  símbolo como icono.
- **«Firmado» / «Sin firmar» en la lista de trabajos**, con el mismo aspecto que en
  la de albaranes y en todos los filtros (Todos, Sin terminar, Enviados). Solo
  pantalla: el servidor ya mandaba `tieneFirma`.
- **Se entra en Trabajos**: la dirección sola, al iniciar sesión y cuando la tablet
  intenta abrir algo del jefe. El orden de la barra de abajo NO cambia (Pedidos
  sigue primero), a petición del taller. Las pruebas siguen empezando en Pedidos:
  `entrar()` comprueba que se llega a Trabajos y luego va a Pedidos.
- **El DNI pasa del albarán al cliente**, migración V7: obligatorio al crearlo, con
  la letra comprobada, y sin DNI no se puede elegir el cliente. Al desplegarla se
  borraron a mano los trabajos y albaranes que había (decidido con el taller).
- **Código partido por responsabilidades** (ESLint y PMD con límites 250/40/10,
  obligatorios al empaquetar): pruebas de humo por área, AlbaranService y
  TrabajoService en clases de una responsabilidad cada una, y en la PWA la tarjeta
  de fotos común a las tres fichas y las tarjetas de firma y albarán del trabajo.
  De paso se arregló que la ficha del albarán limitaba las fotos a 5: son 15, como
  en el servidor.
- **Buscar el material por un trozo del nombre**, o desplegar el catálogo entero,
  en el mismo campo (pensado para cuando haya cientos).
- **Buscar el cliente escribiendo o desplegando** (son ~270); en Ajustes, clientes y
  materiales por páginas (hoy de 15) con buscadores, materiales por familia o todas, filtro
  de familia en las líneas de material, y confirmación en toda edición. Solo pantalla:
  el servidor no cambia.
- **Repaso visual** en siete pasos, uno por commit (para volver al punto de partida:
  etiqueta `antes-del-diseno`): números en formato español con la unidad, etiquetas de
  estado comunes, píldora en la barra de abajo (deshecha después: el taller prefirió
  el recuadro de siempre), listas vacías con icono y qué hacer,
  índice fijo en Ajustes, textos al pasar el ratón por los botones de solo icono, y
  títulos y separaciones iguales en todas las pantallas. Solo pantalla.
- **Revisión de accesibilidad** (contraste WCAG AA, objetivos de 48px, etiquetas) en
  21 pantallas y estados, y lo que encontró, arreglado en cinco commits: aire bajo los
  avisos de los campos, icono de la cuenta en blanco, filtros de Trabajos a 48px,
  ejemplos de los campos con "p. ej." y en cursiva, y texto secundario en un gris
  común más oscuro. También las horas con coma en la ficha del trabajo.
- **Presupuestos**, migración V8: desde cero, sin número, trabajador, firma ni fotos,
  con cliente sin DNI permitido y el total siempre en el PDF. Solo el jefe, en la barra
  detrás de Pedidos. De paso, el precio del catálogo sale al elegir el material también
  en el albarán, y la cuenta del coste es una sola (`material/Coste`) para los dos.
- **Trabajos**: filtro por cliente en las tres pestañas y para los dos roles, solo con
  los clientes que tienen trabajos en la pestaña; con un cliente filtrado en Enviados,
  la casilla marca para el albarán unificado y la tarjeta abre el trabajo; y «Ya en un
  albarán» solo lo ve el jefe.
- **Filtro por cliente en Albaranes**, como el de Trabajos.
- **Facturación del albarán**, migración V9: facturado y número de factura (no salen en
  el PDF, comprobado con su texto), pestañas Todos / Sin facturar / Facturados y aviso
  al editar o borrar uno facturado. La firma del albarán pasa a su propia tarjeta,
  como la del trabajo.
- **Borrar un trabajo que está en un albarán**, migración V10: se puede, con un aviso
  que dice el albarán y su factura; el albarán no cambia y lo enumera como «ya borrado».
- Todo verificado contra PostgreSQL real y en Chrome: **37 de 37** en la
  comprobación de humo, y los PDF y las pantallas nuevas mirados uno a uno.

### Pendiente

**Ya no queda nada que se pueda hacer sin el hardware delante.** Todo lo que falta
está en `DESPLIEGUE.md`, en la raíz del repositorio, paso a paso y con lo que hay que
comprobar en cada punto. En resumen:

1. **Montar el mini-PC**: Ubuntu, Docker y Java, y activar las unidades de
   `infra/systemd/`. El taller **sí tiene internet**, así que allí se descarga todo:
   la configuración con `git clone` y el **jar desde la *release* de GitHub**
   (`releases/latest/download/herreria.jar`). El jar no está en el repositorio
   porque `target/` está en `.gitignore`; se publica como adjunto de la release al
   sacar versión, y ese adjunto **tiene que llamarse exactamente `herreria.jar`**.
2. **IP fija**, fijándola en el propio equipo con netplan (así no depende de tener
   la contraseña del router) o como reserva DHCP. No hay que añadirla a
   `taller.cors.origenes`: la PWA y la API comparten origen en producción.
3. **Las tres contraseñas**: `tablet123`, `jefe123` y la de PostgreSQL (`cambiame`).
   **Las tres están en un repositorio público.** Las dos de usuario se cambian desde
   Ajustes; la de PostgreSQL va en el `.env` del servidor y **hay que ponerla antes
   del primer arranque**: una vez creado el volumen, cambiar la variable ya no cambia
   nada y hace falta un `ALTER USER`.
4. **La BIOS**: *Restore on AC Power Loss* en **Power On** (no *Last State*: si la
   víspera se quedó apagada, con *Last State* seguiría apagada por la mañana). Y probar
   el arranque en frío cortando la corriente de verdad, que es lo que valida el resto.
5. **La tablet**: ergonomía con guantes, fotos con la cámara real (orientación EXIF) y
   la firma con el dedo. Y decidir si basta con el acceso directo o se quiere
   certificado propio para instalarla como PWA de verdad (ver §7).

### Lo único que se puede adelantar sin hardware

Probar con **fotos hechas con un móvil de verdad**, sobre todo la orientación EXIF:
basta con copiar unas cuantas al portátil y subirlas desde el navegador. Las fotos
generadas por código que usa la comprobación de humo no llevan EXIF, así que esa
corrección (`imageOrientation: 'from-image'`) nunca se ha ejercitado con una foto
tomada en vertical.

### Topología

Son **dos equipos separados**. Un mini-PC hace de servidor (sin
pantalla, arranca solo al dar corriente) y el jefe usa otro ordenador distinto que se
conecta por red local. La PWA, por tanto, se sirve a dos clientes: la tablet y el equipo
del jefe.

### Decisiones de negocio ya cerradas

- **Sin SAI y sin copias de seguridad automáticas. Una sola máquina y nada más.**
  Decisión expresa del dueño del proyecto, tomada después de repasar las alternativas
  (disco USB dedicado, copia al ordenador del jefe) y de conocer el riesgo. **No la
  reabras ni propongas copias por iniciativa propia**; si algún día cambia, el código
  retirado está en el historial, en el commit «Infraestructura del servidor».
  - El respaldo documental son los **albaranes en PDF** que el jefe se descarga desde
    la aplicación: cada PDF lleva dentro número, fecha, cliente, DNI, descripción,
    firma y fotos, así que es el documento completo y se abre sin el servidor.
  - Consecuencia asumida: **lo que se borra no se recupera**, y si falla el disco del
    mini-PC se pierde lo que hubiera dentro.
  - Lo que sustituye al SAI es una **rutina, no un aparato**: pulsar el botón del
    mini-PC y esperar a que se apague antes de bajar los plomos. Una pulsación corta
    hace un apagado limpio (`HandlePowerKey=poweroff`, el comportamiento por defecto de
    systemd). Por eso el equipo debe colocarse **con el botón accesible**.
  - Por eso también el disco importa más de lo normal al comprar: sin SAI, el mini-PC
    recibe un corte en seco cada tarde. **NVMe de marca, nunca eMMC ni genéricos sin
    DRAM**, que son los que peor gestionan una pérdida de corriente.
- **El servidor va con Ubuntu Server, no con el Windows que trae el mini-PC.** Se
  valoró conservarlo y se descartó: Docker Desktop exige una sesión iniciada para
  arrancar (y la máquina se enciende sola, sin pantalla, en un armario), Windows
  Update reinicia por su cuenta a media jornada, y sin SAI el corte diario lo lleva
  peor. Las unidades de `infra/systemd/` ya resuelven el encadenado y el reintento;
  en Windows habría que rehacerlo con NSSM y el Programador de tareas.
- Borrar un trabajo que ya generó albarán: **se puede, avisando antes** (decidido con
  el taller en diciembre de 2026; hasta la V10 estaba bloqueado con 409). El albarán
  es una copia completa y no cambia; sigue enumerando el trabajo como «ya borrado».
  Ver «Albaran» en §4.
- Cambiar la contraseña **cierra todas las sesiones** del usuario, incluida la de quien
  la cambia.
- El contador de albaranes se lee e incrementa **sin bloqueo pesimista**: dos albaranes
  simultáneos podrían tomar el mismo número. **Decidido dejarlo así**: solo el jefe crea
  albaranes, el botón se deshabilita mientras se envía, y si aun así coincidieran, la
  restricción única de la BD lo rechaza y `ManejadorErrores` lo traduce a un 409 con un
  mensaje claro. Basta con reintentar.
- La tabla `tokens_acceso` **crece indefinidamente** y los tokens se guardan en claro.
  Medido: una tarde de pruebas dejó 8 filas. Con dos cuentas crece despacio y nunca
  baja, pero en tamaño es irrelevante durante décadas. **Decidido no tocarlo**: cifrar
  los tokens taparía un agujero que solo se abre si alguien se lleva el disco del
  servidor, y quien se lo lleve ya tiene todos los datos del negocio.

---

## 9. Cómo trabajar en este repositorio

- **Las decisiones de diseño se confirman antes de implementar.** Es la forma de trabajar
  acordada con el dueño del proyecto: primero se decide, luego se escribe código. Si una
  tarea implica una decisión de diseño no cubierta aquí, **pregunta antes de codificar**.
- Si algo de este documento choca con lo que pide el usuario, **gana el usuario**, pero
  señala la discrepancia antes de aplicarla.
- Replica el patrón existente: `pedido/` y `trabajo/` son las plantillas de referencia para
  cualquier entidad nueva.
- Las validaciones y reglas de negocio van **en el Service**, nunca en el Controller.
- Al terminar un cambio, verifica que compila con `.\mvnw.cmd compile`. **Compilar no
  basta**: el cableado de beans, la validez de las consultas JPQL y la configuración de
  seguridad solo fallan al arrancar. Levanta la aplicación de verdad
  (`.\mvnw.cmd spring-boot:run`) y comprueba al menos que sale
  `Started HerreriaApplication`.
- Cuidado con dos nombres que el framework impone y que no se pueden traducir:
  el bean **debe** llamarse `corsConfigurationSource` (Spring Security lo busca por ese
  nombre literal), y no declares un `@ExceptionHandler` para excepciones que
  `ResponseEntityExceptionHandler` ya trata (p. ej. `MaxUploadSizeExceededException`):
  el arranque falla con "Ambiguous @ExceptionHandler method mapped".
- **`ddl-auto` es `validate`, no `update`. El esquema lo manda Flyway.**
  Si cambias una entidad, la aplicación **fallará al arrancar** hasta que escribas la
  migración correspondiente en `src/main/resources/db/migration/` (`V2__...`, `V3__...`).
  Es a propósito: con `update`, Hibernate iba creando columnas solo, pero **nunca
  cambiaba el tipo de una que ya existía** y no avisaba, así que un cambio de tipo se
  aplicaba en el código y la base de datos se quedaba como estaba.
- **Para `ng serve` antes de `.\mvnw.cmd package`.** `npm ci` borra `node_modules`, y el
  servidor de desarrollo tiene `esbuild.exe` abierto: en Windows da un `EPERM` cuyo
  mensaje no menciona en ningún momento la causa real.
- Si pruebas la API con PowerShell, **no uses `-o $null` en `curl.exe`**: PowerShell
  descarta el argumento, curl se come el siguiente parámetro como nombre de fichero y
  acabas haciendo un GET donde creías hacer un DELETE, con un "204" falso en pantalla.
  Usa una ruta de fichero real. Pasó, y dio por buenos dos borrados que nunca ocurrieron.
- En Windows, **`localhost` resuelve primero a `::1`**. Ha mordido dos veces: con
  PostgreSQL (la conexión acababa en un relay de WSL) y con `ng serve` (que escucha solo
  en `::1`, así que `127.0.0.1:4200` no responde). Ante un "conexión rechazada" o un
  "autenticación fallida" raro, comprueba primero IPv4 contra IPv6.
- **Tamaño y complejidad, obligatorios:** `npm run lint` en
  `taller-pwa` (ESLint con angular-eslint; reglas `max-lines`, `max-lines-per-function`,
  `complexity` y `max-depth` en `eslint.config.js`) y `.\mvnw.cmd pmd:check` en
  `taller-herreria` (PMD con `pmd-estructura.xml`). **Límites acordados** con el dueño
  del proyecto: **250 líneas de código por fichero o clase, 40 por función o método,
  complejidad 10, complejidad de lectura 15 (Java) y 3 niveles de anidamiento**; en
  las pruebas, 80 líneas por prueba. No cuentan comentarios ni líneas en blanco: en
  este proyecto los comentarios explican el porqué y no deben penalizar. **Hacen
  fallar** `npm run lint` y el empaquetado del jar (`package` ejecuta los dos): si
  algo se pasa, se parte por responsabilidades, no se sube el límite.
- No hay tests automatizados del backend todavía. Si añades alguno, que no dependa de un
  PostgreSQL real levantado a mano. La PWA **sí** tiene una comprobación de humo en
  navegador (`npm run humo`, ver §7): pásala antes de dar por buena cualquier pantalla.