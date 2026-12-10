import { crearEjemplo, minutoDeAvance, repartirTurnos, resumirTurnos, simularAveria } from './planificador.mjs';
import { guardarPlanSupabase, leerPlanSupabase } from './repositorio.mjs';

const $ = (id) => document.getElementById(id);
const etiquetas = {
  terminado: 'Terminados', en_curso: 'En marcha', previsto: 'Programados', pendiente: 'Pendientes', ausente: 'Ausentes',
};
const prioridad = ['en_curso', 'previsto', 'pendiente', 'ausente', 'terminado'];
const hora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' });
const fecha = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

function aviso(texto) {
  $('plan-aviso').textContent = texto;
  $('plan-aviso').hidden = !texto;
}

function casilla(nombre, valor, texto, marcada) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  Object.assign(input, { type: 'checkbox', name: nombre, value: valor, checked: marcada });
  label.append(input, texto);
  return label;
}

function opcionesProtocolo(datos) {
  return datos.protocolo.flatMap((p) => {
    const test = datos.test.find((t) => t.id_test === p.id_test);
    const metricas = datos.metrica.filter((m) => m.id_protocolo === p.id_protocolo && m.obligatoria);
    return p.estado === 'vigente' && test?.admite_registro && metricas.length === 1
      ? [[p.id_protocolo, test.nombre, p.version]]
      : [];
  });
}

