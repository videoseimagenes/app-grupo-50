import { validarPeticionEc } from './ec-contract.mjs';
import { comparar, lados } from './progreso.mjs';
import { configurado, cargarLocal, guardarLocal, leerSupabase, iniciarSesion, registrarSupabase, registrarTurnoSupabase } from './repositorio.mjs';
import { iniciarVistaPlanificador } from './vista-planificador.mjs';

const $ = (id) => document.getElementById(id);
const controles = Object.fromEntries(['deportista', 'test', 'protocolo', 'metrica', 'lado'].map((id) => [id, $(id)]));
const numero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6 });
const dia = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fechaHoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const maxIntentos = 5;
let datos = cargarLocal();
let datosPublicos = datos;
let remoto = false;
let token = '';
let contexto;
let registroActual;
let guardando = false;
let entrando = false;

function mensaje(id, valor) {
  $(id).textContent = valor;
  $(id).hidden = !valor;
}

function opciones(control, items, preferido) {
  const elegido = control.value || preferido;
  control.replaceChildren(...items.map(([valor, nombre]) => new Option(nombre, valor)));
  if (items.some(([valor]) => valor === elegido)) control.value = elegido;
  if (!items.length) control.add(new Option('Sin opciones', ''));
  control.disabled = items.length <= 1;
}

function actualizar() {
  opciones(controles.deportista, datos.deportista.map((a) => [a.id_deportista, a.alias]), 'aula-dep-leo');
  opciones(controles.test, datos.test.map((t) => [t.id_test, t.nombre]), 'aula-test-flexibilidad');
  const test = datos.test.find((t) => t.id_test === controles.test.value);
  const protocolos = datos.protocolo.filter((p) => p.id_test === test?.id_test);
  opciones(controles.protocolo, protocolos.map((p) => [p.id_protocolo, `Versión ${p.version}${p.estado === 'retirado' ? ' · retirada' : ''}`]));
  const protocolo = protocolos.find((p) => p.id_protocolo === controles.protocolo.value);
  const metricas = datos.metrica.filter((m) => m.id_protocolo === protocolo?.id_protocolo);
  opciones(controles.metrica, metricas.map((m) => [m.id_metrica, `${m.nombre} (${m.unidad})`]));
  opciones(controles.lado, Object.entries(lados));
  const metrica = metricas.find((m) => m.id_metrica === controles.metrica.value);
  const deportista = datos.deportista.find((d) => d.id_deportista === controles.deportista.value);
  const serie = Object.fromEntries(Object.entries(controles).map(([id, control]) => [id, control.value]));
  const resumen = comparar(datos.evaluacion, datos.medicion, serie, metrica?.sentido_mejora);
  const registrable = deportista?.activo && test?.admite_registro && protocolo?.estado === 'vigente' && metrica &&
    metricas.every((m) => !m.obligatoria || m === metrica);

  contexto = { deportista, test, protocolo, metrica, lado: serie.lado };
  $('abrir-registro').disabled = !registrable;
  $('capacidad').textContent = test?.capacidad_principal || '—';
  $('instrucciones').textContent = protocolo?.instrucciones || '—';
  $('referencia').textContent = protocolo?.referencia_fuente || '—';
  $('fuente').textContent = remoto ? 'Supabase · Datos ficticios' : 'Demostración local · Datos ficticios';
  $('recargar').hidden = !remoto;
  $('cuenta').hidden = !remoto;
  $('cuenta').textContent = token ? 'Cerrar sesión' : 'Acceso del equipo';
  vistaPlanificador.actualizarAcceso();

  ponerResumen(resumen, metrica);
}

