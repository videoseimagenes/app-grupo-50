-- Guarda deportistas del planificador con el alias del aula.
BEGIN;

CREATE POLICY equipo_lectura_deportistas ON public.deportista FOR SELECT TO authenticated
  USING ((SELECT nexo_aula.es_editor_plan()) AND id_deportista ~ '^aula-dep-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

CREATE OR REPLACE FUNCTION public.nexo_aula_plan_estado(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = ''
AS $fn$
BEGIN
  IF NOT nexo_aula.es_editor_plan() THEN
    RAISE EXCEPTION 'Falta permiso de edición para el aula.' USING ERRCODE = '42501';
  END IF;
  IF p_id IS NULL THEN
    RETURN (SELECT coalesce(jsonb_agg(to_jsonb(s) ORDER BY s.fecha_inicio DESC), '[]'::jsonb)
            FROM public.sesion s);
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'sesion', to_jsonb(s),
      'participacion', (SELECT coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('alias', d.alias) ORDER BY p.id_deportista), '[]'::jsonb)
        FROM public.participacion p JOIN public.deportista d USING (id_deportista)
        WHERE p.id_sesion = s.id_sesion),
      'estacion', (SELECT coalesce(jsonb_agg(to_jsonb(e) ORDER BY e.orden), '[]'::jsonb)
        FROM public.estacion e WHERE e.id_sesion = s.id_sesion),
      'turno', (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.inicio_previsto, t.id_turno), '[]'::jsonb)
        FROM public.turno t JOIN public.participacion p USING (id_participacion)
        WHERE p.id_sesion = s.id_sesion),
      'turno_evaluacion', (SELECT coalesce(jsonb_agg(to_jsonb(v)), '[]'::jsonb)
        FROM public.turno_evaluacion v JOIN public.turno t USING (id_turno)
        JOIN public.participacion p USING (id_participacion) WHERE p.id_sesion = s.id_sesion)
    ) FROM public.sesion s WHERE s.id_sesion = p_id
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION nexo_aula.guardar_plan(p_plan jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  cabecera public.sesion;
  anterior public.sesion;
  personas integer;
  estaciones integer;
  turnos integer;
  editar_preparacion boolean := false;
  guardados integer;
BEGIN
  IF NOT nexo_aula.es_editor_plan() THEN
    RAISE EXCEPTION 'Falta permiso de edición para el aula.' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_plan->'sesion') IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_plan->'participacion') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_plan->'estacion') IS DISTINCT FROM 'array'
     OR jsonb_typeof(p_plan->'turno') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Faltan datos de la sesión.' USING ERRCODE = '22023';
  END IF;

  cabecera := jsonb_populate_record(NULL::public.sesion, p_plan->'sesion');
  personas := jsonb_array_length(p_plan->'participacion');
  estaciones := jsonb_array_length(p_plan->'estacion');
  turnos := jsonb_array_length(p_plan->'turno');
  IF NOT (cabecera.estado = 'borrador' AND turnos = 0)
     AND (personas = 0 OR estaciones = 0 OR turnos <> personas::bigint * estaciones) THEN
    RAISE EXCEPTION 'La sesión debe incluir los turnos de cada deportista en sus estaciones.' USING ERRCODE = '22023';
  END IF;
  SELECT s.* INTO anterior FROM public.sesion s WHERE s.id_sesion = cabecera.id_sesion FOR UPDATE;
  IF FOUND THEN
    IF anterior.revision IS DISTINCT FROM cabecera.revision THEN
      RAISE EXCEPTION 'La sesión cambió. Vuelve a abrir la versión guardada.' USING ERRCODE = '40001';
    END IF;
    editar_preparacion := anterior.estado = 'borrador' AND NOT EXISTS (
      SELECT 1 FROM public.turno t JOIN public.participacion p USING (id_participacion)
      WHERE p.id_sesion = anterior.id_sesion
    );
    IF (turnos = 0 AND NOT editar_preparacion)
       OR (anterior.estado = 'en_curso' AND cabecera.estado = 'borrador') THEN
      RAISE EXCEPTION 'Una sesión con turnos guardados necesita conservar su horario.' USING ERRCODE = '23514';
    END IF;
    UPDATE public.sesion SET nombre = cabecera.nombre, fecha_inicio = cabecera.fecha_inicio,
      minutos_disponibles = cabecera.minutos_disponibles, evaluadores_disponibles = cabecera.evaluadores_disponibles,
      estado = cabecera.estado, revision = anterior.revision + 1
      WHERE id_sesion = cabecera.id_sesion;
  ELSE
    IF cabecera.revision IS DISTINCT FROM 0 THEN
      RAISE EXCEPTION 'La sesión guardada ya no está disponible.' USING ERRCODE = '40001';
    END IF;
    INSERT INTO public.sesion VALUES (cabecera.id_sesion, cabecera.nombre, cabecera.fecha_inicio,
      cabecera.minutos_disponibles, cabecera.evaluadores_disponibles, cabecera.estado, 1)
      ON CONFLICT (id_sesion) DO NOTHING;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'La sesión se guardó en otra ventana.' USING ERRCODE = '40001';
    END IF;
  END IF;

  -- En la preparación todavía se pueden corregir las listas desde el formulario.
  IF editar_preparacion THEN
    DELETE FROM public.participacion p WHERE p.id_sesion = cabecera.id_sesion
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_populate_recordset(NULL::public.participacion, p_plan->'participacion') nueva
        WHERE nueva.id_participacion = p.id_participacion
      );
    DELETE FROM public.estacion e WHERE e.id_sesion = cabecera.id_sesion
      AND NOT EXISTS (
        SELECT 1 FROM jsonb_populate_recordset(NULL::public.estacion, p_plan->'estacion') nueva
        WHERE nueva.id_estacion = e.id_estacion
      );
  END IF;

  -- El deportista y su participación se guardan en la misma transacción.
  INSERT INTO public.deportista (id_deportista, alias, fecha_alta, activo)
  SELECT entrada.id_deportista, btrim(entrada.alias), now(), true
  FROM jsonb_to_recordset(p_plan->'participacion') AS entrada(id_deportista text, alias text)
  WHERE entrada.id_deportista ~ '^aula-dep-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    AND char_length(btrim(entrada.alias)) BETWEEN 1 AND 160
  ORDER BY entrada.id_deportista
  ON CONFLICT (id_deportista) DO NOTHING;

  INSERT INTO public.participacion (id_participacion, estado_asistencia, id_sesion, id_deportista)
  SELECT p.id_participacion, p.estado_asistencia, p.id_sesion, p.id_deportista
  FROM jsonb_populate_recordset(NULL::public.participacion, p_plan->'participacion') p
  JOIN public.deportista d USING (id_deportista)
  WHERE p.id_sesion = cabecera.id_sesion AND d.activo
    AND (p.id_deportista IN ('aula-dep-leo', 'aula-dep-ines') OR p.id_deportista ~ '^aula-dep-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')
  ON CONFLICT (id_participacion) DO UPDATE SET estado_asistencia = EXCLUDED.estado_asistencia
    WHERE participacion.id_sesion = EXCLUDED.id_sesion AND participacion.id_deportista = EXCLUDED.id_deportista;
  GET DIAGNOSTICS guardados = ROW_COUNT;
  IF guardados <> personas OR personas <> (SELECT count(*) FROM public.participacion WHERE id_sesion = cabecera.id_sesion) THEN
    RAISE EXCEPTION 'Revisa la lista de deportistas de esta sesión.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.estacion (id_estacion, nombre, material, puestos_operativos, minutos_por_deportista,
    orden, descanso_minimo, id_sesion, id_protocolo)
  SELECT e.id_estacion, e.nombre, e.material, e.puestos_operativos, e.minutos_por_deportista, e.orden,
    e.descanso_minimo, e.id_sesion, e.id_protocolo
  FROM jsonb_populate_recordset(NULL::public.estacion, p_plan->'estacion') e
  JOIN public.protocolo p USING (id_protocolo)
  JOIN public.test t USING (id_test)
  WHERE e.id_sesion = cabecera.id_sesion AND p.estado = 'vigente' AND t.admite_registro
    AND e.id_protocolo IN ('aula-pro-flex-v1', 'aula-pro-flex-v2', 'aula-pro-sprint-v1')
  ORDER BY e.orden
  ON CONFLICT (id_estacion) DO UPDATE SET
    id_protocolo = EXCLUDED.id_protocolo, nombre = EXCLUDED.nombre, material = EXCLUDED.material,
    puestos_operativos = EXCLUDED.puestos_operativos, minutos_por_deportista = EXCLUDED.minutos_por_deportista,
    orden = EXCLUDED.orden, descanso_minimo = EXCLUDED.descanso_minimo
    WHERE estacion.id_sesion = EXCLUDED.id_sesion
      AND (editar_preparacion OR
           (estacion.id_protocolo, estacion.nombre, estacion.material,
            estacion.minutos_por_deportista, estacion.orden, estacion.descanso_minimo) =
           (EXCLUDED.id_protocolo, EXCLUDED.nombre, EXCLUDED.material,
            EXCLUDED.minutos_por_deportista, EXCLUDED.orden, EXCLUDED.descanso_minimo));
  GET DIAGNOSTICS guardados = ROW_COUNT;
  IF guardados <> estaciones OR estaciones <> (SELECT count(*) FROM public.estacion WHERE id_sesion = cabecera.id_sesion) THEN
    RAISE EXCEPTION 'Revisa las estaciones y sus protocolos.' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.turno (id_turno, inicio_previsto, fin_previsto, numero_puesto, estado, id_participacion, id_estacion)
  SELECT t.id_turno, t.inicio_previsto, t.fin_previsto, t.numero_puesto, t.estado, t.id_participacion, t.id_estacion
  FROM jsonb_populate_recordset(NULL::public.turno, p_plan->'turno') t
  JOIN public.participacion p USING (id_participacion)
  JOIN public.estacion e USING (id_estacion)
  WHERE p.id_sesion = cabecera.id_sesion AND e.id_sesion = p.id_sesion
    AND (t.estado <> 'terminado' OR EXISTS (
      SELECT 1 FROM public.turno_evaluacion v WHERE v.id_turno = t.id_turno))
  ON CONFLICT (id_turno) DO UPDATE
    SET inicio_previsto = EXCLUDED.inicio_previsto, fin_previsto = EXCLUDED.fin_previsto,
        numero_puesto = EXCLUDED.numero_puesto, estado = EXCLUDED.estado
    WHERE turno.id_participacion = EXCLUDED.id_participacion AND turno.id_estacion = EXCLUDED.id_estacion
      AND (turno.estado NOT IN ('terminado', 'en_curso')
        OR (turno.estado, turno.inicio_previsto, turno.fin_previsto, turno.numero_puesto) =
           (EXCLUDED.estado, EXCLUDED.inicio_previsto, EXCLUDED.fin_previsto, EXCLUDED.numero_puesto));
  GET DIAGNOSTICS guardados = ROW_COUNT;
  IF guardados <> turnos THEN
    RAISE EXCEPTION 'Los turnos deben pertenecer a la sesión y respetar los que ya están en marcha o acabados.'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.turno t
    JOIN public.participacion p USING (id_participacion)
    JOIN public.estacion e USING (id_estacion)
    WHERE p.id_sesion = cabecera.id_sesion
      AND (t.estado = 'previsto' AND (p.estado_asistencia <> 'presente'
          OR t.numero_puesto > e.puestos_operativos OR t.fin_previsto > cabecera.minutos_disponibles)
        OR t.estado IN ('previsto', 'en_curso') AND t.fin_previsto - t.inicio_previsto <> e.minutos_por_deportista)
  ) THEN
    RAISE EXCEPTION 'Algún turno supera los recursos o el tiempo disponible.' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.turno a
    JOIN public.participacion p ON p.id_participacion = a.id_participacion
    JOIN public.turno b ON a.id_turno < b.id_turno
      AND (a.id_participacion = b.id_participacion OR (a.id_estacion, a.numero_puesto) = (b.id_estacion, b.numero_puesto))
    WHERE p.id_sesion = cabecera.id_sesion AND a.estado IN ('previsto', 'en_curso') AND b.estado IN ('previsto', 'en_curso')
      AND a.inicio_previsto < b.fin_previsto AND b.inicio_previsto < a.fin_previsto
  ) THEN
    RAISE EXCEPTION 'Un deportista o un puesto tiene dos turnos a la vez.' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.turno t
    JOIN public.estacion e USING (id_estacion)
    JOIN public.turno previo ON previo.id_participacion = t.id_participacion
    JOIN public.estacion previa ON previa.id_estacion = previo.id_estacion AND previa.orden < e.orden
    WHERE e.id_sesion = cabecera.id_sesion AND t.estado = 'previsto'
      AND (previo.fin_previsto IS NULL OR t.inicio_previsto < previo.fin_previsto + e.descanso_minimo)
  ) THEN
    RAISE EXCEPTION 'Revisa el orden de las pruebas y el tiempo de descanso.' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    WITH marcas AS (
      SELECT t.inicio_previsto AS minuto, 1 AS ocupados, (t.estado = 'previsto')::integer AS previstos
      FROM public.turno t JOIN public.participacion p USING (id_participacion)
      WHERE p.id_sesion = cabecera.id_sesion AND t.estado IN ('previsto', 'en_curso')
      UNION ALL
      SELECT t.fin_previsto, -1, -(t.estado = 'previsto')::integer
      FROM public.turno t JOIN public.participacion p USING (id_participacion)
      WHERE p.id_sesion = cabecera.id_sesion AND t.estado IN ('previsto', 'en_curso')
    ), demanda AS (
      SELECT sum(sum(ocupados)) OVER (ORDER BY minuto) AS ocupados,
             sum(sum(previstos)) OVER (ORDER BY minuto) AS previstos
      FROM marcas GROUP BY minuto
    )
    SELECT 1 FROM demanda WHERE previstos > 0 AND ocupados > cabecera.evaluadores_disponibles
  ) THEN
    RAISE EXCEPTION 'Hay más turnos simultáneos que evaluadores.' USING ERRCODE = '23514';
  END IF;

  RETURN public.nexo_aula_plan_estado(cabecera.id_sesion);
