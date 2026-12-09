# NEXO Performance · Grupo 50

NEXO permite registrar pruebas físicas y consultar los resultados anteriores. El seguimiento reúne los intentos de cada día y compara el mejor de dos evaluaciones del mismo deportista, con la misma versión del protocolo, métrica y lado. En flexibilidad cuenta la mayor distancia y en velocidad cuenta el menor tiempo.

En **Planificar sesión**, el profesor elige deportistas, pruebas y recursos. NEXO asigna los turnos y vuelve a calcular los pendientes si cambia la asistencia, el tiempo, los evaluadores o los puestos operativos.

## Aplicación

- [NEXO Performance en Cloudflare Pages](https://app-grupo-50.pages.dev/).
- [Código de la aplicación](index.html).
- [Configuración de la conexión del aula](assets/config.mjs). Si se dejan estos campos vacíos, la página abre con ejemplos ficticios y guarda los nuevos intentos en ese navegador.
- [Preparación y ensayo de la fase 2](docs/fase-2.md).

## Modelo y base de datos

- [Diagrama de las tablas del proyecto de aula en Supabase](https://supabase.com/dashboard/project/xuiychvitpvfiiuesggq/database/schemas).
- [Modelo en el formato del Editor E-R](docs/modelo-er.json).
- [Modelo E-C de las evaluaciones en imagen](docs/modelo-er.png). Recoge las seis entidades originales y sus 28 atributos propios.
- [Revisión del modelo](docs/revision-modelo-ec.md).
- [Proyecto y reglas para ChatGPT](CHATGPT.md).
- [Instrucciones para ChatGPT/Codex](AGENTS.md).
- [001 · Tablas y reglas de integridad](supabase/migraciones/001_tablas.sql).
- [002 · Seguridad y permisos del servidor](supabase/migraciones/002_seguridad.sql).
- [003 · Datos y permisos exclusivos del proyecto de aula](supabase/demo/003_aula.sql).
- [004 · Sesiones, estaciones y turnos del aula](supabase/demo/004_planificador_sesiones.sql).
- [005 · Guardar y retomar borradores de sesión](supabase/demo/005_borradores_sesiones.sql).
- [Explicación de tablas, claves y permisos](docs/guia-tablas-y-seguridad.md).
- [Comprobaciones del SQL inicial](docs/verificacion-sql.md).
- [Aplicación y comprobación en el proyecto original de Supabase](docs/aplicacion-supabase.md).

Las dos primeras migraciones se verificaron en el proyecto original el 31 de octubre de 2026. La edición de aula usa el mismo esquema y sus propios datos ficticios.