export function iniciarVistaPlanificador({ datos, conectado, token, acceder, abrirResultado }) {
  let plan;
  let ejemplo = false;
  let simulada = false;
  let minuto = 0;
  let ocupado = false;
  let cambiado = false;
  const config = $('plan-config');
  const formularioReajuste = $('plan-reajuste');
  const estaciones = $('plan-estaciones');
  const cuerpo = $('plan-filas');
  const listaAlumnos = $('plan-alumnos');
  const campoAlias = $('plan-alias-deportista');
  const altas = new Map();
  let accesoAnterior = '';

  function mostrarVista(planificando) {
    $('vista-resultados').hidden = planificando;
    $('vista-planificador').hidden = !planificando;
    $('ver-resultados').setAttribute('aria-pressed', String(!planificando));
    $('ver-planificador').setAttribute('aria-pressed', String(planificando));
  }

  function actualizarAcceso() {
    if (accesoAnterior && !token()) {
      plan = undefined;
      config.reset();
      listaAlumnos.replaceChildren();
      $('plan-lista').replaceChildren();
      $('plan-asistencia').replaceChildren();
      cuerpo.replaceChildren();
      $('plan-titulo-activo').textContent = '';
      altas.clear();
      config.hidden = true;
      $('plan-activo').hidden = true;
      aviso('');
    }
    accesoAnterior = token();
    $('cuenta').disabled = ocupado;
    $('plan-archivos').hidden = !conectado();
    $('plan-cargar-lista').textContent = token() ? 'Consultar sesiones guardadas' : 'Acceso del equipo';
    if (!token()) {
      $('plan-lista-campo').hidden = true;
      $('plan-abrir').hidden = true;
      if (plan?.sesion.revision) {
        plan = undefined;
        config.hidden = true;
        $('plan-activo').hidden = true;
      }
    }
    config.inert = ocupado;
    $('plan-guardar-borrador').hidden = !conectado();
    $('plan-anadir-estacion').disabled = !opcionesProtocolo(datos()).length;
    $('plan-guardar').hidden = !plan || ejemplo || !conectado();
    $('plan-guardar').disabled = ocupado || !cambiado;
  }

  function bloqueEstacion(guardada) {
    const bloque = $('plan-estacion-template').content.firstElementChild.cloneNode(true);
    bloque.dataset.idEstacion = guardada?.id_estacion ?? crypto.randomUUID();
    const protocolo = bloque.querySelector('select');
    const disponibles = opcionesProtocolo(datos());
    protocolo.replaceChildren(...disponibles.map(([id, nombre, version]) => new Option(nombre + ' · v' + version, id)));
    const nombre = bloque.querySelector('[name="nombre_estacion"]');
    nombre.value = disponibles[0]?.[1] ?? '';
    protocolo.addEventListener('change', () => {
      nombre.value = disponibles.find(([id]) => id === protocolo.value)?.[1] ?? '';
    });
    if (guardada) {
      protocolo.value = guardada.id_protocolo;
      nombre.value = guardada.nombre;
      bloque.querySelector('[name="material"]').value = guardada.material;
      bloque.querySelector('[name="puestos"]').value = guardada.puestos_operativos;
      bloque.querySelector('[name="duracion"]').value = guardada.minutos_por_deportista;
      bloque.querySelector('[name="descanso"]').value = guardada.descanso_minimo;
    }
    bloque.querySelector('[data-quitar-estacion]').addEventListener('click', () => {
      bloque.remove();
      actualizarEstaciones();
    });
    estaciones.append(bloque);
    actualizarEstaciones();
  }

  function actualizarEstaciones() {
    Array.from(estaciones.children).forEach((bloque, indice) => {
      bloque.querySelector('legend').textContent = 'Estación ' + (indice + 1);
    });
  }

  function abrirConfiguracion(borrador) {
    plan = borrador ?? {
      sesion: { id_sesion: crypto.randomUUID(), revision: 0 }, participacion: [], estacion: [], turno: [],
    };
    ejemplo = false;
    cambiado = false;
    aviso('');
    altas.clear();
    const activos = new Map(datos().deportista.filter((d) => d.activo).map((d) => [d.id_deportista, d.alias]));
    for (const p of plan.participacion) {
      if (p.alias && !activos.has(p.id_deportista)) activos.set(p.id_deportista, p.alias);
    }
    const elegidos = new Set(plan.participacion.map((p) => p.id_deportista));
    config.reset();
    listaAlumnos.replaceChildren(...Array.from(activos, ([id, alias]) =>
      casilla('alumno', id, alias, elegidos.has(id))));
    const inicio = borrador ? new Date(plan.sesion.fecha_inicio) : new Date();
    config.elements.fecha.value = new Date(inicio.getTime() - inicio.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    if (borrador) {
      config.elements.nombre.value = plan.sesion.nombre;
      config.elements.minutos.value = plan.sesion.minutos_disponibles;
      config.elements.evaluadores.value = plan.sesion.evaluadores_disponibles;
    }
    estaciones.replaceChildren();
    plan.estacion.forEach(bloqueEstacion);
    config.hidden = false;
    $('plan-activo').hidden = true;
    actualizarAcceso();
    config.elements.nombre.focus();
  }

  function anadirDeportista() {
    if (ocupado || config.hidden) return;
    const alias = campoAlias.value.trim();
    if (!alias || Array.from(alias).length > 160) {
      aviso('Escribe un nombre o alias de hasta 160 caracteres.');
      campoAlias.focus();
      return;
    }
    const id = 'aula-dep-' + crypto.randomUUID();
    altas.set(id, alias);
    listaAlumnos.append(casilla('alumno', id, alias, true));
    campoAlias.value = '';
    campoAlias.focus();
    aviso(`Se añadió a ${alias} a la sesión.`);
  }

  function crearPlan(event) {
    event.preventDefault();
    if (ocupado) return;
    if (campoAlias.value.trim()) anadirDeportista();
    const campos = new FormData(config);
    const alumnos = campos.getAll('alumno');
    const nombre = campos.get('nombre').trim();
    if (!nombre) {
      aviso('Escribe un nombre para la sesión.');
      return;
    }
    const guardarBorrador = event.submitter?.id === 'plan-guardar-borrador';
    if (!guardarBorrador && (!alumnos.length || !estaciones.childElementCount)) {
      aviso('Añade al menos un deportista y una estación para generar los turnos.');
      return;
    }
    const { id_sesion, revision } = plan.sesion;
    const participantes = new Map(plan.participacion.map((p) => [p.id_deportista, p]));
    const estacion = Array.from(estaciones.children, (bloque, indice) => {
      const campo = (name) => bloque.querySelector(`[name="${name}"]`).value;
      return {
        id_estacion: bloque.dataset.idEstacion, id_sesion, orden: indice + 1, id_protocolo: campo('protocolo'),
        nombre: campo('nombre_estacion').trim(), material: campo('material').trim(),
        puestos_operativos: Number(campo('puestos')), minutos_por_deportista: Number(campo('duracion')),
        descanso_minimo: Number(campo('descanso')),
      };
    });
    if (estacion.some((e) => !e.nombre || !e.material)) {
      aviso('Escribe el nombre y el material de cada estación.');
      return;
    }
    const nuevo = {
      sesion: {
        id_sesion, nombre, fecha_inicio: new Date(campos.get('fecha')).toISOString(),
        minutos_disponibles: Number(campos.get('minutos')), evaluadores_disponibles: Number(campos.get('evaluadores')),
        estado: 'borrador', revision,
      },
      participacion: alumnos.map((id_deportista) => participantes.get(id_deportista) ?? ({
        id_participacion: crypto.randomUUID(), id_sesion, id_deportista, estado_asistencia: 'presente',
        ...(altas.has(id_deportista) ? { alias: altas.get(id_deportista) } : {}),
      })),
      estacion, turno: [],
    };
    if (guardarBorrador) {
      plan = nuevo;
      operar(async (acceso) => {
        plan = await guardarPlanSupabase(nuevo, acceso);
        aviso('Borrador guardado. Puedes retomarlo desde Sesiones guardadas.');
      });
      return;
    }
    nuevo.turno = repartirTurnos(nuevo);
    abrirPlan(nuevo, false, true);
  }

  function abrirPlan(nuevo, simulado = false, sinGuardar = !nuevo?.sesion?.revision) {
    if (!nuevo?.sesion) {
      aviso('La sesión seleccionada ya no está disponible.');
      return;
    }
    if (nuevo.sesion.estado === 'borrador' && !nuevo.turno.length) {
      abrirConfiguracion(nuevo);
      return;
    }
    plan = nuevo;
    ejemplo = simulado;
    simulada = false;
    cambiado = sinGuardar;
    minuto = minutoDeAvance(plan.turno);
    config.hidden = true;
    $('plan-activo').hidden = false;
    $('plan-filtro').value = 'todos';
    $('plan-control').open = false;
    aviso('');
    pintarPlan();
    $('plan-titulo-activo').focus();
  }

  function aliasDe(p) {
    return p.alias || datos().deportista.find((d) => d.id_deportista === p.id_deportista)?.alias || 'Deportista';
  }

  function pintarPlan() {
    const { sesion, participacion, estacion, turno } = plan;
    const f = formularioReajuste.elements;
    f.minuto.min = minutoDeAvance(turno);
    f.minuto.value = minuto;
    f.minutos.value = sesion.minutos_disponibles;
    f.evaluadores.value = sesion.evaluadores_disponibles;
    $('plan-titulo-activo').textContent = sesion.nombre;
    $('plan-contexto').textContent = (ejemplo ? 'Simulación · Datos ficticios' : fecha.format(new Date(sesion.fecha_inicio))) +
      ` · ${participacion.filter((p) => p.estado_asistencia === 'presente').length} presentes · Minuto ${minuto} de ${sesion.minutos_disponibles}`;
    $('plan-averia').hidden = !ejemplo || simulada;
    const totales = resumirTurnos(turno);
    $('plan-totales').replaceChildren(...Object.entries(etiquetas).map(([estado, nombre]) => {
      const caja = document.createElement('div');
      caja.className = 'panel';
      caja.dataset.estado = estado;
      const cifra = document.createElement('strong');
      cifra.textContent = totales[estado];
      caja.append(cifra, nombre);
      return caja;
    }));
    $('plan-pendientes').hidden = !totales.pendiente;
    $('plan-pendientes').textContent = totales.pendiente === 1
      ? 'Queda 1 turno pendiente. El filtro Pendientes indica qué prueba y para quién.'
      : `Quedan ${totales.pendiente} turnos pendientes. El filtro Pendientes indica qué pruebas y para quién.`;
    $('plan-puestos').replaceChildren(...estacion.map((e) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      Object.assign(input, {
        type: 'number', name: e.id_estacion, min: 0, max: 120, value: e.puestos_operativos, required: true,
      });
      label.append(e.nombre, input);
      return label;
    }));
    $('plan-asistencia').replaceChildren(...participacion.map((p) =>
      casilla('presente', p.id_participacion, aliasDe(p), p.estado_asistencia === 'presente')));
    actualizarAcceso();
    pintarTurnos();
  }

  function pintarTurnos() {
    if (!plan) return;
    const { turno, sesion, participacion, estacion } = plan;
    const personas = new Map(participacion.map((p) => [p.id_participacion, p]));
    const estacionesPorId = new Map(estacion.map((e) => [e.id_estacion, e]));
    const filtro = $('plan-filtro').value;
    const inicio = Date.parse(sesion.fecha_inicio);
    const filas = turno.filter((t) => filtro === 'todos' || t.estado === filtro).sort((a, b) =>
      prioridad.indexOf(a.estado) - prioridad.indexOf(b.estado) ||
      (a.inicio_previsto ?? Infinity) - (b.inicio_previsto ?? Infinity) ||
      aliasDe(personas.get(a.id_participacion)).localeCompare(aliasDe(personas.get(b.id_participacion)), 'es', { numeric: true }));
    cuerpo.replaceChildren();
    if (!filas.length) {
      const td = cuerpo.insertRow().insertCell();
      td.colSpan = 5;
      td.textContent = 'No hay turnos con este estado.';
    }
    for (const t of filas) {
      const tr = cuerpo.insertRow();
      tr.dataset.estado = t.estado;
      tr.insertCell().textContent = aliasDe(personas.get(t.id_participacion));
      tr.insertCell().textContent = estacionesPorId.get(t.id_estacion).nombre;
      tr.insertCell().textContent = t.inicio_previsto === null ? '—' :
        (ejemplo ? `Min ${t.inicio_previsto}–${t.fin_previsto}` : hora.format(inicio + t.inicio_previsto * 60000)) +
          ` · Puesto ${t.numero_puesto}`;
      tr.insertCell().textContent = etiquetas[t.estado];
      const celda = tr.insertCell();
      if (t.estado === 'en_curso' || (t.estado === 'previsto' && t.inicio_previsto === minuto)) {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'secondary';
        boton.textContent = t.estado === 'previsto' ? 'Iniciar' :
          ejemplo || !conectado() ? 'Marcar terminado' : 'Registrar resultado';
        boton.setAttribute('aria-label', boton.textContent + ' · ' + aliasDe(personas.get(t.id_participacion)));
        boton.disabled = ocupado;
        boton.addEventListener('click', () => actuarTurno(t));
        celda.append(boton);
      } else {
        celda.textContent = '—';
      }
    }
  }

  function recalcular(event) {
    event.preventDefault();
    if (ocupado) return;
    const f = new FormData(formularioReajuste);
    const ahora = Number(f.get('minuto'));
    const duracion = Number(f.get('minutos'));
    if (ahora > duracion || ahora < minutoDeAvance(plan.turno)) {
      aviso('El minuto actual tiene que estar dentro de la sesión y respetar los turnos que ya empezaron.');
      return;
    }
    minuto = ahora;
    const presentes = new Set(f.getAll('presente'));
    plan = {
      ...plan,
      sesion: { ...plan.sesion, minutos_disponibles: duracion, evaluadores_disponibles: Number(f.get('evaluadores')) },
      estacion: plan.estacion.map((e) => ({ ...e, puestos_operativos: Number(f.get(e.id_estacion)) })),
      participacion: plan.participacion.map((p) => ({
        ...p, estado_asistencia: presentes.has(p.id_participacion) ? 'presente' : 'ausente',
      })),
    };
    actualizarTurnos();
    if (ejemplo) {
      simulada = true;
      $('plan-averia').hidden = true;
    }
    aviso('Turnos pendientes reajustados.');
  }

  function actualizarTurnos() {
    plan.turno = repartirTurnos(plan, minuto);
    cambiado = true;
    pintarPlan();
  }

  async function operar(accion) {
    if (ocupado || !conectado()) return;
    if (!token()) {
      acceder();
      return;
    }
    ocupado = true;
    actualizarAcceso();
    try {
      await accion(token());
    } catch (error) {
      aviso(error.code === '40001' ? 'La sesión cambió en otra ventana. Vuelve a abrir la versión guardada.' :
        error.code === 'PGRST202' ? 'El proyecto todavía no tiene las tablas del planificador.' :
          'Supabase no confirmó el cambio. Comprueba la sesión guardada antes de reintentar.');
    } finally {
      ocupado = false;
      actualizarAcceso();
      pintarTurnos();
    }
  }

  async function persistir(acceso) {
    if (cambiado) {
      plan = await guardarPlanSupabase(plan, acceso);
      cambiado = false;
      pintarPlan();
    }
  }

  function actuarTurno(turno) {
    if (ocupado) return;
    if (turno.estado === 'previsto' || ejemplo || !conectado()) {
      turno.estado = turno.estado === 'en_curso' ? 'terminado' : 'en_curso';
      plan.sesion.estado = 'en_curso';
      minuto = Math.max(minuto, minutoDeAvance(plan.turno));
      if (ejemplo) simulada = true;
      actualizarTurnos();
      return;
    }
    operar(async (acceso) => {
      await persistir(acceso);
      abrirResultado(plan, turno, (guardado) => {
        plan = guardado;
        minuto = Math.max(minuto, minutoDeAvance(plan.turno));
        cambiado = false;
        pintarPlan();
        aviso('Resultado guardado en el turno y en el historial.');
      });
    });
  }

  $('ver-resultados').addEventListener('click', () => mostrarVista(false));
  $('ver-planificador').addEventListener('click', () => mostrarVista(true));
  $('plan-nuevo').addEventListener('click', () => {
    if (!ocupado) abrirConfiguracion();
  });
  $('plan-anadir-estacion').addEventListener('click', () => bloqueEstacion());
  $('plan-anadir-deportista').addEventListener('click', anadirDeportista);
  campoAlias.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    anadirDeportista();
  });
  config.addEventListener('submit', crearPlan);
  formularioReajuste.addEventListener('submit', recalcular);
  $('plan-filtro').addEventListener('change', pintarTurnos);
  $('plan-ejemplo').addEventListener('click', () => {
    if (!ocupado) abrirPlan(crearEjemplo('aula-pro-flex-v1'), true);
  });
  $('plan-averia').addEventListener('click', () => {
    plan = simularAveria(plan);
    minuto = 15;
    simulada = true;
    pintarPlan();
    aviso('Un puesto ha dejado de funcionar. Los turnos terminados siguen guardados en la simulación.');
  });
  $('plan-guardar').addEventListener('click', () => operar(async (acceso) => {
    await persistir(acceso);
    aviso('Sesión guardada en Supabase.');
  }));
  $('plan-cargar-lista').addEventListener('click', () => operar(async (acceso) => {
    const lista = await leerPlanSupabase(null, acceso);
    $('plan-lista').replaceChildren(...lista.map((s) => new Option(s.nombre + ' · ' + fecha.format(new Date(s.fecha_inicio)), s.id_sesion)));
    $('plan-lista-campo').hidden = !lista.length;
    $('plan-abrir').hidden = !lista.length;
    aviso(lista.length ? '' : 'Todavía no hay sesiones guardadas.');
  }));
  $('plan-abrir').addEventListener('click', () => operar(async (acceso) => {
    abrirPlan(await leerPlanSupabase($('plan-lista').value, acceso));
  }));

  return { actualizarAcceso };
}
