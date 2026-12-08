-- Ampliación del proyecto de aula. Requiere 003_aula.sql.
-- Los minutos de los turnos se cuentan desde la hora de inicio de la sesión.
BEGIN;

CREATE TABLE public.sesion (
  id_sesion uuid PRIMARY KEY,
  nombre text NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 80),
  fecha_inicio timestamptz NOT NULL,
  minutos_disponibles integer NOT NULL CHECK (minutos_disponibles BETWEEN 1 AND 1440),
  evaluadores_disponibles integer NOT NULL CHECK (evaluadores_disponibles BETWEEN 0 AND 120),
  estado text NOT NULL CHECK (estado IN ('borrador', 'en_curso')),
  revision integer NOT NULL CHECK (revision > 0)
);

CREATE TABLE public.participacion (
  id_participacion uuid PRIMARY KEY,
  estado_asistencia text NOT NULL CHECK (estado_asistencia IN ('presente', 'ausente')),
  id_sesion uuid NOT NULL REFERENCES public.sesion ON DELETE RESTRICT,
  id_deportista text NOT NULL REFERENCES public.deportista ON DELETE RESTRICT,
  UNIQUE (id_sesion, id_deportista)
);

CREATE TABLE public.estacion (
  id_estacion uuid PRIMARY KEY,
  nombre text NOT NULL CHECK (char_length(btrim(nombre)) BETWEEN 1 AND 80),
  material text NOT NULL CHECK (char_length(btrim(material)) BETWEEN 1 AND 120),
  puestos_operativos integer NOT NULL CHECK (puestos_operativos BETWEEN 0 AND 120),
  minutos_por_deportista integer NOT NULL CHECK (minutos_por_deportista BETWEEN 1 AND 1440),
  orden integer NOT NULL CHECK (orden > 0),
  descanso_minimo integer NOT NULL CHECK (descanso_minimo BETWEEN 0 AND 1440),
  id_sesion uuid NOT NULL REFERENCES public.sesion ON DELETE RESTRICT,
  id_protocolo text NOT NULL REFERENCES public.protocolo ON DELETE RESTRICT,
  UNIQUE (id_sesion, orden)
);

CREATE TABLE public.turno (
  id_turno uuid PRIMARY KEY,
  inicio_previsto integer,
  fin_previsto integer,
  numero_puesto integer,
  estado text NOT NULL CHECK (estado IN ('previsto', 'en_curso', 'terminado', 'pendiente', 'ausente')),
  id_participacion uuid NOT NULL REFERENCES public.participacion ON DELETE RESTRICT,
  id_estacion uuid NOT NULL REFERENCES public.estacion ON DELETE RESTRICT,
  UNIQUE (id_participacion, id_estacion),
  CHECK (
    (estado IN ('pendiente', 'ausente')
      AND inicio_previsto IS NULL AND fin_previsto IS NULL AND numero_puesto IS NULL)
    OR
    (estado IN ('previsto', 'en_curso', 'terminado')
      AND inicio_previsto IS NOT NULL AND fin_previsto IS NOT NULL AND numero_puesto IS NOT NULL
      AND inicio_previsto >= 0 AND fin_previsto > inicio_previsto AND fin_previsto <= 1440 AND numero_puesto > 0)
  )
);

CREATE TABLE public.turno_evaluacion (
  id_turno uuid PRIMARY KEY REFERENCES public.turno ON DELETE RESTRICT,
  id_evaluacion text NOT NULL UNIQUE REFERENCES public.evaluacion ON DELETE RESTRICT
);

CREATE INDEX participacion_deportista_idx ON public.participacion (id_deportista);
CREATE INDEX estacion_protocolo_idx ON public.estacion (id_protocolo);
CREATE INDEX turno_estacion_idx ON public.turno (id_estacion);

CREATE FUNCTION nexo_aula.es_editor_plan() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $fn$
  SELECT auth.uid() IS NOT NULL
    AND (auth.jwt()->'app_metadata'->'nexo_aula_editor') IS NOT DISTINCT FROM 'true'::jsonb;
$fn$;
REVOKE ALL ON FUNCTION nexo_aula.es_editor_plan() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION nexo_aula.es_editor_plan() TO authenticated;

DO $permisos$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['sesion', 'participacion', 'estacion', 'turno', 'turno_evaluacion'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', tabla);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', tabla);
    EXECUTE format('CREATE POLICY equipo_lectura ON public.%I FOR SELECT TO authenticated
      USING ((SELECT nexo_aula.es_editor_plan()))', tabla);
  END LOOP;
END;
$permisos$;

CREATE FUNCTION public.nexo_aula_plan_estado(p_id uuid) RETURNS jsonb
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
      'participacion', (SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.id_deportista), '[]'::jsonb)
        FROM public.participacion p WHERE p.id_sesion = s.id_sesion),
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

