export const lados = {
  no_aplica: 'No aplica',
  izquierdo: 'Izquierdo',
  derecho: 'Derecho',
};

export function comparar(evaluaciones, mediciones, serie, sentido) {
  const intentos = new Map();
  for (const medicion of mediciones) {
    if (medicion.id_metrica !== serie.metrica || medicion.lado !== serie.lado || !Number.isFinite(medicion.valor)) continue;
    if (!intentos.has(medicion.id_evaluacion)) intentos.set(medicion.id_evaluacion, []);
    intentos.get(medicion.id_evaluacion).push(medicion);
  }

  const filas = evaluaciones
    .filter((e) => e.id_deportista === serie.deportista && e.id_protocolo === serie.protocolo &&
      e.estado === 'completada' && Number.isFinite(Date.parse(e.fecha_realizacion)) && intentos.has(e.id_evaluacion))
    .sort((a, b) => Date.parse(b.fecha_realizacion) - Date.parse(a.fecha_realizacion) ||
      Date.parse(b.fecha_creacion) - Date.parse(a.fecha_creacion) || b.id_evaluacion.localeCompare(a.id_evaluacion))
    .map((evaluacion) => {
      const lista = intentos.get(evaluacion.id_evaluacion).sort((a, b) => a.numero_intento - b.numero_intento);
      const valores = lista.map((i) => i.valor);
      const mejor = sentido === 'mayor' ? Math.max(...valores) : sentido === 'menor' ? Math.min(...valores) : null;
      return { evaluacion, valores, mejor };
    });

  const [ultima, anterior] = filas;
  if (!anterior || ultima.mejor === null) return { filas, ultima, anterior, diferencia: null, tendencia: null };

  const diferencia = Number((ultima.mejor - anterior.mejor).toFixed(6));
  const favorable = sentido === 'mayor' ? diferencia > 0 : diferencia < 0;
  return { filas, ultima, anterior, diferencia, tendencia: diferencia === 0 ? 'igual' : favorable ? 'mejora' : 'retroceso' };
}
