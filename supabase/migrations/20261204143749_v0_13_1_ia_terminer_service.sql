-- VALTIQ v0.13.1 : seule la fonction Edge « assistant » peut clore un appel IA.
-- Avant : un utilisateur connecté pouvait appeler lui-même ia_terminer_appel sur son appel en cours
-- (statut « erreur », 0 jeton) pour le sortir du quota quotidien pendant que l'IA répondait.
-- Désormais la fonction Edge clôt l'appel avec la clé service (secret fourni par Supabase, jamais
-- dans le navigateur) et le rôle « authenticated » perd le droit d'exécution.
create or replace function public.ia_terminer_appel(p_id uuid, p_statut text, p_modele text, p_entree integer, p_sortie integer)
returns void language plpgsql security definer set search_path = public, pg_temp
as $$
begin
  if p_statut not in ('ok', 'erreur') then raise exception 'Statut inconnu : %', p_statut; end if;
  update public.ia_utilisations
     set statut = p_statut, modele = left(p_modele, 100),
         jetons_entree = greatest(coalesce(p_entree, 0), 0), jetons_sortie = greatest(coalesce(p_sortie, 0), 0),
         termine_le = now()
   where id = p_id and statut = 'en_cours';
  if not found then raise exception 'Appel introuvable ou déjà terminé.'; end if;
end $$;
revoke all on function public.ia_terminer_appel(uuid, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.ia_terminer_appel(uuid, text, text, integer, integer) to service_role;