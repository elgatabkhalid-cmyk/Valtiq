-- VALTIQ v0.12 : rapport commercial d'une organisation sur une période (page « Rapports », forfaits Business et Premium).
-- Lecture seule. SECURITY INVOKER : les règles RLS de l'utilisateur s'appliquent (e-mails des boîtes privées exclus
-- pour qui n'y a pas accès). Dates comptées à l'heure de Paris / Madrid. Aucune fonction Make n'est modifiée.

create or replace function public.rapport_commercial(p_org uuid, p_debut date, p_fin date)
returns jsonb language plpgsql stable security invoker set search_path = public, pg_temp
as $$
declare
  d0 timestamptz; d1 timestamptz; v_ref date; r jsonb;
begin
  if not public.is_org_member(p_org) then
    raise exception 'Action refusée : vous n''avez pas les droits nécessaires.' using errcode = '42501';
  end if;
  if p_debut is null or p_fin is null or p_fin < p_debut or p_fin - p_debut > 400 then
    raise exception 'Période invalide (400 jours au maximum).';
  end if;
  d0 := (p_debut::timestamp at time zone 'Europe/Paris');
  d1 := ((p_fin + 1)::timestamp at time zone 'Europe/Paris');
  v_ref := least(p_fin, (now() at time zone 'Europe/Paris')::date);   -- date de référence des retards

  select jsonb_build_object(
    'periode', jsonb_build_object('debut', p_debut, 'fin', p_fin),
    'prospects', jsonb_build_object(
      'nouveaux', (select count(*) from contacts c where c.organization_id = p_org and c.created_at >= d0 and c.created_at < d1),
      'devenus_clients', (select count(*) from contacts c where c.organization_id = p_org and c.created_at >= d0 and c.created_at < d1 and c.status = 'customer'),
      'par_source', coalesce((
        select jsonb_agg(jsonb_build_object('source', x.source, 'nouveaux', x.n, 'clients', x.clients) order by x.n desc, x.source)
          from (select coalesce(nullif(btrim(c.source), ''), 'Non renseignée') as source, count(*) as n,
                       count(*) filter (where c.status = 'customer') as clients
                  from contacts c where c.organization_id = p_org and c.created_at >= d0 and c.created_at < d1
                 group by 1) x), '[]'::jsonb)),
    'ventes', (
      select jsonb_build_object(
        'creees', count(*) filter (where o.created_at >= d0 and o.created_at < d1),
        'montant_cree', coalesce(sum(o.amount) filter (where o.created_at >= d0 and o.created_at < d1), 0),
        'gagnees', count(*) filter (where s.name = 'Gagné' and o.closed_at >= d0 and o.closed_at < d1),
        'montant_gagne', coalesce(sum(o.amount) filter (where s.name = 'Gagné' and o.closed_at >= d0 and o.closed_at < d1), 0),
        'perdues', count(*) filter (where s.name = 'Perdu' and o.closed_at >= d0 and o.closed_at < d1),
        'montant_perdu', coalesce(sum(o.amount) filter (where s.name = 'Perdu' and o.closed_at >= d0 and o.closed_at < d1), 0),
        'ouvertes_fin', count(*) filter (where o.created_at < d1 and (o.closed_at is null or o.closed_at >= d1)),
        'pipeline_fin', coalesce(sum(o.amount) filter (where o.created_at < d1 and (o.closed_at is null or o.closed_at >= d1)), 0))
        from opportunities o left join pipeline_stages s on s.id = o.stage_id
       where o.organization_id = p_org),
    'factures', (
      select jsonb_build_object(
        'emises', count(*) filter (where i.issued_at between p_debut and p_fin),
        'montant_emis', coalesce(sum(i.amount) filter (where i.issued_at between p_debut and p_fin), 0),
        'encaissees', count(*) filter (where i.status = 'paid' and i.paid_at between p_debut and p_fin),
        'montant_encaisse', coalesce(sum(i.amount) filter (where i.status = 'paid' and i.paid_at between p_debut and p_fin), 0),
        'en_retard', count(*) filter (where i.due_at < v_ref and (i.paid_at is null or i.paid_at > v_ref) and coalesce(i.issued_at, i.due_at) <= v_ref),
        'montant_en_retard', coalesce(sum(i.amount) filter (where i.due_at < v_ref and (i.paid_at is null or i.paid_at > v_ref) and coalesce(i.issued_at, i.due_at) <= v_ref), 0))
        from invoices i where i.organization_id = p_org),
    'rendez_vous', (
      select jsonb_build_object(
        'total', count(*),
        'termines', count(*) filter (where a.status = 'done'),
        'annules', count(*) filter (where a.status = 'cancelled'),
        'urgents', count(*) filter (where a.urgent))
        from appointments a where a.organization_id = p_org and a.starts_at >= d0 and a.starts_at < d1),
    'taches', (
      select jsonb_build_object(
        'creees', count(*) filter (where t.created_at >= d0 and t.created_at < d1),
        'terminees', count(*) filter (where t.created_at >= d0 and t.created_at < d1 and t.status = 'done'),
        'en_retard', count(*) filter (where t.status <> 'done' and t.due_at < ((v_ref)::timestamp at time zone 'Europe/Paris')))
        from tasks t where t.organization_id = p_org),
    'emails', jsonb_build_object(
      'recus', (select count(*) from emails e where e.organization_id = p_org and e.recu_le >= d0 and e.recu_le < d1),
      'traites', (select count(*) from emails e where e.organization_id = p_org and e.recu_le >= d0 and e.recu_le < d1 and e.statut_traitement in ('classe', 'traite')),
      'a_verifier', (select count(*) from emails e where e.organization_id = p_org and e.recu_le >= d0 and e.recu_le < d1 and e.statut_traitement = 'a_verifier'),
      'ignores', (select count(*) from emails e where e.organization_id = p_org and e.recu_le >= d0 and e.recu_le < d1 and e.statut_traitement = 'ignore'),
      'par_type', coalesce((
        select jsonb_agg(jsonb_build_object('type', x.type, 'n', x.n) order by x.n desc, x.type)
          from (select coalesce(tm.libelle, 'Non classé') as type, count(*) as n
                  from emails e left join types_messages tm on tm.id = e.type_message_id
                 where e.organization_id = p_org and e.recu_le >= d0 and e.recu_le < d1
                 group by 1) x), '[]'::jsonb))
  ) into r;
  return r;
end $$;

revoke all on function public.rapport_commercial(uuid, date, date) from public, anon;
grant execute on function public.rapport_commercial(uuid, date, date) to authenticated;