function ponerResumen({ ultima, anterior, diferencia, tendencia, filas }, metrica) {
  const compara = metrica?.sentido_mejora === 'mayor' || metrica?.sentido_mejora === 'menor';
  const unidad = metrica?.unidad || '';
  const conUnidad = (valor) => `${numero.format(valor)} ${unidad}`.trim();
  const mostrarFecha = (fila) => fila ? dia.format(new Date(fila.evaluacion.fecha_realizacion)) : 'Sin evaluación';
  for (const [id, fila] of [['ultimo', ultima], ['anterior', anterior]]) {
    $(id).textContent = fila && compara ? conUnidad(fila.mejor) : '—';
    $(`detalle-${id}`).textContent = mostrarFecha(fila);
  }

  $('cambio').textContent = diferencia === null ? '—' : `${diferencia > 0 ? '+' : ''}${conUnidad(diferencia)}`;
  $('cambio').closest('.result').dataset.tendencia = tendencia || '';
  const etiquetas = { mejora: 'Mejora respecto a la evaluación anterior', retroceso: 'Resultado menos favorable', igual: 'Sin cambio' };
  $('detalle-cambio').textContent = tendencia ? etiquetas[tendencia] : compara ? 'Hacen falta dos evaluaciones de la misma serie.' : 'Esta métrica se muestra sin comparar.';
  $('criterio').textContent = compara
    ? `Se usa el mejor intento de cada evaluación. ${metrica.sentido_mejora === 'mayor' ? 'Un valor más alto es mejor.' : 'Un valor más bajo es mejor.'}`
    : 'Cada fila reúne los intentos guardados el día de una evaluación.';
  $('cabecera-resultado').textContent = compara ? 'Mejor intento' : 'Resultado';

  const cuerpo = $('filas');
  cuerpo.replaceChildren();
  if (!filas.length) {
    const celda = cuerpo.insertRow().insertCell();
    celda.colSpan = 3;
    celda.textContent = 'Todavía no hay resultados para esta combinación.';
    return;
  }
  for (const fila of filas) {
    const tr = cuerpo.insertRow();
    tr.insertCell().textContent = mostrarFecha(fila);
    tr.insertCell().textContent = fila.valores.map(conUnidad).join(' · ');
    tr.insertCell().textContent = compara ? conUnidad(fila.mejor) : '—';
  }
}

function anadirIntento() {
  const contenedor = $('entradas');
  const paso = contenedor.childElementCount + 1;
  if (paso > maxIntentos) return;
  const label = document.createElement('label');
  label.textContent = `Intento ${paso} (${registroActual.metrica.unidad})`;
  const input = document.createElement('input');
  input.type = 'number';
  input.step = registroActual.metrica.tipo_valor === 'entero' ? '1' : 'any';
  input.name = 'valor';
  input.min = '-1000000';
  input.max = '1000000';
  input.required = true;
  label.append(input);
  contenedor.append(label);
  $('otro-intento').disabled = paso === maxIntentos;
  if (paso > 1) input.focus();
}

function abrirRegistro(serie, turno) {
  if (remoto && !token) {
    $('cuenta').click();
    return;
  }
  const { deportista, test, protocolo, metrica, lado } = serie;
  registroActual = { ...serie, turno, idRegistro: `aula-eva-${turno?.id_turno ?? crypto.randomUUID()}` };
  $('serie-registro').textContent = `${deportista.alias} · ${test.nombre} · Versión ${protocolo.version} · ${metrica.nombre} · ${lados[lado]}`;
  $('fecha').max = fechaHoy.format(new Date());
  $('fecha').value = $('fecha').max;
  $('entradas').replaceChildren();
  mensaje('mensaje-registro', '');
  anadirIntento();
  $('registro').showModal();
}

function abrirResultadoPlanificado(plan, turno, alGuardar) {
  const participacion = plan.participacion.find((p) => p.id_participacion === turno.id_participacion);
  const estacion = plan.estacion.find((e) => e.id_estacion === turno.id_estacion);
  const deportista = datos.deportista.find((d) => d.id_deportista === participacion?.id_deportista)
    ?? (participacion?.alias && { id_deportista: participacion.id_deportista, alias: participacion.alias, activo: true });
  const protocolo = datos.protocolo.find((p) => p.id_protocolo === estacion?.id_protocolo);
  const test = datos.test.find((t) => t.id_test === protocolo?.id_test);
  const metricas = datos.metrica.filter((m) => m.id_protocolo === protocolo?.id_protocolo && m.obligatoria);
  if (!deportista?.activo || !test?.admite_registro || protocolo?.estado !== 'vigente' || metricas.length !== 1) {
    throw new Error('El deportista o el protocolo de este turno ya no está disponible.');
  }
  abrirRegistro({ deportista, test, protocolo, metrica: metricas[0], lado: 'no_aplica' }, {
    id_sesion: plan.sesion.id_sesion, revision: plan.sesion.revision, id_turno: turno.id_turno, alGuardar,
  });
}

