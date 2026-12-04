-- Timeline templates for the newsletter time schedule (plan 030).
--
-- One template = the activities of a kind of work, each with its share of the
-- working days, the days of mobilization before them, and the total durations
-- offered. Building a schedule from one fills in the bars between a start date
-- and a total duration; the bars stay editable. Everyone signed in reads them;
-- only an admin changes them.

create table public.schedule_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  -- the scopes of work this template is offered first for (matched without case)
  products text[] not null default '{}',
  -- total durations offered, in days from the start date to the finish date
  durations int[] not null default '{}',
  mobilization_days int not null default 30 check (mobilization_days between 0 and 365),
  -- [{ "name": "Concrete Works", "share": 19 }, …] in order; shares are weights
  activities jsonb not null default '[]'::jsonb check (jsonb_typeof(activities) = 'array'),
  sort_order int not null default 0,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
alter table public.schedule_templates enable row level security;
create policy schedule_templates_select on public.schedule_templates
  for select using (auth.uid() is not null);
create policy schedule_templates_admin_insert on public.schedule_templates
  for insert with check (public.is_admin());
create policy schedule_templates_admin_update on public.schedule_templates
  for update using (public.is_admin()) with check (public.is_admin());
create policy schedule_templates_admin_delete on public.schedule_templates
  for delete using (public.is_admin());

create trigger schedule_templates_updated_at before update on public.schedule_templates
  for each row execute function public.set_updated_at();
create trigger schedule_templates_audit after insert or update or delete on public.schedule_templates
  for each row execute function public.audit_row('id', 'name');

-- The first set, from the schedules already built in the tool (91 of them) and
-- the contractual durations of the works cases. The audit trigger is off for
-- the seed: nobody "added" these on a screen.
alter table public.schedule_templates disable trigger schedule_templates_audit;
insert into public.schedule_templates (name, products, durations, mobilization_days, activities, sort_order) values
('Building works: full build',
 array['BUA', 'Unit Extension', 'Outdoor Room', 'Roof Room'],
 array[120, 150, 180, 210], 30,
 '[{"name":"Scaffolding/Dismantling and Demolishing Works","share":8},
   {"name":"Earth Works (Excavation, Backfilling, Soil Compaction)","share":9},
   {"name":"Concrete Works","share":19},
   {"name":"Block Works","share":17},
   {"name":"Insulation Works","share":12},
   {"name":"MEP","share":12},
   {"name":"Finishing Works","share":17},
   {"name":"Equipment and Fixtures Installation","share":6}]', 10),
('Building works: core and shell only',
 array['BUA', 'Unit Extension', 'Outdoor Room', 'Roof Room'],
 array[90, 120, 150], 30,
 '[{"name":"Scaffolding/Dismantling and Demolishing Works","share":10},
   {"name":"Earth Works (Excavation, Backfilling, Soil Compaction)","share":12},
   {"name":"Concrete Works","share":28},
   {"name":"Block Works","share":22},
   {"name":"Plaster Works","share":16},
   {"name":"External Painting","share":12}]', 20),
('Swimming pool',
 array['Swimming Pool', 'Swimming Pool + Landscape'],
 array[90, 120, 150, 180], 30,
 '[{"name":"Earth Works (Excavation, Backfilling, Soil Compaction)","share":9},
   {"name":"Concrete Works","share":20},
   {"name":"MEP","share":17},
   {"name":"Insulation Works","share":19},
   {"name":"Finishing Works","share":20},
   {"name":"Equipment and Fixtures Installation","share":15}]', 30),
('Landscape',
 array['Landscape', 'Landscape Works'],
 array[60, 90, 100, 120], 30,
 '[{"name":"Earth Works (Excavation, Backfilling, Soil Compaction)","share":13},
   {"name":"Concrete Works","share":20},
   {"name":"MEP","share":20},
   {"name":"Brick Works","share":20},
   {"name":"Finishing Works","share":27}]', 40),
('Jetty',
 array['Jetty'],
 array[90, 120, 150], 30,
 '[{"name":"Implementation of Jetty","share":11},
   {"name":"Civil Works","share":18},
   {"name":"Stone Works","share":11},
   {"name":"Formwork of the Jetty","share":18},
   {"name":"Piles of the Jetty","share":18},
   {"name":"Wooden Works","share":18},
   {"name":"Handing Over","share":6}]', 50),
('Architectural modifications',
 array['Arch. Modifications', 'Arch. Modification'],
 array[60, 90, 120], 30,
 '[{"name":"Scaffolding/Dismantling and Demolishing Works","share":12},
   {"name":"Block Works","share":20},
   {"name":"MEP","share":18},
   {"name":"Insulation Works","share":15},
   {"name":"Finishing Works","share":35}]', 60),
('SOG',
 array['SOG'],
 array[45, 60, 90], 30,
 '[{"name":"Site Preparation and Levelling","share":30},
   {"name":"Concrete Works","share":50},
   {"name":"Curing and Finishing","share":20}]', 70),
('Shutters',
 array['Shutters'],
 array[45, 60, 90], 30,
 '[{"name":"Measurements and Fabrication","share":60},
   {"name":"Installation","share":40}]', 80),
('Pergola',
 array['Pergola'],
 array[30, 45, 60, 90], 30,
 '[{"name":"Fabrication","share":55},
   {"name":"Installation","share":30},
   {"name":"Painting and Finishing","share":15}]', 90),
('Softscape',
 array['Softscape', 'Softscape Works'],
 array[30, 45, 60], 30,
 '[{"name":"Soil Preparation","share":30},
   {"name":"Irrigation Network","share":30},
   {"name":"Planting","share":40}]', 100),
('Simple works',
 array[]::text[],
 array[30, 45, 60, 90], 30,
 '[{"name":"Execution of Works","share":85},
   {"name":"Handing Over","share":15}]', 110);
alter table public.schedule_templates enable trigger schedule_templates_audit;
