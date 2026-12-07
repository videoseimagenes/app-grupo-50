const fecha = (dia) => `${dia}T12:00:00.000Z`;
const pruebas = [
  ['aula-test-flexibilidad', 'Sit and reach', 'Flexibilidad'],
  ['aula-test-sprint', 'Sprint de 20 m', 'Velocidad'],
];
const protocolos = [
  ['aula-pro-flex-v1', pruebas[0][0], '1.0', 'Siéntate con las piernas extendidas. Mide en centímetros hasta dónde alcanzas. Usa la línea de los pies como cero.'],
  ['aula-pro-flex-v2', pruebas[0][0], '2.0', 'Tras un calentamiento, siéntate con las piernas extendidas. Toma la lectura después de mantener la posición dos segundos.'],
  ['aula-pro-sprint-v1', pruebas[1][0], '1.0', 'Corre 20 metros desde parado. Cronometra cada intento desde la salida hasta cruzar la meta.'],
];
const metricas = [
  ['aula-met-flex-v1', protocolos[0][0], 'Distancia alcanzada', 'cm', 'mayor'],
  ['aula-met-flex-v2', protocolos[1][0], 'Distancia alcanzada', 'cm', 'mayor'],
  ['aula-met-sprint-v1', protocolos[2][0], 'Tiempo', 's', 'menor'],
];
const evaluaciones = [
  ['aula-eva-flex-a', 'aula-dep-leo', 0, '2026-11-18', [-3, -2]],
  ['aula-eva-flex-b', 'aula-dep-leo', 0, '2026-11-25', [-2, -1]],
  ['aula-eva-flex-c', 'aula-dep-leo', 0, '2026-12-02', [0, 1]],
  ['aula-eva-flex-d', 'aula-dep-leo', 1, '2026-12-05', [1, 2]],
  ['aula-eva-sprint-a', 'aula-dep-leo', 2, '2026-11-24', [4.1, 4.02]],
  ['aula-eva-sprint-b', 'aula-dep-leo', 2, '2026-12-01', [3.95, 3.92]],
  ['aula-eva-ines-a', 'aula-dep-ines', 0, '2026-12-02', [2, 3]],
];

export const datosDemo = {
  deportista: [['aula-dep-leo', 'Leo'], ['aula-dep-ines', 'Inés']].map(([id_deportista, alias]) => ({
    id_deportista, alias, fecha_alta: fecha('2026-11-17'), activo: true,
  })),
  test: pruebas.map(([id_test, nombre, capacidad_principal]) => ({
    id_test, nombre, capacidad_principal, admite_registro: true,
  })),
  protocolo: protocolos.map(([id_protocolo, id_test, version, instrucciones]) => ({
    id_protocolo, id_test, version, instrucciones, referencia_fuente: 'Protocolo de ejemplo del grupo 50', estado: 'vigente',
  })),
  metrica: metricas.map(([id_metrica, id_protocolo, nombre, unidad, sentido_mejora]) => ({
    id_metrica, id_protocolo, nombre, unidad, sentido_mejora, tipo_valor: 'decimal', obligatoria: true,
  })),
  evaluacion: evaluaciones.map(([id_evaluacion, id_deportista, serie, dia]) => ({
    id_evaluacion, id_deportista, id_protocolo: protocolos[serie][0],
    fecha_creacion: fecha(dia), fecha_realizacion: fecha(dia), estado: 'completada',
  })),
  medicion: evaluaciones.flatMap(([id_evaluacion, , serie, , valores]) => valores.map((valor, index) => ({
    id_medicion: `${id_evaluacion}-m${index + 1}`, id_evaluacion, id_metrica: metricas[serie][0],
    valor, numero_intento: index + 1, lado: 'no_aplica', origen: 'manual',
  }))),
};
