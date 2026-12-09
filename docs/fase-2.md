# Fase 2 · Conexión de plataformas

## Qué enseña NEXO

Un entrenador puede consultar cómo ha evolucionado un deportista semana a semana. Guarda los intentos separados y conserva las instrucciones que se usaron. Si se elige otra versión del protocolo, la aplicación muestra su propio historial.

Por ejemplo, Leo pasa de −1 cm a 1 cm en dos evaluaciones consecutivas con la misma versión de Sit and reach. La pantalla muestra una mejora de 2 cm. Para un sprint, bajar de 4,02 s a 3,92 s también aparece como mejora.

## Proyecto del aula en Supabase

1. Cread manualmente la organización `grupo-50` en el plan gratuito. Usad dentro de ella `app-grupo-50`, un proyecto nuevo en la región de Europa.
2. Con el proyecto del aula seleccionado y la aprobación registrada, aplicad `001_tablas.sql`, `002_seguridad.sql` y `003_aula.sql`, en ese orden. El último archivo prepara los ejemplos y los permisos de aula. Se necesita un proyecto de aula vacío.
3. En `assets/config.mjs`, poned la Project URL y la clave **publicable** del proyecto de aula. El inicio muestra «Supabase · Datos ficticios» cuando la consulta funciona.
4. Si el equipo quiere registrar intentos en Supabase, el administrador crea una cuenta de equipo en Authentication y le asigna en los metadatos de aplicación `nexo_aula_editor: true`. Se puede hacer desde el editor SQL, comprobando primero el UUID de esa cuenta en Authentication. Esta operación solo se realiza con aprobación sobre el proyecto de aula.

   ```sql
   UPDATE auth.users
   SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"nexo_aula_editor":true}'::jsonb
   WHERE id = 'UUID-DE-LA-CUENTA-DE-AULA'::uuid;
   ```

   El equipo entra por «Acceso del equipo». El visitante puede consultar los ejemplos. Se conservan las seis tablas y sus reglas de integridad.

## Publicación en Cloudflare Pages

1. En **Workers & Pages**, cread un proyecto **Pages** con integración Git. Autorizad el acceso a `videoseimagenes/app-grupo-50` y seleccionadlo.
2. Configurad la rama de producción `main`, el framework `None`, el comando de compilación vacío y el directorio de salida `/`.
3. Tras el primer despliegue correcto, abrid el dominio `pages.dev` que indique Cloudflare en una ventana privada. Comprobad que abre la app y muestra el historial de Leo. Copiad ese dominio en **Conexión de Plataformas de Desarrollo → URL de la APP** en Gestión Académica.

## Planificador de sesiones

1. Abrid **Planificar sesión → Probar con 24 alumnos**. Con dos puestos de tres minutos por alumno, el último turno acaba en el minuto 36.
2. Pulsad **Simular avería en el minuto 15**. Quedan 10 turnos terminados, 11 programados y 3 pendientes. El filtro **Pendientes** muestra a los alumnos 22, 23 y 24.
3. En **Nueva sesión** se pueden elegir deportistas y añadir estaciones. Cada puesto necesita un evaluador mientras se usa. Las estaciones siguen el orden de la ficha y el descanso se cuenta desde la prueba anterior.
4. En **Reajustar la sesión** indicad el minuto actual y los recursos que quedan. El cálculo reserva los puestos de los turnos en marcha y conserva los turnos terminados.

La simulación usa una lista ficticia en el navegador. El guardado del equipo usa los deportistas y protocolos del catálogo de aula. En ese proyecto, la ampliación [004](../supabase/demo/004_planificador_sesiones.sql) añade `sesion`, `participacion`, `estacion`, `turno` y `turno_evaluacion`. La ampliación [005](../supabase/demo/005_borradores_sesiones.sql) permite guardar borradores. Aplicad ambas en ese orden después de 003.

Con el acceso del equipo, abrid **Nueva sesión**, ponedle un nombre y pulsad **Guardar borrador**. Podéis guardar con cero deportistas, cero estaciones y cero turnos. Para continuar, usad **Consultar sesiones guardadas → Abrir sesión**, completad lo que falte y pulsad **Generar turnos → Guardar sesión**. Para generar el horario hace falta al menos un deportista y una estación.

Al registrar el resultado de un turno en marcha, la evaluación y sus intentos se enlazan al turno en una sola operación. La columna `revision` comprueba si otra ventana guardó una versión más reciente antes de aceptar cambios.

El [JSON de planificación](modelo-er.json) incluye diez entidades y trece correspondencias. En el Editor E-R, **Abrir archivo → Ajustar** muestra el dibujo entero. Los minutos de los turnos se cuentan desde la hora de inicio de la clase.

## Ensayo de la exposición

1. Dejad abiertas las pestañas de la app publicada, ChatGPT/Codex en el repositorio, el Editor E-R con `docs/modelo-er.json`, el `index.html` de `main`, el Schema Visualizer del proyecto de aula y el último despliegue de Cloudflare.
2. En cuanto el profesor diga qué cambiar, enviad un prompt como este con sus palabras.

   > En `videoseimagenes/app-grupo-50`, haz este cambio visible en NEXO Performance: [petición del profesor]. Crea una rama, comprueba el cambio y abre un pull request a `main`. Si el cambio es visual, basta con editar `index.html` o sus estilos. Avisa cuando se pueda fusionar y comprueba el despliegue en la URL de Cloudflare Pages.

3. Mientras ChatGPT trabaja, mostrad el modelo en el Editor E-R, `index.html` en GitHub y el Schema Visualizer del proyecto de aula. Con la ampliación 004 aplicada, el diagrama incluye once tablas. Tras fusionar el cambio, comprobad que Cloudflare publica el nuevo commit y recargad la misma URL.

El código sale de GitHub y Cloudflare lo publica al actualizar `main`. La página consulta y registra los datos de aula en Supabase. Los cambios al modelo de datos pasan por el Editor E-R y una migración revisada.
