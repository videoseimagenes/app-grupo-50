export function turnoFijado(turno) {
  return turno.estado === 'terminado' || turno.estado === 'en_curso';
}

export function minutoDeAvance(turnos) {
  return turnos.reduce((ultimo, turno) => Math.max(ultimo,
    turno.estado === 'terminado' ? turno.fin_previsto :
      turno.estado === 'en_curso' ? turno.inicio_previsto : 0), 0);
}

function colocar(puestos, evaluadores, limite, inicio, duracion) {
  const fin = inicio + duracion;
  for (let minuto = inicio; minuto < fin; minuto += 1) {
    if (evaluadores[minuto] >= limite) return -1;
  }
  return puestos.findIndex((puesto) => puesto.subarray(inicio, fin).every((ocupado) => !ocupado));
}

export function repartirTurnos(plan, minutoActual = 0, crearId = () => crypto.randomUUID()) {
  const { sesion, participacion, estacion, turno: anteriores = [] } = plan;
  const finSesion = sesion.minutos_disponibles;
  const inicio = Math.max(minutoActual, minutoDeAvance(anteriores));
  const orden = [...estacion].sort((a, b) => a.orden - b.orden);
  const porEstacion = new Map(orden.map((e) => [e.id_estacion, e]));
  const turnosAnteriores = new Map(anteriores.map((t) => [t.id_participacion + '/' + t.id_estacion, t]));
  const evaluadoresOcupados = new Uint16Array(finSesion);
  const ocupacion = new Map(estacion.map((e) => [
    e.id_estacion, Array.from({ length: e.puestos_operativos }, () => new Uint8Array(finSesion)),
  ]));

  function reservar(turno, desde, hasta) {
    const puesto = ocupacion.get(turno.id_estacion)?.[turno.numero_puesto - 1];
    for (let minuto = Math.max(inicio, desde); minuto < Math.min(hasta, finSesion); minuto += 1) {
      evaluadoresOcupados[minuto] += 1;
      if (puesto) puesto[minuto] = 1;
    }
  }

  const alumnos = participacion.map((alumno) => {
    let finAnterior = null;
    const pendientes = [];
    const turnos = orden.map(({ id_estacion }) => {
      const id_participacion = alumno.id_participacion;
      const anterior = turnosAnteriores.get(id_participacion + '/' + id_estacion);
      if (anterior && turnoFijado(anterior)) {
        // Si hay retraso, un puesto ocupado al llegar al minuto actual sigue reservado.
        const fin = anterior.estado === 'en_curso' ? Math.max(inicio + 1, anterior.fin_previsto) : anterior.fin_previsto;
        if (anterior.estado === 'en_curso') reservar(anterior, anterior.inicio_previsto, fin);
        finAnterior = Math.max(finAnterior ?? 0, fin);
        return anterior;
      }
      const turno = {
        id_turno: anterior?.id_turno ?? crearId(), id_participacion, id_estacion,
        inicio_previsto: null, fin_previsto: null, numero_puesto: null,
        estado: alumno.estado_asistencia === 'ausente' ? 'ausente' : 'pendiente',
      };
      if (turno.estado === 'pendiente') pendientes.push(turno);
      return turno;
    });
    return { finAnterior, pendientes, turnos, siguiente: 0 };
  });

  for (let minuto = inicio; minuto < finSesion; minuto += 1) {
    for (const alumno of alumnos) {
      if (evaluadoresOcupados[minuto] >= sesion.evaluadores_disponibles) break;
      const turno = alumno.pendientes[alumno.siguiente];
      if (!turno) continue;
      const e = porEstacion.get(turno.id_estacion);
      const fin = minuto + e.minutos_por_deportista;
      if (fin > finSesion || (alumno.finAnterior !== null && minuto < alumno.finAnterior + e.descanso_minimo)) continue;

      const puesto = colocar(ocupacion.get(e.id_estacion), evaluadoresOcupados,
        sesion.evaluadores_disponibles, minuto, e.minutos_por_deportista);
      if (puesto < 0) continue;
      Object.assign(turno, {
        inicio_previsto: minuto, fin_previsto: fin, numero_puesto: puesto + 1, estado: 'previsto',
      });
      reservar(turno, minuto, fin);
      alumno.finAnterior = fin;
      alumno.siguiente += 1;
    }
  }
  return alumnos.flatMap((alumno) => alumno.turnos);
}

export function resumirTurnos(turnos) {
  const totales = { terminado: 0, en_curso: 0, previsto: 0, pendiente: 0, ausente: 0 };
  for (const turno of turnos) totales[turno.estado] += 1;
  return totales;
}

export function crearEjemplo(protocolo) {
  const id_sesion = crypto.randomUUID();
  const plan = {
    sesion: {
      id_sesion, nombre: 'Clase de flexibilidad', fecha_inicio: new Date().toISOString(),
      minutos_disponibles: 50, evaluadores_disponibles: 2, estado: 'borrador', revision: 0,
    },
    participacion: Array.from({ length: 24 }, (_, indice) => ({
      id_sesion, id_participacion: crypto.randomUUID(), id_deportista: 'simulado-' + (indice + 1),
      alias: 'Alumno ' + String(indice + 1).padStart(2, '0'), estado_asistencia: 'presente',
    })),
    estacion: [{
      id_sesion, id_estacion: crypto.randomUUID(), id_protocolo: protocolo,
      nombre: 'Flexibilidad', material: 'Cajón de flexibilidad',
      puestos_operativos: 2, minutos_por_deportista: 3, orden: 1, descanso_minimo: 0,
    }],
    turno: [],
  };
  return { ...plan, turno: repartirTurnos(plan) };
}

export function simularAveria(plan) {
  const minuto = 15;
  const reajuste = {
    ...plan,
    sesion: { ...plan.sesion, estado: 'en_curso' },
    estacion: plan.estacion.map((e) => ({ ...e, puestos_operativos: 1 })),
    turno: plan.turno.map((t) => t.estado === 'previsto' && t.fin_previsto <= minuto ? { ...t, estado: 'terminado' } : t),
  };
  return { ...reajuste, turno: repartirTurnos(reajuste, minuto) };
}
