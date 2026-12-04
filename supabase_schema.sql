-- K-Tap Global Leaderboard Schema for Supabase (namespaced `ktap_scores` so it won't touch any existing tables!)
-- Paste into Supabase Dashboard (ydwgbfhbncukefhbjexr) -> SQL Editor -> Run!

create table if not exists public.ktap_scores (
  id uuid primary key default gen_random_uuid(),
  station_id text not null check (station_id in ('kylie', 'straykids', 'lisa', 'jennie', 'claudia', 'claudia2', 'katseye', 'babymonster', 'blackpink', 'britney', 'taylor', 'claudia3')),
  difficulty text not null check (difficulty in ('easy', 'normal', 'hard', 'insane')),
  player_name text not null check (char_length(trim(player_name)) between 1 and 16),
  score integer not null check (score >= 0 and score <= 5000000),
  acc numeric(5,1) not null check (acc >= 0 and acc <= 100),
  grade text not null check (grade in ('S+', 'S', 'A', 'B', 'C', 'D')),
  max_combo integer not null default 0 check (max_combo >= 0 and max_combo <= 5000),
  full_combo boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists ktap_scores_board_idx
  on public.ktap_scores (station_id, difficulty, score desc, acc desc);

-- Ensure existing installations accept newly added stations
alter table public.ktap_scores
  drop constraint if exists ktap_scores_station_id_check;
alter table public.ktap_scores
  add constraint ktap_scores_station_id_check
  check (station_id in ('kylie', 'straykids', 'lisa', 'jennie', 'claudia', 'claudia2', 'katseye', 'babymonster', 'blackpink', 'britney', 'taylor', 'claudia3'));

alter table public.ktap_scores enable row level security;

-- Public read access for all K-Tap leaderboards
drop policy if exists "KTap public read scores" on public.ktap_scores;
create policy "KTap public read scores"
  on public.ktap_scores for select
  to anon, authenticated
  using (true);

-- Validated public score submissions
drop policy if exists "KTap public insert scores" on public.ktap_scores;
create policy "KTap public insert scores"
  on public.ktap_scores for insert
  to anon, authenticated
  with check (
    station_id in ('kylie', 'straykids', 'lisa', 'jennie', 'claudia', 'claudia2', 'katseye', 'babymonster', 'blackpink', 'britney', 'taylor', 'claudia3')
    and difficulty in ('easy', 'normal', 'hard', 'insane')
    and char_length(trim(player_name)) between 1 and 16
    and score >= 0 and score <= 5000000
  );

-- Refresh PostgREST schema cache immediately
notify pgrst, 'reload schema';