END;
$fn$;

CREATE OR REPLACE FUNCTION nexo_aula.registrar(
  p_id uuid, p_deportista text, p_protocolo text, p_metrica text,
  p_fecha date, p_lado text, p_valores numeric[]
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  identificador text := 'aula-eva-' || p_id::text;
  mediciones jsonb;
BEGIN
  IF auth.uid() IS NULL OR (auth.jwt()->'app_metadata'->'nexo_aula_editor') IS DISTINCT FROM 'true'::jsonb THEN
    RAISE EXCEPTION 'Falta permiso de edición para el aula.' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL OR p_fecha IS NULL OR p_fecha > (now() AT TIME ZONE 'Europe/Madrid')::date
     OR p_deportista IS NULL OR NOT EXISTS (SELECT 1 FROM public.deportista d WHERE d.id_deportista = p_deportista AND d.activo
       AND (d.id_deportista IN ('aula-dep-leo', 'aula-dep-ines') OR d.id_deportista ~ '^aula-dep-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'))
     OR p_protocolo IS NULL OR p_protocolo NOT IN ('aula-pro-flex-v1', 'aula-pro-flex-v2', 'aula-pro-sprint-v1')
     OR p_metrica IS NULL OR p_metrica NOT IN ('aula-met-flex-v1', 'aula-met-flex-v2', 'aula-met-sprint-v1')
     OR p_lado IS NULL OR p_lado NOT IN ('no_aplica', 'izquierdo', 'derecho')
     OR coalesce(cardinality(p_valores), 0) NOT BETWEEN 1 AND 5
     OR EXISTS (SELECT 1 FROM unnest(p_valores) v WHERE v IS NULL OR v NOT BETWEEN -1000000 AND 1000000) THEN
    RAISE EXCEPTION 'Revisa la fecha, la serie y los valores.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.metrica WHERE id_metrica = p_metrica AND id_protocolo = p_protocolo) THEN
    RAISE EXCEPTION 'La métrica debe pertenecer al protocolo elegido.' USING ERRCODE = '23514';
  END IF;

  SELECT jsonb_agg(jsonb_build_object(
    'id_medicion', identificador || '-m' || n, 'id_evaluacion', identificador,
    'id_metrica', p_metrica, 'valor', v, 'numero_intento', n, 'lado', p_lado, 'origen', 'manual'
  ) ORDER BY n) INTO mediciones FROM unnest(p_valores) WITH ORDINALITY AS lista(v, n);

  -- La función del modelo guarda la evaluación y sus intentos juntos. El UUID permite reintentar.
  SET CONSTRAINTS public.ec_integridad_evaluacion, public.ec_integridad_medicion DEFERRED;
  PERFORM public.nexo_ec_mutar('crear_evaluacion', jsonb_build_object(
    'evaluacion', jsonb_build_object('id_evaluacion', identificador, 'id_deportista', p_deportista,
      'id_protocolo', p_protocolo, 'fecha_realizacion', (p_fecha + time '12:00') AT TIME ZONE 'UTC'),
    'mediciones', mediciones, 'completar', true
  ));
  -- Ejecuta las comprobaciones diferidas antes de devolver el control al visitante autenticado.
  SET CONSTRAINTS public.ec_integridad_evaluacion, public.ec_integridad_medicion IMMEDIATE;
  SET CONSTRAINTS public.ec_integridad_evaluacion, public.ec_integridad_medicion DEFERRED;
  IF NOT EXISTS (
    SELECT 1 FROM public.evaluacion e
    WHERE e.id_evaluacion = identificador AND e.id_deportista = p_deportista
      AND e.id_protocolo = p_protocolo AND (e.fecha_realizacion AT TIME ZONE 'UTC')::date = p_fecha
      AND p_valores = ARRAY(SELECT m.valor FROM public.medicion m WHERE m.id_evaluacion = identificador
        AND m.id_metrica = p_metrica AND m.lado = p_lado ORDER BY m.numero_intento)
  ) THEN
    RAISE EXCEPTION 'Ese identificador corresponde a un registro distinto.' USING ERRCODE = '23505';
  END IF;
  RETURN identificador;
END;
$fn$;

COMMIT;