async function guardar(event) {
  event.preventDefault();
  if (guardando) return;
  const form = new FormData(event.currentTarget);
  const fecha = form.get('fecha');
  const valores = form.getAll('valor').map(Number);
  const { idRegistro, deportista, protocolo, metrica, lado, turno } = registroActual;
  const evaluacion = {
    id_evaluacion: idRegistro, id_deportista: deportista.id_deportista, id_protocolo: protocolo.id_protocolo,
    fecha_creacion: new Date().toISOString(), fecha_realizacion: `${fecha}T12:00:00Z`, estado: 'completada',
  };
  const mediciones = valores.map((valor, index) => ({
    id_medicion: `${idRegistro}-m${index + 1}`, id_evaluacion: idRegistro, id_metrica: metrica.id_metrica,
    valor, numero_intento: index + 1, lado, origen: 'manual',
  }));
  const peticion = { accion: 'crear_evaluacion', datos: { evaluacion, mediciones, completar: true } };
  if (!validarPeticionEc(peticion) || valores.length > maxIntentos || fecha > $('fecha').max) {
    mensaje('mensaje-registro', 'Revisa la fecha y los resultados de todos los intentos.');
    return;
  }

  guardando = true;
  $('guardar').disabled = true;
  mensaje('mensaje-registro', '');
  try {
    if (turno) turno.alGuardar(await registrarTurnoSupabase(turno, evaluacion, mediciones, token));
    else if (remoto) await registrarSupabase(evaluacion, mediciones, token);
    else {
      const local = cargarLocal();
      datos = guardarLocal({ ...local, evaluacion: [...local.evaluacion, evaluacion], medicion: [...local.medicion, ...mediciones] });
    }
    $('registro').close();
    if (remoto) {
      const recargado = await recargar();
      mensaje('aviso', recargado ? 'Evaluación guardada en Supabase.' : 'Evaluación guardada. Pulsa Actualizar para ver el historial de Supabase.');
    } else {
      actualizar();
      mensaje('aviso', 'Evaluación guardada en este navegador.');
    }
  } catch (error) {
    mensaje('mensaje-registro', error.code === '40001' ? 'La sesión cambió. Vuelve a abrir la sesión guardada.' :
      remoto ? 'Supabase no confirmó el guardado. Reintenta o comprueba el historial.' : 'El navegador no ha permitido guardar la evaluación.');
  } finally {
    guardando = false;
    $('guardar').disabled = false;
  }
}

async function recargar() {
  const acceso = token;
  $('recargar').disabled = true;
  try {
    const estado = await leerSupabase(acceso);
    if (!acceso) datosPublicos = estado;
    if (acceso === token) {
      datos = estado;
      actualizar();
    }
    return true;
  } catch {
    mensaje('aviso', 'No se ha podido actualizar desde Supabase.');
    return false;
  } finally {
    $('recargar').disabled = false;
  }
}

function abrirSesion() {
  if (token) {
    token = '';
    datos = datosPublicos;
    actualizar();
    return;
  }
  mensaje('mensaje-sesion', '');
  $('sesion').showModal();
}

async function entrar(event) {
  event.preventDefault();
  if (entrando) return;
  const form = new FormData(event.currentTarget);
  entrando = true;
  $('entrar').disabled = true;
  try {
    token = await iniciarSesion(form.get('email'), form.get('password'));
    $('sesion').close();
    actualizar();
    await recargar();
    mensaje('aviso', 'Sesión iniciada. Puedes registrar evaluaciones de la demostración.');
  } catch (error) {
    mensaje('mensaje-sesion', error.status === 400 ? 'Revisa el correo y la contraseña de la cuenta del equipo.' : error.message);
  } finally {
    entrando = false;
    $('entrar').disabled = false;
  }
}

const vistaPlanificador = iniciarVistaPlanificador({
  datos: () => datos, conectado: () => remoto, token: () => token,
  acceder: abrirSesion, abrirResultado: abrirResultadoPlanificado,
});

for (const control of Object.values(controles)) control.addEventListener('change', actualizar);
for (const id of ['registro', 'sesion']) {
  const dialogo = $(id);
  const ocupado = () => id === 'registro' ? guardando : entrando;
  dialogo.querySelector('[data-close]').addEventListener('click', () => { if (!ocupado()) dialogo.close(); });
  dialogo.addEventListener('cancel', (event) => { if (ocupado()) event.preventDefault(); });
}
$('sesion').addEventListener('close', () => $('form-sesion').reset());
$('cuenta').addEventListener('click', abrirSesion);
$('form-sesion').addEventListener('submit', entrar);
$('abrir-registro').addEventListener('click', () => abrirRegistro(contexto));
$('otro-intento').addEventListener('click', anadirIntento);
$('form-registro').addEventListener('submit', guardar);
$('recargar').addEventListener('click', async () => { if (await recargar()) mensaje('aviso', ''); });

if (configurado) {
  try {
    datos = datosPublicos = await leerSupabase();
    remoto = true;
  } catch {
    mensaje('aviso', 'Supabase no está disponible. Se muestran los ejemplos de este navegador.');
  }
}
actualizar();
