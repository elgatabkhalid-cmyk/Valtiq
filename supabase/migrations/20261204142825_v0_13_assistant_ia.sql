-- VALTIQ v0.13 : assistant IA (forfaits Business et Premium), appelé par la fonction Edge « assistant ».
-- La clé Anthropic reste un secret de la fonction Edge (jamais dans la base, le code ou le navigateur).
-- Cette migration ajoute seulement le contrôle et le suivi des appels :
--  1. ia_utilisations : une ligne par appel (qui, quoi, quel contact, jetons consommés). Lecture : membres.
--  2. ia_reserver_appel : vérifie membre + forfait + contact de l'organisation + quotas, inscrit l'appel
--     et le journal d'accès (le contenu du contact est lu par l'IA). Quota par organisation et par jour
--     (Business 30, Premium 100) et 5 appels par minute et par utilisateur : plafonne la facture IA.
--  3. ia_terminer_appel : enregistre le résultat d'un appel en cours, par son auteur uniquement.
-- Aucune fonction appelée par Make n'est modifiée.

create table if not exists public.ia_utilisations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('qualification', 'resume', 'relance')),
  contact_id uuid references public.contacts(id) on delete set null,
  statut text not null default 'en_cours' check (statut in ('en_cours', 'ok', 'erreur')),
  modele text,
  jetons_entree integer,
  jetons_sortie integer,
  created_at timestamptz not null default now(),
  termine_le timestamptz
);
create index if not exists ia_utilisations_org_date on public.ia_utilisations (organization_id, created_at desc);
create index if not exists ia_utilisations_user_date on public.ia_utilisations (user_id, created_at desc);
create index if not exists ia_utilisations_contact on public.ia_utilisations (contact_id);

alter table public.ia_utilisations enable row level security;
drop policy if exists "membres lisent ia_utilisations" on public.ia_utilisations;
create policy "membres lisent ia_utilisations" on public.ia_utilisations
  for select to authenticated using (public.is_org_member(organization_id));
-- Aucune écriture directe : seulement par les deux fonctions ci-dessous.
revoke all on public.ia_utilisations from anon;
revoke insert, update, delete on public.ia_utilisations from authenticated;
grant select on public.ia_utilisations to authenticated;

create or replace function public.ia_quota_jour(p_plan text)
returns integer language sql immutable set search_path = public, pg_temp
as $$ select case p_plan when 'business' then 30 when 'premium' then 100 else 0 end $$;

create or replace function public.ia_reserver_appel(p_org uuid, p_action text, p_contact uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_plan text; v_quota integer; v_jour integer; v_minute integer; v_id uuid;
  v_debut_jour timestamptz := (((now() at time zone 'Europe/Paris')::date)::timestamp at time zone 'Europe/Paris');
begin
  if v_uid is null then raise exception 'Authentification requise.' using errcode = '42501'; end if;
  if not public.is_org_member(p_org) then
    raise exception 'Action refusée : vous n''avez pas les droits nécessaires.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('qualification', 'resume', 'relance') then
    raise exception 'Action inconnue : %', p_action;
  end if;
  select plan into v_plan from public.organizations where id = p_org;
  v_quota := public.ia_quota_jour(v_plan);
  if v_quota = 0 then
    raise exception 'L''assistant IA est inclus dans les forfaits Business et Premium. Contactez VALTIQ pour changer de forfait.'
      using errcode = '42501';
  end if;
  if not exists (select 1 from public.contacts c where c.id = p_contact and c.organization_id = p_org) then
    raise exception 'Élément introuvable ou accès refusé.' using errcode = '42501';
  end if;
  -- Verrou par organisation : deux appels simultanés ne peuvent pas dépasser le quota ensemble.
  perform pg_advisory_xact_lock(hashtext('ia_quota:' || p_org::text));
  select count(*) into v_jour from public.ia_utilisations
   where organization_id = p_org and created_at >= v_debut_jour
     and (statut <> 'erreur' or coalesce(jetons_sortie, 0) > 0);   -- un appel facturé compte, même en erreur
  if v_jour >= v_quota then
    raise exception 'Limite quotidienne de l''assistant IA atteinte (% par jour). Réessayez demain.', v_quota
      using errcode = 'P0001';
  end if;
  select count(*) into v_minute from public.ia_utilisations
   where user_id = v_uid and created_at >= now() - interval '1 minute';
  if v_minute >= 5 then
    raise exception 'Trop de demandes à l''assistant IA. Patientez une minute.' using errcode = 'P0001';
  end if;
  insert into public.ia_utilisations (organization_id, user_id, action, contact_id)
  values (p_org, v_uid, p_action, p_contact) returning id into v_id;
  perform public._journaliser(p_org, 'utilisateur', v_uid, 'analyse_ia', 'contact', p_contact,
                              jsonb_build_object('action', p_action), true);
  return jsonb_build_object('id', v_id, 'quota', v_quota, 'restant', v_quota - v_jour - 1);
end $$;
revoke all on function public.ia_reserver_appel(uuid, text, uuid) from public, anon;
grant execute on function public.ia_reserver_appel(uuid, text, uuid) to authenticated;

create or replace function public.ia_terminer_appel(p_id uuid, p_statut text, p_modele text, p_entree integer, p_sortie integer)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if p_statut not in ('ok', 'erreur') then raise exception 'Statut inconnu : %', p_statut; end if;
  update public.ia_utilisations
     set statut = p_statut, modele = left(p_modele, 100),
         jetons_entree = greatest(coalesce(p_entree, 0), 0), jetons_sortie = greatest(coalesce(p_sortie, 0), 0),
         termine_le = now()
   where id = p_id and user_id = auth.uid() and statut = 'en_cours';
  if not found then raise exception 'Appel introuvable ou déjà terminé.' using errcode = '42501'; end if;
end $$;
revoke all on function public.ia_terminer_appel(uuid, text, text, integer, integer) from public, anon;
grant execute on function public.ia_terminer_appel(uuid, text, text, integer, integer) to authenticated;

revoke all on function public.ia_quota_jour(text) from public, anon;
grant execute on function public.ia_quota_jour(text) to authenticated;