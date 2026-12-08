import assert from 'node:assert/strict';
import test from 'node:test';
import { crearEjemplo, repartirTurnos, resumirTurnos, simularAveria } from '../assets/planificador.mjs';

const ejemplo = () => crearEjemplo('aula-pro-flex-v1');

test('programa 24 alumnos en 36 minutos y conserva diez resultados tras perder un puesto', () => {
  const inicial = ejemplo();
  assert.equal(resumirTurnos(inicial.turno).previsto, 24);
  assert.equal(Math.max(...inicial.turno.map((t) => t.fin_previsto)), 36);
  const rehecha = simularAveria(inicial);
  assert.deepEqual(resumirTurnos(rehecha.turno), { terminado: 10, en_curso: 0, previsto: 11, pendiente: 3, ausente: 0 });
  assert.deepEqual(rehecha.turno.filter((t) => t.estado === 'terminado'), inicial.turno
    .filter((t) => t.fin_previsto <= 15).map((t) => ({ ...t, estado: 'terminado' })));
  assert.ok(rehecha.turno.filter((t) => t.estado === 'previsto')
    .every((t) => t.numero_puesto === 1 && t.inicio_previsto >= 15 && t.fin_previsto <= 50));
  assert.deepEqual(rehecha.turno.filter((t) => t.estado === 'pendiente').map((t) =>
    rehecha.participacion.find((p) => p.id_participacion === t.id_participacion).alias),
  ['Alumno 22', 'Alumno 23', 'Alumno 24']);
  assert.ok(inicial.turno.every((t) => t.estado === 'previsto'));
});

test('reparte dos pruebas respetando el orden, la pausa y el máximo de evaluadores', () => {
  const plan = ejemplo();
  plan.participacion = plan.participacion.slice(0, 4);
  plan.sesion.evaluadores_disponibles = 1;
  const segunda = {
    ...plan.estacion[0], id_estacion: 'velocidad', id_protocolo: 'aula-pro-sprint-v1',
    orden: 2, descanso_minimo: 2, puestos_operativos: 1, minutos_por_deportista: 2,
  };
  plan.estacion.push(segunda);
  const turnos = repartirTurnos(plan);
  assert.equal(resumirTurnos(turnos).previsto, 8);
  for (const p of plan.participacion) {
    const [primero, despues] = turnos.filter((t) => t.id_participacion === p.id_participacion);
    assert.ok(despues.inicio_previsto >= primero.fin_previsto + 2);
  }
  for (let minuto = 0; minuto < plan.sesion.minutos_disponibles; minuto += 1) {
    assert.ok(turnos.filter((t) => t.inicio_previsto <= minuto && minuto < t.fin_previsto).length <= 1);
  }
});

test('conserva los turnos en marcha y vuelve a citar a quien recupera la asistencia', () => {
  const plan = ejemplo();
  const enMarcha = { ...plan.turno[0], estado: 'en_curso' };
  plan.turno[0] = enMarcha;
  plan.participacion[1].estado_asistencia = 'ausente';
  plan.sesion.evaluadores_disponibles = 1;
  const reajuste = repartirTurnos(plan, 3);
  assert.deepEqual(reajuste[0], enMarcha);
  assert.equal(reajuste[1].estado, 'ausente');
  assert.equal(reajuste[1].inicio_previsto, null);
  assert.ok(reajuste.filter((t) => t.estado === 'previsto').every((t) => t.inicio_previsto >= 4));
  plan.participacion[1].estado_asistencia = 'presente';
  plan.turno = reajuste;
  const vuelta = repartirTurnos(plan, 4);
  assert.equal(vuelta[1].id_turno, reajuste[1].id_turno);
  assert.equal(vuelta[1].estado, 'previsto');
});
