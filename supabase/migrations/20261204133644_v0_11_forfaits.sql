-- VALTIQ v0.11 : forfaits par client (Basic, Business, Premium) — business plan 2027-2029, feuille de route (modules par forfait).
-- Aucune fonction appelée par Make n'est modifiée.
--  1. organizations.plan : forfait du client. Nouvelles organisations en Basic ; organisations existantes
--     (développement et démo) en Premium, pour ne rien masquer.
--  2. Le forfait est géré par VALTIQ seulement : un utilisateur connecté (même propriétaire) ne peut pas le changer.
--  3. Limite d'utilisateurs du forfait (3 / 8 / 20), appliquée par la base : invitations et ajouts de membres.

-- 1. Forfait
alter table public.organizations
  add column if not exists plan text not null default 'basic'
    check (plan in ('basic', 'business', 'premium'));

update public.organizations set plan = 'premium';

create or replace function public.plan_max_utilisateurs(p_plan text)
returns integer language sql immutable set search_path = public, pg_temp
as $$ select case p_plan when 'basic' then 3 when 'business' then 8 when 'premium' then 20 else 3 end $$;

-- 2. Forfait modifiable seulement par VALTIQ (SQL Editor, service ; aucun utilisateur connecté)
create or replace function public.trg_organizations_forfait()
returns trigger language plpgsql set search_path = public, pg_temp
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.plan is distinct from old.plan then
    raise exception 'Le forfait est géré par VALTIQ. Contactez-nous pour en changer.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.trg_organizations_forfait() from public, anon, authenticated;

drop trigger if exists organizations_forfait on public.organizations;
create trigger organizations_forfait
  before update of plan on public.organizations
  for each row execute function public.trg_organizations_forfait();

-- 3. Limite d'utilisateurs
--    Invitation : membres + invitations en attente < limite. Ajout d'un membre : membres < limite.
--    Une invitation acceptée ne dépasse donc jamais la limite vérifiée au moment de l'invitation.
create or replace function public.trg_limite_utilisateurs()
returns trigger language plpgsql security definer set search_path = public, pg_temp
as $$
declare v_max integer; v_n integer;
begin
  select public.plan_max_utilisateurs(o.plan) into v_max from public.organizations o where o.id = new.organization_id;
  select count(*) into v_n from public.organization_members m where m.organization_id = new.organization_id;
  if tg_table_name = 'invitations' then
    v_n := v_n + (select count(*) from public.invitations i where i.organization_id = new.organization_id);
  end if;
  if v_n >= v_max then
    raise exception 'Limite d''utilisateurs de votre forfait atteinte. Contactez VALTIQ pour changer de forfait.'
      using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.trg_limite_utilisateurs() from public, anon, authenticated;

drop trigger if exists invitations_limite_forfait on public.invitations;
create trigger invitations_limite_forfait
  before insert on public.invitations
  for each row execute function public.trg_limite_utilisateurs();

drop trigger if exists membres_limite_forfait on public.organization_members;
create trigger membres_limite_forfait
  before insert on public.organization_members
  for each row execute function public.trg_limite_utilisateurs();