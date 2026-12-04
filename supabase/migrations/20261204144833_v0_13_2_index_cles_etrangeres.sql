-- VALTIQ v0.13.2 : index sur les clés étrangères (performances, alerte Supabase « unindexed_foreign_keys »).
-- Sans ces index, chaque suppression d'un contact, d'une entreprise, d'une opportunité ou d'un membre parcourt
-- entièrement les tables liées, et les fiches (tâches, rendez-vous, factures, e-mails d'un contact) sont lues
-- sans index : sans effet aujourd'hui, lent dès que la base d'un client grossit.
-- 33 index, générés depuis le catalogue (clés étrangères sans index commençant par les mêmes colonnes).
-- Aucune donnée, aucun droit, aucune fonction modifiés.
create index if not exists activities_contact_id_organization_id_fk_idx on public.activities (contact_id, organization_id);
create index if not exists activities_opportunity_id_organization_id_fk_idx on public.activities (opportunity_id, organization_id);
create index if not exists activities_organization_id_actor_id_fk_idx on public.activities (organization_id, actor_id);
create index if not exists appointments_contact_id_organization_id_fk_idx on public.appointments (contact_id, organization_id);
create index if not exists appointments_organization_id_owner_id_fk_idx on public.appointments (organization_id, owner_id);
create index if not exists automation_runs_rule_id_organization_id_fk_idx on public.automation_runs (rule_id, organization_id);
create index if not exists boites_mail_organization_id_proprietaire_id_fk_idx on public.boites_mail (organization_id, proprietaire_id);
create index if not exists companies_organization_id_owner_id_fk_idx on public.companies (organization_id, owner_id);
create index if not exists contact_adresses_email_contact_id_organization_id_fk_idx on public.contact_adresses_email (contact_id, organization_id);
create index if not exists contacts_categorie_id_fk_idx on public.contacts (categorie_id);
create index if not exists contacts_organization_id_owner_id_fk_idx on public.contacts (organization_id, owner_id);
create index if not exists conversations_contact_id_organization_id_fk_idx on public.conversations (contact_id, organization_id);
create index if not exists emails_contact_id_organization_id_fk_idx on public.emails (contact_id, organization_id);
create index if not exists emails_conversation_id_organization_id_fk_idx on public.emails (conversation_id, organization_id);
create index if not exists emails_traite_par_fk_idx on public.emails (traite_par);
create index if not exists emails_type_message_id_fk_idx on public.emails (type_message_id);
create index if not exists historique_classification_contact_id_organization_id_fk_idx on public.historique_classification (contact_id, organization_id);
create index if not exists historique_classification_email_id_organization_id_fk_idx on public.historique_classification (email_id, organization_id);
create index if not exists historique_classification_auteur_id_fk_idx on public.historique_classification (auteur_id);
create index if not exists historique_classification_categorie_precedente_id_fk_idx on public.historique_classification (categorie_precedente_id);
create index if not exists historique_classification_categorie_proposee_id_fk_idx on public.historique_classification (categorie_proposee_id);
create index if not exists historique_classification_type_precedent_id_fk_idx on public.historique_classification (type_precedent_id);
create index if not exists historique_classification_type_propose_id_fk_idx on public.historique_classification (type_propose_id);
create index if not exists invitations_invited_by_fk_idx on public.invitations (invited_by);
create index if not exists invoices_company_id_organization_id_fk_idx on public.invoices (company_id, organization_id);
create index if not exists invoices_contact_id_organization_id_fk_idx on public.invoices (contact_id, organization_id);
create index if not exists opportunities_company_id_organization_id_fk_idx on public.opportunities (company_id, organization_id);
create index if not exists opportunities_contact_id_organization_id_fk_idx on public.opportunities (contact_id, organization_id);
create index if not exists opportunities_organization_id_owner_id_fk_idx on public.opportunities (organization_id, owner_id);
create index if not exists pieces_jointes_email_id_organization_id_fk_idx on public.pieces_jointes (email_id, organization_id);
create index if not exists tasks_contact_id_organization_id_fk_idx on public.tasks (contact_id, organization_id);
create index if not exists tasks_opportunity_id_organization_id_fk_idx on public.tasks (opportunity_id, organization_id);
create index if not exists tasks_organization_id_owner_id_fk_idx on public.tasks (organization_id, owner_id);
