import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { ChangeDetectorRef, Component } from '@angular/core';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import Swal from 'sweetalert2';

// =====================================================
// ALERTAS (SweetAlert2 + Tailwind)
// =====================================================

type Tono = 'rojo' | 'ambar' | 'azul' | 'verde';

const TONOS: Record<Tono, { panel: string; boton: string }> = {
  rojo: { panel: 'bg-linear-to-b from-red-500 to-red-700', boton: 'bg-red-600 hover:bg-red-700' },
  ambar: { panel: 'bg-linear-to-b from-amber-500 to-amber-700', boton: 'bg-amber-600 hover:bg-amber-700' },
  azul: { panel: 'bg-linear-to-b from-blue-500 to-blue-700', boton: 'bg-blue-600 hover:bg-blue-700' },
  verde: { panel: 'bg-linear-to-b from-emerald-500 to-emerald-700', boton: 'bg-emerald-600 hover:bg-emerald-700' },
};

// Iconos blancos del panel (papelera, prohibido, lápiz, check, equis, alerta)
const svgIcono = (trazos: string): string =>
  `<svg class="h-11 w-11" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${trazos}</svg>`;

const ICONOS = {
  papelera: svgIcono('<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>'),
  prohibido: svgIcono('<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>'),
  lapiz: svgIcono('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
  check: svgIcono('<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>'),
  equis: svgIcono('<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>'),
  alerta: svgIcono('<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>'),
};

// Evita que un nombre del backend inyecte HTML
function escaparHtml(texto: string): string {
  return String(texto ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inicialesAlerta(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return '?';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

interface ConfigAlerta {
  tono: Tono;
  icono: 'warning' | 'question' | 'success' | 'error';
  iconoSvg: string;
  titulo: string;
  html?: string;
  confirmar: string;
  cancelar?: string;
  confirmarIzquierda?: boolean;   // true = "Sí, ..." a la izquierda (como en Editar)
  enfocarCancelar?: boolean;
  autoCerrar?: boolean;           // true = sin botones, se cierra a los 1,8 s
}

// Motor único: todas las alertas pasan por aquí.
// Las clases con "!" ganan sobre el CSS que SweetAlert2 trae por defecto.
function mostrarAlerta(c: ConfigAlerta) {
  const conBotones = !c.autoCerrar;
  const conCancelar = Boolean(c.cancelar);

  return Swal.fire({
    html: `
      <div class="geri-alerta">
        <div class="geri-alerta__onda"></div>
        <div class="geri-alerta__contenido">
          <img
            src="/Logo-GerIApp.png"
            class="geri-alerta__logo"
            alt="GeriApp"
            onerror="this.style.display='none'"
          >
          ${c.autoCerrar && c.icono === 'success'
        ? '<div class="geri-alerta__check">✓</div>'
        : ''}
          <h2 class="geri-alerta__titulo">${escaparHtml(c.titulo)}</h2>
          ${c.html
        ? `<div class="geri-alerta__mensaje">${c.html}</div>`
        : ''}
        </div>
      </div>
    `,
    showConfirmButton: conBotones,
    showCancelButton: conCancelar,
    confirmButtonText: c.confirmar,
    cancelButtonText: c.cancelar,
    reverseButtons: !c.confirmarIzquierda,
    focusCancel: Boolean(c.enfocarCancelar),
    timer: c.autoCerrar ? 1800 : undefined,
    buttonsStyling: false,
    backdrop: 'rgba(15, 23, 42, 0.65)',
    customClass: {
      popup: 'geri-swal-popup',
      htmlContainer: 'geri-swal-html',
      actions: 'geri-swal-actions',
      confirmButton: `geri-swal-btn geri-swal-btn--${c.tono}`,
      cancelButton: 'geri-swal-btn geri-swal-btn--cancelar'
    },
    // SweetAlert debe renderizarse sobre el modal de Angular.
    target: document.body,
    heightAuto: false,
    returnFocus: false,
    didOpen: () => {
      const contenedor = Swal.getContainer();

      if (contenedor) {
        // Prioridad máxima para que SweetAlert quede por encima de overlays.
        contenedor.style.setProperty('position', 'fixed', 'important');
        contenedor.style.setProperty('z-index', '2147483647', 'important');
      }
    }
  });
}

// ---- Confirmaciones: subtítulo gris + avatar con iniciales + pregunta ----

function alertaConfirmar(c: {
  tono: Tono;
  icono: 'warning' | 'question';
  iconoSvg: string;
  verbo: string;
  entidad: string;
  nombre: string;
  subtitulo: string;
  confirmar: string;
  confirmarIzquierda?: boolean;
  enfocarCancelar?: boolean;
}) {

  const html = `
    <p class="m-0 text-[1.1rem] leading-snug text-slate-400">${escaparHtml(c.subtitulo)}</p>
    <div class="mt-4 flex items-center gap-3.5">
      <span class="flex h-[2.4rem] w-[2.4rem] shrink-0 items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600">${escaparHtml(inicialesAlerta(c.nombre))}</span>
      <p class="m-0 text-[1.15rem] leading-snug text-slate-700">¿${c.verbo} a <strong class="font-bold">${escaparHtml(c.nombre)}</strong>?</p>
    </div>
  `;

  return mostrarAlerta({
    tono: c.tono,
    icono: c.icono,
    iconoSvg: c.iconoSvg,
    titulo: `${c.verbo} ${c.entidad}`,
    html,
    confirmar: c.confirmar,
    cancelar: 'Cancelar',
    confirmarIzquierda: c.confirmarIzquierda,
    enfocarCancelar: c.enfocarCancelar,
  });
}

// Imagen 1: rojo
function alertaEliminar(nombre: string, entidad = 'encargado') {
  return alertaConfirmar({
    tono: 'rojo', icono: 'warning', iconoSvg: ICONOS.papelera,
    verbo: 'Eliminar', entidad, nombre,
    subtitulo: 'Acción permanente · no se puede deshacer',
    confirmar: 'Sí, eliminar',
    enfocarCancelar: true,
  });
}

// Imagen 2: ámbar
function alertaDesactivar(nombre: string, entidad = 'encargado') {
  return alertaConfirmar({
    tono: 'ambar', icono: 'warning', iconoSvg: ICONOS.prohibido,
    verbo: 'Desactivar', entidad, nombre,
    subtitulo: 'Cambio reversible · puedes reactivarlo luego',
    confirmar: 'Sí, desactivar',
  });
}

// Imagen 3: azul ("Sí, editar" va a la izquierda)
function alertaEditar(nombre: string, entidad = 'encargado') {
  return alertaConfirmar({
    tono: 'azul', icono: 'question', iconoSvg: ICONOS.lapiz,
    verbo: 'Editar', entidad, nombre,
    subtitulo: 'Se abrirá el formulario de edición',
    confirmar: 'Sí, editar',
    confirmarIzquierda: true,
  });
}

// Misma forma que Editar, en verde
function alertaActivar(nombre: string, entidad = 'encargado') {
  return alertaConfirmar({
    tono: 'verde', icono: 'question', iconoSvg: ICONOS.check,
    verbo: 'Activar', entidad, nombre,
    subtitulo: 'Volverá a estar activo · puedes desactivarlo luego',
    confirmar: 'Sí, activar',
    confirmarIzquierda: true,
  });
}

// ---- Avisos: mismo panel, título y texto; un solo botón a la derecha ----

function htmlMensaje(mensaje?: string): string | undefined {
  return mensaje
    ? `<p class="m-0 text-[1.15rem] leading-snug text-slate-700">${escaparHtml(mensaje)}</p>`
    : undefined;
}

// Se cierra solo a los 1,8 s (sin botones)
function alertaExito(titulo: string, mensaje?: string) {
  // La confirmación de éxito no se cierra sola: el usuario debe pulsar Aceptar.
  return mostrarAlerta({
    tono: 'verde',
    icono: 'success',
    iconoSvg: ICONOS.check,
    titulo,
    html: htmlMensaje(mensaje),
    confirmar: 'Aceptar'
  });
}

// Siempre lleva botón, para que no se pierda
function alertaError(titulo: string, mensaje?: string) {
  return mostrarAlerta({
    tono: 'rojo', icono: 'error', iconoSvg: ICONOS.equis,
    titulo, html: htmlMensaje(mensaje), confirmar: 'Aceptar',
  });
}

function alertaAdvertencia(titulo: string, mensaje?: string) {
  return mostrarAlerta({
    tono: 'ambar', icono: 'warning', iconoSvg: ICONOS.alerta,
    titulo, html: htmlMensaje(mensaje), confirmar: 'Aceptar',
  });
}

interface Notificacion {
  id: number;
  titulo: string;
  mensaje: string;
  tipo: 'critica' | 'advertencia' | 'informacion';
  tiempo: string;
  leida?: boolean;
  icono: string;
  destinatario?: string;
}

interface NotificacionBackend {
  id_notificacion: number;
  id?: number | string;
  titulo: string;
  tipo: string;
  mensaje: string;
  enviar_correo: boolean;
  fecha_hora: string;
  estado: boolean;
  id_paciente: number | null;
  id_usuario: number | null;
}

interface NotificacionDestinatarioBackend {
  id_notificacion_destinatario: number;
  leida: boolean;
  fecha_lectura: string | null;
  id_notificacion: number | null;
  id_usuario: number | null;
}

interface UsuarioBackend {
  id_usuario: number;
  nombres: string;
  apellidos: string;
  correo: string;
  id_rol: number | null;
  estado: boolean;
}

interface RolBackend {
  id_rol: number;
  nombre: string;
}

@Component({
  selector: 'app-notificaciones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './notificaciones.html',
  styleUrls: ['./notificaciones.css']
})
export class Notificaciones {
  private readonly apiUrl =
    'https://geriapp-backend.onrender.com/api';

  pestanaActual: string = 'bandeja';
  textoBusquedaBandeja: string = '';
  textoBusquedaHistorial: string = '';
  tipoFiltro: string = 'todos';
  destinatarioSeleccionado: string = '';
  usuarioDestinatarioSeleccionado: number | null = null;
  usuarios: UsuarioBackend[] = [];
  roles: RolBackend[] = [];
  tipoNotificacion:
    'critica' | 'advertencia' | 'informacion' =
    'informacion';
  tituloNotificacion: string = '';
  mensajeNotificacion: string = '';
  mensajeError: string = '';
  mensajeExito: string = '';
  mensajeConfiguracion: string = '';
  notificacionesActivas: boolean = true;
  emailActivo: boolean = true;
  smsActivo: boolean = true;
  notificacionesPushActivas: boolean = true;

  notificaciones: Notificacion[] = [];

  /*
   * Bandeja:
   * contiene solamente las notificaciones
   * recibidas por el usuario actual.
   */

  /*
   * Historial:
   * contiene solamente las notificaciones
   * creadas por el usuario actual.
   */
  notificacionesHistorial: Notificacion[] = [];

  notificacionesDestinatarios:
    NotificacionDestinatarioBackend[] = [];

  // Evita solicitudes duplicadas mientras se actualiza el estado de lectura.
  actualizandoLecturasIds = new Set<number>();
  marcandoTodasLeidas = false;

  // Paginación del historial

  paginaHistorial: number = 1;
  registrosPorPaginaHistorial: number = 10;
  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) { }

  /**
   * Admite respuestas REST en arreglo directo o paginadas con { results: [] }.
   * No modifica los datos recibidos del backend.
   */
  private normalizarLista<T>(respuesta: unknown): T[] {
    if (Array.isArray(respuesta)) {
      return respuesta as T[];
    }

    if (respuesta !== null && typeof respuesta === 'object') {
      const objeto = respuesta as Record<string, unknown>;

      if (Array.isArray(objeto['results'])) {
        return objeto['results'] as T[];
      }

      if (Array.isArray(objeto['data'])) {
        return objeto['data'] as T[];
      }
    }

    console.warn(
      'La respuesta del backend no contiene una lista reconocible:',
      respuesta
    );

    return [];
  }

  private mismoId(
    primero: unknown,
    segundo: unknown
  ): boolean {
    const idPrimero = this.extraerId(primero);
    const idSegundo = this.extraerId(segundo);

    return idPrimero !== null &&
      idSegundo !== null &&
      idPrimero === idSegundo;
  }

  /**
   * Normaliza valores booleanos que pueden llegar desde Django como
   * true/false, 1/0 o las cadenas "true"/"false".
   */
  private esEstadoLeido(valor: unknown): boolean {
    if (typeof valor === 'boolean') {
      return valor;
    }

    if (typeof valor === 'number') {
      return valor === 1;
    }

    const normalizado = String(valor ?? '').trim().toLowerCase();
    return normalizado === 'true' || normalizado === '1' || normalizado === 'sí' || normalizado === 'si';
  }

  /**
   * DRF puede entregar una relación como número o como objeto relacionado.
   */
  private extraerId(valor: unknown): number | null {
    if (valor === null || valor === undefined || valor === '') {
      return null;
    }

    if (typeof valor === 'object') {
      const objeto = valor as Record<string, unknown>;
      return this.extraerId(
        objeto['id_notificacion'] ??
        objeto['id_notificacion_id'] ??
        objeto['notificacion_id'] ??
        objeto['notificacion'] ??
        objeto['id_usuario'] ??
        objeto['id_usuario_id'] ??
        objeto['usuario_id'] ??
        objeto['usuario'] ??
        objeto['id'] ??
        objeto['pk']
      );
    }

    const id = Number(valor);
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  private usuarioActivo(usuario: UsuarioBackend): boolean {
    return usuario.estado === true ||
      String(usuario.estado).toLowerCase() === 'true' ||
      String(usuario.estado) === '1';
  }

  private obtenerIdNotificacion(
    notificacion: Partial<NotificacionBackend> & { id?: number | string }
  ): number | null {
    return this.extraerId(
      notificacion.id_notificacion ?? notificacion.id
    );
  }

  /**
   * Obtiene los IDs de la relación incluso si DRF devuelve claves foráneas
   * como números, cadenas u objetos anidados.
   */
  private obtenerIdNotificacionDestinatario(
    relacion: NotificacionDestinatarioBackend | Record<string, unknown>
  ): number | null {
    const r = relacion as Record<string, unknown>;
    return this.extraerId(
      r['id_notificacion'] ??
      r['id_notificacion_id'] ??
      r['notificacion_id'] ??
      r['notificacion']
    );
  }

  private obtenerIdUsuarioDestinatario(
    relacion: NotificacionDestinatarioBackend | Record<string, unknown>
  ): number | null {
    const r = relacion as Record<string, unknown>;
    return this.extraerId(
      r['id_usuario'] ??
      r['id_usuario_id'] ??
      r['usuario_id'] ??
      r['usuario']
    );
  }

  private relacionPerteneceAUsuario(
    relacion: NotificacionDestinatarioBackend,
    idNotificacion: number,
    idUsuario: number
  ): boolean {
    return this.obtenerIdNotificacionDestinatario(relacion) === idNotificacion &&
      this.obtenerIdUsuarioDestinatario(relacion) === idUsuario;
  }

  /**
   * Ignora registros antiguos de eventos adversos que todavía puedan existir
   * en la base de datos. No se convierten en informativos para evitar
   * clasificarlos incorrectamente.
   */
  private esEventoAdverso(tipo: string): boolean {
    const tipoNormalizado = String(tipo ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[\s-]+/g, '_');

    return [
      'evento_adverso',
      'eventos_adversos',
      'adverso',
      'adverse_event'
    ].includes(tipoNormalizado);
  }


  ngOnInit(): void {
    // Primero se cargan usuarios y roles; después las notificaciones,
    // para que los nombres de destinatarios estén disponibles al mapearlas.
    this.cargarUsuariosYRoles();
  }

  private cargarUsuariosYRoles(): void {
    forkJoin({
      usuarios: this.http
        .get<unknown>(`${this.apiUrl}/usuarios/`)
        .pipe(
          map(respuesta => this.normalizarLista<UsuarioBackend>(respuesta)),
          catchError(error => {
            console.error('Error al cargar usuarios:', {
              status: error?.status,
              url: error?.url,
              message: error?.message,
              error
            });
            return of([] as UsuarioBackend[]);
          })
        ),
      roles: this.http
        .get<unknown>(`${this.apiUrl}/roles/`)
        .pipe(
          map(respuesta => this.normalizarLista<RolBackend>(respuesta)),
          catchError(error => {
            console.error('Error al cargar roles:', {
              status: error?.status,
              url: error?.url,
              message: error?.message,
              error
            });
            return of([] as RolBackend[]);
          })
        )
    }).subscribe({
      next: ({ usuarios, roles }) => {
        this.usuarios = usuarios;
        this.roles = roles;

        console.log('Usuarios disponibles para resolver destinatarios:', this.usuarios);

        this.cdr.detectChanges();
        this.listar();
      }
    });
  }

  get usuariosDelRolSeleccionado(): UsuarioBackend[] {
    let nombreRol = '';

    if (
      this.destinatarioSeleccionado ===
      'Todos los Cuidadores'
    ) {
      nombreRol = 'Cuidador';
    } else if (
      this.destinatarioSeleccionado ===
      'Todos los Encargados'
    ) {
      nombreRol = 'Encargado';
    } else if (
      this.destinatarioSeleccionado ===
      'Todos los Administradores'
    ) {
      nombreRol = 'Administrador';
    }

    if (!nombreRol) {
      return [];
    }

    const rol =
      this.roles.find(
        item =>
          String(item.nombre ?? '').trim().toLowerCase() ===
          nombreRol.trim().toLowerCase()
      );

    if (!rol) {
      return [];
    }

    return this.usuarios.filter(
      usuario =>
        this.usuarioActivo(usuario) &&
        this.mismoId(usuario.id_rol, rol.id_rol)
    );
  }

  listar(): void {
    const idUsuarioActual = this.obtenerIdUsuarioActual();

    if (!idUsuarioActual) {
      console.error(
        'No se encontró id_usuario (ni id equivalente) en localStorage.usuario.'
      );
      this.notificaciones = [];
      this.notificacionesHistorial = [];
      return;
    }

    forkJoin({
      notificaciones: this.http
        .get<unknown>(`${this.apiUrl}/notificaciones/`)
        .pipe(
          map(respuesta =>
            this.normalizarLista<NotificacionBackend>(respuesta)
          )
        ),
      destinatarios: this.http
        .get<unknown>(`${this.apiUrl}/notificacion_destinatario/`)
        .pipe(
          map(respuesta => {
            const lista =
              this.normalizarLista<NotificacionDestinatarioBackend>(respuesta);

            console.log(
              'Relaciones de destinatarios recibidas del backend:',
              lista
            );

            return lista;
          }),
          catchError(error => {
            // Una falla de este endpoint no debe bloquear la carga
            // de las notificaciones ni del historial.
            console.error(
              'Error HTTP al consultar destinatarios:',
              {
                status: error?.status,
                url: error?.url,
                message: error?.message,
                response: error?.error
              }
            );

            this.notificacionesDestinatarios = [];
            return of([] as NotificacionDestinatarioBackend[]);
          })
        )
    }).subscribe({
      next: ({ notificaciones, destinatarios }) => {
        this.notificacionesDestinatarios = destinatarios;

        // Bandeja: mostrar únicamente las notificaciones creadas/enviadas
        // por el usuario que inició sesión, igual que el Historial.
        // No incluir notificaciones creadas por otros usuarios.
        this.notificaciones = notificaciones
          .filter(notificacion =>
            !this.esEventoAdverso(notificacion.tipo) &&
            this.mismoId(notificacion.id_usuario, idUsuarioActual)
          )
          .sort((a, b) =>
            (this.obtenerIdNotificacion(b) ?? 0) -
            (this.obtenerIdNotificacion(a) ?? 0)
          )
          .map(notificacion => {
            const idNotificacion = this.obtenerIdNotificacion(notificacion);
            const mapeada = this.mapearNotificacion(notificacion);

            // Para una notificación enviada, se muestra como leída cuando
            // todos sus destinatarios la han leído, igual que en Historial.
            const relacionesNotificacion = destinatarios.filter(destinatario =>
              this.obtenerIdNotificacionDestinatario(destinatario) === idNotificacion
            );

            mapeada.leida = relacionesNotificacion.length > 0 &&
              relacionesNotificacion.every(destinatario =>
                this.esEstadoLeido(destinatario.leida)
              );

            mapeada.destinatario = idNotificacion !== null
              ? this.obtenerDestinatarioNotificacion(idNotificacion, destinatarios)
              : 'Sin destinatario registrado';

            return mapeada;
          });

        // Historial: notificaciones creadas por el usuario actual.
        this.notificacionesHistorial = notificaciones
          .filter(notificacion =>
            !this.esEventoAdverso(notificacion.tipo) &&
            this.mismoId(notificacion.id_usuario, idUsuarioActual)
          )
          .sort((a, b) =>
            (this.obtenerIdNotificacion(b) ?? 0) -
            (this.obtenerIdNotificacion(a) ?? 0)
          )
          .map(notificacion => {
            const idNotificacion = this.obtenerIdNotificacion(notificacion);
            const mapeada = this.mapearNotificacion(notificacion);
            const relacionesNotificacion = destinatarios.filter(destinatario =>
              this.obtenerIdNotificacionDestinatario(destinatario) === idNotificacion
            );

            // En el historial solo se considera leída cuando existe al menos
            // un destinatario y todos los destinatarios la han leído.
            mapeada.leida = relacionesNotificacion.length > 0 &&
              relacionesNotificacion.every(destinatario =>
                this.esEstadoLeido(destinatario.leida)
              );

            mapeada.destinatario = idNotificacion !== null
              ? this.obtenerDestinatarioNotificacion(idNotificacion, destinatarios)
              : 'Sin destinatario registrado';

            return mapeada;
          });

        // Si cambió el conjunto filtrado, evita dejar la paginación fuera de rango.
        this.paginaHistorial = Math.min(
          Math.max(1, this.paginaHistorial),
          Math.max(1, this.totalPaginasHistorial)
        );

        console.log('Bandeja del usuario:', this.notificaciones);
        console.log('Historial del usuario:', this.notificacionesHistorial);
        this.cdr.detectChanges();
      },
      error: error => {
        console.error('Error al cargar las notificaciones:', {
          status: error?.status,
          url: error?.url,
          message: error?.message,
          error
        });

        const urlError = String(error?.url ?? '');
        const esConsultaDestinatarios =
          urlError.includes('/notificacion_destinatario/');

        const mensaje = error?.status === 0
          ? 'No se pudo conectar con el servidor. Verifica que el backend esté disponible.'
          : error?.status === 401 || error?.status === 403
            ? 'El servidor rechazó la consulta. Verifica tu sesión y permisos.'
            : error?.status === 404 && esConsultaDestinatarios
              ? 'No se encontró el endpoint /notificacion_destinatario/. Verifica la ruta configurada en Django.'
              : error?.status === 404
                ? 'No se encontró el endpoint /notificaciones/ en el backend.'
                : esConsultaDestinatarios
                  ? 'No fue posible consultar los destinatarios. Revisa la respuesta del endpoint /notificacion_destinatario/ en la consola.'
                  : 'No fue posible consultar las notificaciones. Revisa la respuesta del backend en la consola.';

        alertaError('No fue posible cargar las notificaciones', mensaje);
      }
    });
  }

  private obtenerDestinatarioNotificacion(
    idNotificacion: number,
    destinatarios: NotificacionDestinatarioBackend[]
  ): string {
    /*
     * Se recupera el destinatario con la misma relación que utiliza
     * el TS de referencia que sí funciona:
     * NotificacionDestinatario.id_notificacion -> Notificacion
     * NotificacionDestinatario.id_usuario -> Usuario
     *
     * Se compara el ID directamente, convirtiéndolo a número para
     * admitir que Django lo entregue como número o como texto.
     * No se depende de extraer IDs de objetos relacionados.
     */
    const relaciones = destinatarios.filter(relacion =>
      this.obtenerIdNotificacionDestinatario(relacion) === Number(idNotificacion)
    );

    if (relaciones.length === 0) {
      return 'General';
    }

    const nombres = relaciones.map(relacion => {
      const idUsuario = this.obtenerIdUsuarioDestinatario(relacion);

      const usuario = this.usuarios.find(item =>
        this.mismoId(item.id_usuario, idUsuario)
      );

      if (usuario) {
        return `${usuario.nombres ?? ''} ${usuario.apellidos ?? ''}`.trim();
      }

      return idUsuario !== null
        ? 'Usuario específico'
        : 'Usuario no identificado';
    });

    return [...new Set(nombres)].join(', ');
  }

  private mapearNotificacion(
    notificacion: NotificacionBackend
  ): Notificacion {
    const tipo =
      this.normalizarTipo(
        notificacion.tipo
      );

    return {
      id:
        this.obtenerIdNotificacion(notificacion) ?? 0,
      titulo:
        String(notificacion.titulo ?? ''),
      mensaje:
        String(notificacion.mensaje ?? ''),
      tipo:
        tipo,
      tiempo:
        this.formatearFecha(
          notificacion.fecha_hora
        ),
      icono:
        this.obtenerIcono(tipo)
    };
  }

  cambiarPestana(
    pestana: string
  ): void {
    this.pestanaActual =
      pestana;

    this.mensajeError = '';
    this.mensajeExito = '';
  }

  // Los indicadores superiores corresponden al historial de notificaciones creadas.
  get totalNotificaciones(): number {
    return this.notificacionesHistorial.length;
  }

  get totalNoLeidas(): number {
    return this.notificacionesHistorial.filter(
      notificacion => !notificacion.leida
    ).length;
  }

  // Este contador se utiliza únicamente para habilitar "Marcar todas leídas" en la bandeja.
  get totalNoLeidasBandeja(): number {
    return this.notificaciones.filter(
      notificacion => !notificacion.leida
    ).length;
  }

  get totalCriticas(): number {
    return this.notificacionesHistorial.filter(
      notificacion => notificacion.tipo === 'critica'
    ).length;
  }

  get totalAdvertencias(): number {
    return this.notificacionesHistorial.filter(
      notificacion => notificacion.tipo === 'advertencia'
    ).length;
  }

  get caracteresRestantes(): number {
    return 300 - this.mensajeNotificacion.length;
  }

  private normalizarTextoBusqueda(valor: string): string {
    return String(valor ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  get notificacionesFiltradas(): Notificacion[] {
    const texto = this.normalizarTextoBusqueda(this.textoBusquedaBandeja);

    return this.notificaciones.filter(notificacion => {
      const titulo = this.normalizarTextoBusqueda(notificacion.titulo);
      const mensaje = this.normalizarTextoBusqueda(notificacion.mensaje);
      const destinatario = this.normalizarTextoBusqueda(notificacion.destinatario || '');
      const tipo = this.normalizarTextoBusqueda(notificacion.tipo);

      const coincideTexto =
        !texto ||
        titulo.includes(texto) ||
        mensaje.includes(texto) ||
        destinatario.includes(texto) ||
        tipo.includes(texto);

      const coincideTipo =
        this.tipoFiltro === 'todos' ||
        notificacion.tipo === this.tipoFiltro;

      return coincideTexto && coincideTipo;
    });
  }

  get notificacionesHistorialFiltradas(): Notificacion[] {
    const texto = this.normalizarTextoBusqueda(this.textoBusquedaHistorial);

    if (!texto) {
      return this.notificacionesHistorial;
    }

    return this.notificacionesHistorial.filter(notificacion =>
      this.normalizarTextoBusqueda(notificacion.titulo).includes(texto) ||
      this.normalizarTextoBusqueda(notificacion.mensaje).includes(texto) ||
      this.normalizarTextoBusqueda(notificacion.destinatario || '').includes(texto) ||
      this.normalizarTextoBusqueda(notificacion.tipo).includes(texto)
    );
  }
  get totalPaginasHistorial(): number {
    return Math.ceil(
      this.notificacionesHistorialFiltradas.length /
      this.registrosPorPaginaHistorial
    );
  }
  get paginasHistorial(): number[] {
    return Array.from(
      { length: this.totalPaginasHistorial },
      (_, i) => i + 1
    );
  }
  get inicioHistorial(): number {
    return (
      (this.paginaHistorial - 1) *
      this.registrosPorPaginaHistorial
    );
  }

  get finHistorial(): number {
    return Math.min(
      this.inicioHistorial + this.registrosPorPaginaHistorial,
      this.notificacionesHistorialFiltradas.length
    );
  }

  get notificacionesHistorialPaginadas(): Notificacion[] {
    return this.notificacionesHistorialFiltradas.slice(
      this.inicioHistorial,
      this.finHistorial
    );
  }

  cambiarPaginaHistorial(pagina: number): void {
    if (
      pagina < 1 ||
      pagina > this.totalPaginasHistorial
    ) {
      return;
    }

    this.paginaHistorial = pagina;
  }

  seleccionarFiltro(tipo: string): void {
    this.tipoFiltro = tipo;

    if (tipo === 'todos') {
      // Al volver a Todos se limpia la búsqueda para recuperar la bandeja completa.
      this.textoBusquedaBandeja = '';
    }
  }


  enviarNotificacionManual(): void {
    this.mensajeError = '';
    this.mensajeExito = '';

    if (
      !this.destinatarioSeleccionado.trim()
    ) {
      alertaAdvertencia('Campos incompletos', 'Debe seleccionar un destinatario válido.');
      return;
    }

    if (
      !this.tituloNotificacion.trim()
    ) {
      alertaAdvertencia('Campos incompletos', 'Debe ingresar un título para la notificación.');
      return;
    }

    if (
      !this.mensajeNotificacion.trim()
    ) {
      alertaAdvertencia('Campos incompletos', 'El contenido del mensaje no puede estar vacío.');
      return;
    }

    const idUsuario =
      this.obtenerIdUsuarioActual();

    if (!idUsuario) {
      alertaError('Error', 'No se pudo identificar el usuario actual.');
      return;
    }

    this.obtenerUsuariosDestinatarios()
      .subscribe({
        next: (usuariosDestinatarios) => {
          if (
            usuariosDestinatarios.length === 0
          ) {
            alertaAdvertencia('Sin destinatarios', 'No se encontraron usuarios para el destinatario seleccionado.');
            return;
          }


          const nuevaNotificacion = {
            titulo:
              this.tituloNotificacion.trim(),
            tipo:
              this.tipoNotificacion,
            mensaje:
              this.mensajeNotificacion.trim(),
            enviar_correo:
              this.emailActivo,
            fecha_hora:
              new Date().toISOString(),
            estado:
              true,
            id_paciente:
              null,
            id_usuario:
              idUsuario
          };

          console.log(
            'Enviando notificación:',
            nuevaNotificacion
          );

          this.http.post<NotificacionBackend>(
            `${this.apiUrl}/notificaciones/`,
            nuevaNotificacion
          ).subscribe({
            next: (respuesta) => {
              console.log(
                'Notificación creada:',
                respuesta
              );

              const idCreada = this.obtenerIdNotificacion(respuesta);

              if (!idCreada) {
                console.error(
                  'El backend creó la notificación, pero no devolvió id_notificacion ni id:',
                  respuesta
                );
                alertaError(
                  'Respuesta incompleta',
                  'El servidor recibió la notificación, pero no devolvió su identificador. Verifica el registro en el backend antes de volver a enviarla.'
                );
                this.listar();
                return;
              }

              this.crearDestinatarios(
                idCreada,
                usuariosDestinatarios,
                respuesta
              );
            },
            error: (error) => {
              console.error(
                'Error al crear la notificación:',
                error
              );

              alertaError('Error', 'No fue posible crear la notificación.');
            }
          });
        },
        error: (error) => {
          console.error(
            'Error al obtener los destinatarios:',
            error
          );

          alertaError('Error', 'No fue posible identificar los destinatarios.');
        }
      });
  }


  private obtenerUsuariosDestinatarios():
    Observable<UsuarioBackend[]> {

    /*
     * Se conserva el flujo de la versión que funcionaba:
     * consultar nuevamente usuarios y roles al momento de enviar.
     *
     * No dependemos de this.usuarios / this.roles, porque esas listas
     * pueden estar vacías o desactualizadas cuando se pulsa Enviar.
     */
    return forkJoin({
      usuarios: this.http
        .get<unknown>(`${this.apiUrl}/usuarios/`)
        .pipe(
          map(respuesta =>
            this.normalizarLista<UsuarioBackend>(respuesta)
          )
        ),
      roles: this.http
        .get<unknown>(`${this.apiUrl}/roles/`)
        .pipe(
          map(respuesta =>
            this.normalizarLista<RolBackend>(respuesta)
          )
        )
    }).pipe(
      map(({ usuarios, roles }) => {

        // Si se eligió una persona específica, se conserva únicamente
        // esa persona, siempre que esté activa.
        if (this.usuarioDestinatarioSeleccionado !== null) {
          return usuarios.filter(usuario =>
            this.usuarioActivo(usuario) &&
            this.mismoId(
              usuario.id_usuario,
              this.usuarioDestinatarioSeleccionado
            )
          );
        }

        // Si no se eligió una persona, se aplica el destinatario general
        // seleccionado: todos los cuidadores, encargados, administradores
        // o todo el personal.
        return this.filtrarUsuariosDestinatarios(
          usuarios,
          roles
        );
      })
    );
  }

  private filtrarUsuariosDestinatarios(
    usuarios: UsuarioBackend[],
    roles: RolBackend[]
  ): UsuarioBackend[] {
    const destinatario =
      this.destinatarioSeleccionado.trim();

    if (
      destinatario ===
      'Todo el Personal del Geriátrico'
    ) {
      return usuarios.filter(
        usuario =>
          this.usuarioActivo(usuario)
      );
    }

    let nombreRol = '';

    if (
      destinatario ===
      'Todos los Cuidadores'
    ) {
      nombreRol =
        'Cuidador';
    } else if (
      destinatario ===
      'Todos los Encargados'
    ) {
      nombreRol =
        'Encargado';
    } else if (
      destinatario ===
      'Todos los Administradores'
    ) {
      nombreRol =
        'Administrador';
    }

    if (!nombreRol) {
      return [];
    }

    const rol =
      roles.find(
        item =>
          String(item.nombre ?? '').trim().toLowerCase() ===
          nombreRol.trim().toLowerCase()
      );

    if (!rol) {
      return [];
    }

    return usuarios.filter(
      usuario =>
        this.usuarioActivo(usuario) &&
        this.mismoId(usuario.id_rol, rol.id_rol)
    );
  }

  private crearDestinatarios(
    idNotificacion: number,
    usuarios: UsuarioBackend[],
    respuestaNotificacion: NotificacionBackend
  ): void {
    const solicitudes =
      usuarios.map(
        usuario => {
          const destinatario = {
            leida:
              false,
            fecha_lectura:
              null,
            id_notificacion:
              idNotificacion,
            id_usuario:
              usuario.id_usuario
          };

          return this.http.post<NotificacionDestinatarioBackend>(
            `${this.apiUrl}/notificacion_destinatario/`,
            destinatario
          );
        }
      );

    forkJoin(solicitudes).subscribe({
      next: (destinatariosCreados) => {
        console.log(
          'Destinatarios creados:',
          destinatariosCreados
        );

        const notificacionCreada =
          this.mapearNotificacion(
            respuestaNotificacion
          );

        notificacionCreada.destinatario =
          this.obtenerTextoDestinatario();

        const idUsuarioActual =
          this.obtenerIdUsuarioActual();

        const esDestinatario =
          destinatariosCreados.some(
            destinatario =>
              this.obtenerIdUsuarioDestinatario(destinatario) === idUsuarioActual
          );

        if (esDestinatario) {
          notificacionCreada.leida =
            false;

          this.notificaciones.unshift(
            notificacionCreada
          );
        }

        this.notificacionesDestinatarios =
          this.notificacionesDestinatarios.concat(
            destinatariosCreados
          );

        /*
         * Como el usuario actual es quien creó
         * la notificación, también la agregamos
         * al historial.
         */
        this.notificacionesHistorial.unshift(
          notificacionCreada
        );


        // Cerrar primero el modal Angular. Si permanece montado, sus capas
        // visuales pueden cubrir SweetAlert aunque este tenga un z-index alto.
        this.limpiarFormulario();
        this.pestanaActual = 'bandeja';
        this.textoBusquedaBandeja = '';
        this.tipoFiltro = 'todos';
        this.cdr.detectChanges();

        // Mostrar la confirmación cuando el modal ya fue retirado del DOM.
        alertaExito(
          'Notificación creada',
          'La notificación se envió y se asignó correctamente a los destinatarios.'
        ).then(resultado => {
          if (resultado.isConfirmed) {
            // Actualizar la bandeja después de que el usuario confirme.
            this.listar();
            this.cdr.detectChanges();
          }
        });
      },
      error: (error) => {
        console.error(
          'Error al crear los destinatarios:',
          error
        );

        alertaError('Error', 'La notificación fue creada, pero no fue posible asignar todos los destinatarios.');

        this.listar();
      }
    });
  }

  private obtenerTextoDestinatario(): string {
    if (
      this.usuarioDestinatarioSeleccionado !== null
    ) {
      const usuario =
        this.usuarios.find(
          item =>
            this.mismoId(item.id_usuario, this.usuarioDestinatarioSeleccionado)
        );

      if (usuario) {
        return `${usuario.nombres} ${usuario.apellidos}`;
      }
    }

    return this.destinatarioSeleccionado;
  }

  private obtenerIdUsuarioActual(): number | null {
    const usuarioGuardado = localStorage.getItem('usuario');

    if (!usuarioGuardado) {
      return null;
    }

    try {
      const usuario = JSON.parse(usuarioGuardado);
      return this.extraerId(
        usuario?.id_usuario ??
        usuario?.id ??
        usuario?.pk ??
        usuario?.user?.id_usuario ??
        usuario?.user?.id
      );
    } catch (error) {
      console.error(
        'Error al interpretar el usuario guardado en localStorage:',
        error
      );
      return null;
    }
  }

  obtenerEtiquetaTipo(tipo: 'critica' | 'advertencia' | 'informacion'): string {
    switch (tipo) {
      case 'critica':
        return 'Crítica';
      case 'advertencia':
        return 'Advertencia';
      default:
        return 'Informativa';
    }
  }

  private obtenerEstiloInsigniaTipo(tipo: 'critica' | 'advertencia' | 'informacion'): string {
    const estilos = {
      critica: 'background:#ffe3e5;color:#c62836;',
      advertencia: 'background:#dce7ff;color:#244bb4;',
      informacion: 'background:#e8f0ff;color:#4771c9;'
    };
    return estilos[tipo];
  }

  private obtenerIcono(
    tipo:
      'critica' |
      'advertencia' |
      'informacion'
  ): string {
    switch (tipo) {
      case 'critica':
        return 'fa-solid fa-triangle-exclamation';

      case 'advertencia':
        return 'fa-solid fa-circle-exclamation';

      default:
        return 'fa-regular fa-bell';
    }
  }

  private normalizarTipo(
    tipo: string
  ):
    'critica' |
    'advertencia' |
    'informacion' {
    const tipoNormalizado = String(tipo ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[\s-]+/g, '_');

    if (
      [
        'critica',
        'critico',
        'critical',
        'alerta',
        'alerta_critica',
        'alerta_critico',
        'critica_alerta',
        'critico_alerta'
      ].includes(tipoNormalizado)
    ) {
      return 'critica';
    }

    if (
      [
        'advertencia',
        'warning',
        'warn',
        'advertencias'
      ].includes(tipoNormalizado)
    ) {
      return 'advertencia';
    }

    if (
      [
        'informacion',
        'informativa',
        'informativo',
        'informativo_general',
        'informacion_general',
        'info',
        'general'
      ].includes(tipoNormalizado)
    ) {
      return 'informacion';
    }

    console.warn('Tipo de notificación no reconocido; se clasificará como informativa:', tipo);
    return 'informacion';
  }

  private formatearFecha(
    fecha: string
  ): string {
    const fechaNotificacion = new Date(fecha);

    if (Number.isNaN(fechaNotificacion.getTime())) {
      return 'Fecha no disponible';
    }

    return fechaNotificacion.toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  }

  private limpiarFormulario(): void {
    this.tituloNotificacion = '';
    this.mensajeNotificacion = '';
    this.destinatarioSeleccionado = '';
    this.usuarioDestinatarioSeleccionado =
      null;
    this.tipoNotificacion =
      'informacion';
    this.emailActivo = true;
  }

  marcarLeida(id: number): void {
    const idUsuario = this.obtenerIdUsuarioActual();

    if (!idUsuario) {
      alertaError('Error', 'No se pudo identificar el usuario actual.');
      return;
    }

    if (this.actualizandoLecturasIds.has(id) || this.marcandoTodasLeidas) {
      return;
    }

    const notificacion = this.notificaciones.find(item => item.id === id);
    if (!notificacion || notificacion.leida) {
      // Una notificación leída no puede volver a marcarse como no leída.
      return;
    }

    const relacion = this.notificacionesDestinatarios.find(destinatario =>
      this.relacionPerteneceAUsuario(destinatario, id, idUsuario)
    );

    if (!relacion) {
      alertaError(
        'No se pudo actualizar el estado',
        'No existe una relación de destinatario para esta notificación y usuario.'
      );
      return;
    }

    if (this.esEstadoLeido(relacion.leida)) {
      notificacion.leida = true;
      this.actualizarEstadoHistorial(id);
      this.cdr.detectChanges();
      return;
    }

    this.actualizandoLecturasIds.add(id);

    // Solo se envía leida=true. Nunca se permite revertir el estado.
    this.http.patch<NotificacionDestinatarioBackend>(
      `${this.apiUrl}/notificacion_destinatario/${relacion.id_notificacion_destinatario}/`,
      { leida: true }
    ).subscribe({
      next: respuesta => {
        relacion.leida = this.esEstadoLeido(respuesta.leida);
        relacion.fecha_lectura = respuesta.fecha_lectura ?? new Date().toISOString();
        notificacion.leida = relacion.leida;

        this.actualizarEstadoHistorial(id);
        this.actualizandoLecturasIds.delete(id);
        this.cdr.detectChanges();
      },
      error: error => {
        console.error('Error al marcar la notificación como leída:', error);
        this.actualizandoLecturasIds.delete(id);
        this.listar();
        alertaError(
          'No se pudo actualizar el estado',
          'El servidor no confirmó que la notificación se marcara como leída.'
        );
      }
    });
  }

  private actualizarEstadoHistorial(id: number): void {
    const notificacionHistorial = this.notificacionesHistorial.find(
      item => this.mismoId(item.id, id)
    );

    if (!notificacionHistorial) {
      return;
    }

    const relacionesNotificacion = this.notificacionesDestinatarios.filter(
      item => this.mismoId(item.id_notificacion, id)
    );

    notificacionHistorial.leida = relacionesNotificacion.length > 0 &&
      relacionesNotificacion.every(item => this.esEstadoLeido(item.leida));
  }

  marcarTodasLeidas(): void {
    if (this.marcandoTodasLeidas) {
      return;
    }

    const idUsuario = this.obtenerIdUsuarioActual();
    if (!idUsuario) {
      alertaError('Error', 'No se pudo identificar el usuario actual.');
      return;
    }

    // Solo relaciones pendientes del usuario actual; la bandeja ya está
    // limitada a notificaciones que realmente recibió este usuario.
    const relacionesPendientes = this.notificacionesDestinatarios.filter(relacion =>
      this.obtenerIdUsuarioDestinatario(relacion) === idUsuario &&
      !this.esEstadoLeido(relacion.leida) &&
      this.notificaciones.some(notificacion =>
        this.mismoId(notificacion.id, relacion.id_notificacion)
      )
    );

    if (relacionesPendientes.length === 0) {
      return;
    }

    this.marcandoTodasLeidas = true;
    const fechaLectura = new Date().toISOString();

    const solicitudes = relacionesPendientes.map(relacion =>
      this.http.patch<NotificacionDestinatarioBackend>(
        `${this.apiUrl}/notificacion_destinatario/${relacion.id_notificacion_destinatario}/`,
        { leida: true }
      )
    );

    forkJoin(solicitudes).subscribe({
      next: respuestas => {
        respuestas.forEach((respuesta, indice) => {
          const relacion = relacionesPendientes[indice];
          relacion.leida = this.esEstadoLeido(respuesta.leida);
          relacion.fecha_lectura = respuesta.fecha_lectura ?? fechaLectura;

          const idNotificacion = this.obtenerIdNotificacionDestinatario(relacion);
          const notificacion = this.notificaciones.find(item =>
            this.mismoId(item.id, idNotificacion)
          );

          if (notificacion) {
            notificacion.leida = relacion.leida;
          }

          if (idNotificacion !== null) {
            this.actualizarEstadoHistorial(idNotificacion);
          }
        });

        this.marcandoTodasLeidas = false;
        this.cdr.detectChanges();
        alertaExito(
          'Notificaciones actualizadas',
          'Todas las notificaciones pendientes se marcaron como leídas correctamente.'
        );
      },
      error: error => {
        console.error('Error al marcar todas las notificaciones como leídas:', error);
        this.marcandoTodasLeidas = false;
        this.listar();
        alertaError(
          'No fue posible completar la acción',
          'El servidor rechazó una o más actualizaciones. Se volvió a consultar el estado real de las notificaciones.'
        );
      }
    });
  }

  eliminarNotificacion(id: number): void {

    const notificacion =
      this.notificaciones.find(item => item.id === id) ||
      this.notificacionesHistorial.find(item => item.id === id);

    const titulo = notificacion?.titulo || 'esta notificación';

    alertaEliminar(titulo, 'notificación').then((resultado) => {

      if (!resultado.isConfirmed) {
        return;
      }

      this.http.delete(`${this.apiUrl}/notificaciones/${id}/`).subscribe({

        next: () => {
          this.notificaciones = this.notificaciones.filter(n => n.id !== id);
          this.notificacionesHistorial = this.notificacionesHistorial.filter(n => n.id !== id);
          this.notificacionesDestinatarios = this.notificacionesDestinatarios.filter(
            d => this.obtenerIdNotificacionDestinatario(d) !== id
          );

          this.cdr.detectChanges();

          alertaExito('Eliminada', 'La notificación fue eliminada correctamente.');
        },

        error: (error) => {
          console.error('Error al eliminar la notificación:', error);
          alertaError('Error', 'No fue posible eliminar la notificación.');
        }
      });
    });
  }

  verDetalle(notificacion: Notificacion): void {

    mostrarAlerta({
      tono: 'azul',
      icono: 'question',
      iconoSvg: svgIcono('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>'),
      titulo: notificacion.titulo,
      html: `
      <div class="text-left text-[1.05rem] leading-relaxed text-slate-700 space-y-1.5">
        <p>${escaparHtml(notificacion.mensaje)}</p>
        <p class="flex items-center gap-2"><strong class="font-bold">Tipo:</strong>
          <span style="${this.obtenerEstiloInsigniaTipo(notificacion.tipo)}display:inline-flex;align-items:center;min-height:18px;padding:2px 7px;border-radius:999px;font-size:9px;font-weight:700;line-height:1.2;">
            ${escaparHtml(this.obtenerEtiquetaTipo(notificacion.tipo))}
          </span>
        </p>
        <p><strong class="font-bold">Fecha:</strong> ${escaparHtml(notificacion.tiempo)}</p>
        <p><strong class="font-bold">Destinatario:</strong> ${escaparHtml(notificacion.destinatario || 'General')}</p>
      </div>
    `,
      confirmar: 'Cerrar'
    });
  }
}
