import { supabase } from './config.mjs';
import { datosDemo } from './datos-demo.mjs';
import { validarEstadoEc } from './ec-contract.mjs';

const localKey = 'nexo-grupo-50-evaluaciones-v1';
const url = supabase.url.replace(/\/$/, '');
export const configurado = /^https:\/\/[a-z\d]+\.supabase\.co$/.test(url) &&
  /^sb_publishable_[\w-]+$/.test(supabase.publishableKey);

export function cargarLocal() {
  try {
    const data = JSON.parse(localStorage.getItem(localKey));
    if (validarEstadoEc(data)) return data;
  } catch {
    // Los ejemplos se pueden consultar cuando el navegador bloquea el almacenamiento.
  }
  return structuredClone(datosDemo);
}

export function guardarLocal(data) {
  localStorage.setItem(localKey, JSON.stringify(data));
  return data;
}

async function post(path, body, token) {
  if (!configurado) throw new Error('Falta configurar el proyecto de Supabase del grupo.');
  const headers = { apikey: supabase.publishableKey, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${url}${path}`, {
    method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const error = new Error('Supabase no pudo completar la operación.');
    error.status = response.status;
    error.code = (await response.json().catch(() => null))?.code;
    throw error;
  }
  return response.json();
}

export async function leerSupabase(token) {
  const data = await post('/rest/v1/rpc/nexo_ec_estado', {}, token);
  if (!validarEstadoEc(data) || !data.deportista.length || !data.test.length) {
    throw new Error('Faltan los datos de aula en Supabase.');
  }
  return data;
}

export async function iniciarSesion(email, password) {
  const { access_token, user } = await post('/auth/v1/token?grant_type=password', { email, password });
  if (!access_token || user?.app_metadata?.nexo_aula_editor !== true) {
    throw new Error('Esta cuenta necesita permiso de edición en la demostración.');
  }
  return access_token;
}

export function registrarSupabase(evaluacion, mediciones, token) {
  return post('/rest/v1/rpc/nexo_aula_registrar', {
    p_id: evaluacion.id_evaluacion.slice('aula-eva-'.length),
    p_deportista: evaluacion.id_deportista,
    p_protocolo: evaluacion.id_protocolo,
    p_metrica: mediciones[0].id_metrica,
    p_fecha: evaluacion.fecha_realizacion.slice(0, 10),
    p_lado: mediciones[0].lado,
    p_valores: mediciones.map(({ valor }) => valor),
  }, token);
}

export function leerPlanSupabase(id, token) {
  return post('/rest/v1/rpc/nexo_aula_plan_estado', { p_id: id }, token);
}

export function guardarPlanSupabase(plan, token) {
  return post('/rest/v1/rpc/nexo_aula_plan_guardar', { p_plan: plan }, token);
}

export function registrarTurnoSupabase(turno, evaluacion, mediciones, token) {
  return post('/rest/v1/rpc/nexo_aula_plan_registrar', {
    p_sesion: turno.id_sesion,
    p_turno: turno.id_turno,
    p_revision: turno.revision,
    p_metrica: mediciones[0].id_metrica,
    p_fecha: evaluacion.fecha_realizacion.slice(0, 10),
    p_lado: mediciones[0].lado,
    p_valores: mediciones.map(({ valor }) => valor),
  }, token);
}