CREATE FUNCTION nexo_aula.guardar_plan(p_plan jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  cabecera public.sesion;
  anterior public.sesion;
  personas integer;
  estaciones integer;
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
  IF personas = 0 OR estaciones = 0
     OR jsonb_array_length(p_plan->'turno') <> personas::bigint * estaciones THEN
    RAISE EXCEPTION 'La sesión debe incluir los turnos de cada deportista en sus estaciones.' USING ERRCODE = '22023';
  END IF;
  SELECT s.* INTO anterior FROM public.sesion s WHERE s.id_sesion = cabecera.id_sesion FOR UPDATE;
  IF FOUND THEN
    IF anterior.revision IS DISTINCT FROM cabecera.revision THEN
      RAISE EXCEPTION 'La sesión cambió. Vuelve a abrir la versión guardada.' USING ERRCODE = '40001';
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

  INSERT INTO public.participacion (id_participacion, estado_asistencia, id_sesion, id_deportista)
  SELECT p.id_participacion, p.estado_asistencia, p.id_sesion, p.id_deportista
  FROM jsonb_populate_recordset(NULL::public.participacion, p_plan->'participacion') p
  JOIN public.deportista d USING (id_deportista)
  WHERE p.id_sesion = cabecera.id_sesion AND d.activo
    AND p.id_deportista IN ('aula-dep-leo', 'aula-dep-ines')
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
  ON CONFLICT (id_estacion) DO UPDATE SET puestos_operativos = EXCLUDED.puestos_operativos
    WHERE (estacion.id_sesion, estacion.id_protocolo, estacion.nombre, estacion.material,
           estacion.minutos_por_deportista, estacion.orden, estacion.descanso_minimo) =
          (EXCLUDED.id_sesion, EXCLUDED.id_protocolo, EXCLUDED.nombre, EXCLUDED.material,
           EXCLUDED.minutos_por_deportista, EXCLUDED.orden, EXCLUDED.descanso_minimo);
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
  IF guardados <> personas::bigint * estaciones THEN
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

CREATE FUNCTION nexo_aula.registrar_turno(
  p_sesion uuid, p_turno uuid, p_revision integer, p_metrica text, p_fecha date, p_lado text, p_valores numeric[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  v record;
  evaluacion text;
BEGIN
  IF NOT nexo_aula.es_editor_plan() THEN
    RAISE EXCEPTION 'Falta permiso de edición para el aula.' USING ERRCODE = '42501';
  END IF;
  SELECT t.estado, p.id_deportista, e.id_protocolo, s.revision, te.id_evaluacion
  INTO v
  FROM public.turno t JOIN public.participacion p USING (id_participacion)
  JOIN public.estacion e USING (id_estacion)
  JOIN public.sesion s ON s.id_sesion = p.id_sesion AND e.id_sesion = s.id_sesion
  LEFT JOIN public.turno_evaluacion te USING (id_turno)
  WHERE t.id_turno = p_turno AND s.id_sesion = p_sesion
  FOR UPDATE OF s;
  IF NOT FOUND OR (v.id_evaluacion IS NULL AND v.estado <> 'en_curso') THEN
    RAISE EXCEPTION 'El turno debe pertenecer a la sesión y estar en marcha.' USING ERRCODE = '23514';
  END IF;
  IF v.id_evaluacion IS NULL AND v.revision IS DISTINCT FROM p_revision THEN
    RAISE EXCEPTION 'La sesión cambió. Vuelve a abrir la versión guardada.' USING ERRCODE = '40001';
  END IF;

  evaluacion := nexo_aula.registrar(p_turno, v.id_deportista, v.id_protocolo, p_metrica, p_fecha, p_lado, p_valores);
  IF v.id_evaluacion IS NULL THEN
    INSERT INTO public.turno_evaluacion VALUES (p_turno, evaluacion);
    UPDATE public.turno SET estado = 'terminado' WHERE id_turno = p_turno;
    UPDATE public.sesion SET revision = revision + 1 WHERE id_sesion = p_sesion;
  END IF;
  RETURN public.nexo_aula_plan_estado(p_sesion);
END;
$fn$;

CREATE FUNCTION public.nexo_aula_plan_guardar(p_plan jsonb) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $fn$
  SELECT nexo_aula.guardar_plan(p_plan);
$fn$;

CREATE FUNCTION public.nexo_aula_plan_registrar(
  p_sesion uuid, p_turno uuid, p_revision integer, p_metrica text, p_fecha date, p_lado text, p_valores numeric[]
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $fn$
  SELECT nexo_aula.registrar_turno(p_sesion, p_turno, p_revision, p_metrica, p_fecha, p_lado, p_valores);
$fn$;

REVOKE ALL ON FUNCTION public.nexo_aula_plan_estado(uuid),
  nexo_aula.guardar_plan(jsonb), public.nexo_aula_plan_guardar(jsonb),
  nexo_aula.registrar_turno(uuid,uuid,integer,text,date,text,numeric[]),
  public.nexo_aula_plan_registrar(uuid,uuid,integer,text,date,text,numeric[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.nexo_aula_plan_estado(uuid),
  nexo_aula.guardar_plan(jsonb), public.nexo_aula_plan_guardar(jsonb),
  nexo_aula.registrar_turno(uuid,uuid,integer,text,date,text,numeric[]),
  public.nexo_aula_plan_registrar(uuid,uuid,integer,text,date,text,numeric[])
  TO authenticated;

COMMIT;
