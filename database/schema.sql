create table if not exists inventario (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null,
  nombre text not null,
  categoria text not null,
  stock integer not null default 0,
  minimo integer not null default 0,
  precio numeric(12,2) not null default 0,
  estado text not null default 'Disponible',
  created_at timestamptz not null default now()
);

create table if not exists clientes (
  id uuid primary key default gen_random_uuid(),
  tipo_documento text,
  documento text,
  nombres text not null,
  telefono text,
  direccion text,
  created_at timestamptz not null default now()
);

create table if not exists equipos (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null,
  marca text not null,
  modelo text not null,
  numero_serie text unique,
  created_at timestamptz not null default now()
);

create table if not exists alquileres_equipos (
  id uuid primary key default gen_random_uuid(),
  equipo_id uuid not null references equipos(id),
  cliente_id uuid not null references clientes(id),
  servicio text not null,
  fecha_inicio date not null default current_date,
  fecha_fin date,
  estado text not null default 'activo' check (estado in ('activo', 'finalizado')),
  created_at timestamptz not null default now()
);

create unique index if not exists alquileres_equipos_unico_activo
  on alquileres_equipos (equipo_id) where estado = 'activo';

create table if not exists ventas (
  id uuid primary key default gen_random_uuid(),
  numero text unique not null,
  fecha timestamptz not null default now(),
  cliente jsonb not null,
  items jsonb not null,
  metodo_pago text,
  subtotal numeric(12,2) not null,
  igv numeric(12,2) not null,
  total numeric(12,2) not null,
  estado text not null default 'emitida' check (estado in ('emitida', 'anulada')),
  tipo_comprobante text not null default 'boleta' check (tipo_comprobante in ('boleta', 'factura')),
  sunat_estado text not null default 'interno' check (sunat_estado in ('interno', 'aceptado', 'rechazado', 'error')),
  sunat_codigo text,
  sunat_mensaje text,
  sunat_hash text
);

alter table ventas
  add column if not exists estado text not null default 'emitida' check (estado in ('emitida', 'anulada')),
  add column if not exists tipo_comprobante text not null default 'boleta' check (tipo_comprobante in ('boleta', 'factura')),
  add column if not exists sunat_estado text not null default 'interno' check (sunat_estado in ('interno', 'aceptado', 'rechazado', 'error')),
  add column if not exists sunat_codigo text,
  add column if not exists sunat_mensaje text,
  add column if not exists sunat_hash text;

