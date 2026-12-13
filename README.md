# Administra

Gestor de proyectos freelance: seguimiento diario por proyecto, clientes,
tareas, trabajos, mantenimientos y facturación. Next.js 15 + Supabase.

## Cómo se usa en el día a día

1. **Hoy** (`/`): registrás lo que hiciste, ves las tareas vencidas o próximas, los
   proyectos activos ordenados por los que más tiempo llevan sin movimiento, y los
   vencimientos de los próximos 30 días (entregas, dominios, hosting, cobros, facturas).
2. **Bitácora** (`/log`): historial de avances por día, con horas opcionales y filtro por proyecto.
3. **Proyecto** (`/projects/[id]`): próximo paso, tareas, historial (bitácora + trabajos +
   facturas), horas, cobrado y por cobrar.
4. **Calendario** (`/calendar`): vista mensual de solo lectura con todo lo anterior.

## Puesta en marcha

1. Creá un proyecto en [Supabase](https://supabase.com) y, en el **SQL Editor**, ejecutá en orden:
   - `supabase/migration.sql` (tablas base)
   - `supabase/002_bitacora.sql` (bitácora, próximo paso y `work_items`; se puede re-ejecutar)
2. Creá `.env.local` con:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<tu-proyecto>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
   ```

3. Instalá y levantá:

   ```bash
   npm install
   npm run dev
   ```

Para chequear antes de subir cambios: `npm run check` (lint + typecheck).

### Docker

```bash
docker compose up --build
```

Lee las variables `NEXT_PUBLIC_*` de un archivo `.env` en la raíz.