create table if not exists servicios (
  id uuid primary key default gen_random_uuid(),
  codigo text unique not null,
  nombre text not null,
  descripcion text,
  unidad text not null default 'Servicio',
  precio numeric(12,2) not null default 0 check (precio >= 0),
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists proformas (
  id uuid primary key default gen_random_uuid(),
  numero text unique not null,
  tipo text not null check (tipo in ('bienes', 'servicios')),
  cliente_id uuid references clientes(id) on delete set null,
  cliente_nombre text not null default 'Cliente general',
  cliente_direccion text,
  cliente_ruc text,
  equipo_nombre text,
  equipo_marca text,
  equipo_modelo text,
  equipo_serie text,
  fecha_emision date not null default current_date,
  fecha_vencimiento date,
  plazo_entrega text,
  validez_dias integer,
  validez_servicio text,
  garantia text,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  subtotal numeric(12,2) not null default 0,
  igv_rate numeric(5,4) not null default 0,
  igv numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  estado text not null default 'emitida' check (estado in ('borrador', 'emitida', 'aceptada', 'rechazada', 'vencida', 'anulada')),
  observaciones text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists proformas_fecha_idx on proformas (fecha_emision desc);
create index if not exists proformas_cliente_idx on proformas (cliente_id);

alter table proformas
  add column if not exists cliente_direccion text,
  add column if not exists cliente_ruc text,
  add column if not exists equipo_nombre text,
  add column if not exists equipo_marca text,
  add column if not exists equipo_modelo text,
  add column if not exists equipo_serie text,
  add column if not exists plazo_entrega text,
  add column if not exists validez_dias integer,
  add column if not exists validez_servicio text,
  add column if not exists garantia text;

alter table proformas alter column igv_rate set default 0;

create table if not exists informes_contadores (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid,
  equipo_id uuid references equipos(id),
  alquiler_equipo_id uuid references alquileres_equipos(id),
  cliente_nombre text not null,
  area text not null,
  año integer not null,
  marca text not null,
  modelo text not null,
  numero_serie text,
  codigo text,
  tarifa numeric(12,4) not null default 0.05,
  meses jsonb not null default '[]'::jsonb,
  observaciones text,
  creado_por text,
  fecha_creacion timestamptz not null default now(),
  numero_informe text,
  mes_principal text,
  asunto text,
  para text,
  de text,
  fecha_texto text,
  fecha_informe date,
  asunto_primera text,
  asunto_segunda text,
  pie_nombre text,
  pie_ruc text,
  pie_cci text,
  pie_direccion text,
  pie_celular text,
  pie_email text
);

alter table informes_contadores
  add column if not exists equipo_id uuid references equipos(id),
  add column if not exists alquiler_equipo_id uuid references alquileres_equipos(id),
  add column if not exists para text,
  add column if not exists de text,
  add column if not exists fecha_texto text,
  add column if not exists fecha_informe date,
  add column if not exists asunto_primera text,
  add column if not exists asunto_segunda text,
  add column if not exists pie_nombre text,
  add column if not exists pie_ruc text,
  add column if not exists pie_cci text,
  add column if not exists pie_direccion text,
  add column if not exists pie_celular text,
  add column if not exists pie_email text;

alter table inventario enable row level security;
alter table clientes enable row level security;
alter table equipos enable row level security;
alter table alquileres_equipos enable row level security;
alter table ventas enable row level security;
alter table informes_contadores enable row level security;
alter table servicios enable row level security;
alter table proformas enable row level security;

grant select, insert, update, delete on table inventario, clientes, equipos, alquileres_equipos, ventas, informes_contadores, servicios, proformas to authenticated;

-- Aplicación para una sola organización: crear usuarios desde Supabase Auth y
-- mantener desactivado el registro público de usuarios.
do $$
declare
  target_table text;
begin
  foreach target_table in array array['inventario', 'clientes', 'equipos', 'alquileres_equipos', 'ventas', 'informes_contadores', 'servicios', 'proformas'] loop
    execute format('drop policy if exists authenticated_access on public.%I', target_table);
    execute format(
      'create policy authenticated_access on public.%I for all to authenticated using (true) with check (true)',
      target_table
    );
  end loop;
end $$;

drop function if exists public.registrar_venta(jsonb, jsonb, text);

create or replace function public.registrar_venta(
  p_cliente jsonb,
  p_items jsonb,
  p_metodo_pago text,
  p_tipo_comprobante text default 'boleta'
)
returns setof public.ventas
language plpgsql
security invoker
set search_path = public
as $$
declare
  item jsonb;
  item_id uuid;
  cantidad integer;
  producto public.inventario%rowtype;
  detalle jsonb := '[]'::jsonb;
  subtotal numeric(12,2) := 0;
  igv numeric(12,2);
  total numeric(12,2) := 0;
  v_tipo text;
  v_serie text;
  v_regex text;
  next_seq integer;
  venta public.ventas%rowtype;
begin
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'La lista de productos no es válida';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'Agregue al menos un producto';
  end if;

  v_tipo := case when lower(coalesce(p_tipo_comprobante, 'boleta')) = 'factura' then 'factura' else 'boleta' end;
  v_serie := case when v_tipo = 'factura' then 'F001' else 'B001' end;
  v_regex := '^' || v_serie || '-(\d+)$';

  for item in select value from jsonb_array_elements(p_items) loop
    item_id := nullif(item->>'id', '')::uuid;
    cantidad := nullif(item->>'cantidad', '')::integer;
    if item_id is null or cantidad is null or cantidad < 1 then
      raise exception 'Producto o cantidad inválida';
    end if;

    select * into producto from public.inventario where id = item_id for update;
    if not found then raise exception 'Producto no encontrado'; end if;
    if producto.stock < cantidad then raise exception 'Stock insuficiente para %', producto.nombre; end if;

    update public.inventario set stock = stock - cantidad where id = item_id;
    total := total + producto.precio * cantidad;
    detalle := detalle || jsonb_build_array(jsonb_build_object(
      'id', producto.id, 'codigo', producto.codigo, 'nombre', producto.nombre, 'precio', producto.precio, 'cantidad', cantidad
    ));
  end loop;

  total := round(total, 2);
  subtotal := round(total / 1.18, 2);
  igv := round(total - subtotal, 2);

  select coalesce(max((regexp_match(numero, v_regex))[1]::integer), 0) + 1
  into next_seq
  from public.ventas;

  insert into public.ventas (numero, fecha, cliente, items, metodo_pago, subtotal, igv, total, estado, tipo_comprobante, sunat_estado)
  values (
    v_serie || '-' || lpad(next_seq::text, 6, '0'),
    now(), coalesce(p_cliente, '{}'::jsonb), detalle, p_metodo_pago,
    subtotal, igv, total, 'emitida', v_tipo, 'interno'
  )
  returning * into venta;

  return next venta;
end;
$$;

revoke all on function public.registrar_venta(jsonb, jsonb, text, text) from public;
grant execute on function public.registrar_venta(jsonb, jsonb, text, text) to authenticated;

create or replace function public.anular_venta(p_venta_id uuid)
returns setof public.ventas
language plpgsql
security invoker
set search_path = public
as $$
declare
  venta public.ventas%rowtype;
  item jsonb;
  item_id uuid;
  cantidad integer;
begin
  select * into venta from public.ventas where id = p_venta_id for update;
  if not found then
    raise exception 'Boleta no encontrada';
  end if;
  if venta.estado = 'anulada' then
    raise exception 'La boleta ya está anulada';
  end if;

  for item in select value from jsonb_array_elements(venta.items) loop
    item_id := nullif(item->>'id', '')::uuid;
    cantidad := nullif(item->>'cantidad', '')::integer;
    if item_id is not null and cantidad is not null and cantidad > 0 then
      update public.inventario set stock = stock + cantidad where id = item_id;
    end if;
  end loop;

  update public.ventas
  set estado = 'anulada'
  where id = p_venta_id
  returning * into venta;

  return next venta;
end;
$$;

revoke all on function public.anular_venta(uuid) from public;
grant execute on function public.anular_venta(uuid) to authenticated;
