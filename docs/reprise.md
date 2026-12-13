# Pause du projet et reprise — état au 13/12/2026

Le développement est mis en pause (passage de l'abonnement Claude au plan gratuit). Ce document dit où en est
VALTIQ, ce qui reste à décider, comment limiter les coûts pendant la pause et comment tout redémarrer.

## 1. Où en est le projet

- **Code** : branche `main`, version **0.13.0** + vérifications automatiques GitHub (PR 22) et index sur les clés
  étrangères (PR 23, migration 21). Aucune PR ouverte.
- **Fonctionnalités livrées** : comptes et invitations, prospects, pipeline, tâches, agenda, factures, boîte de
  réception (classement IA par l'équipe Automatisation), automatisations, intégration Make, FR / ES / EN, RGPD,
  forfaits Basic / Business / Premium (v0.11), rapports (v0.12), assistant IA Claude (v0.13).
- **Base Supabase** : un seul projet, « Valtiq » (`znzdvhfczkhyubkjqvow`, Paris `eu-west-3`, plan gratuit), qui sert
  au développement et à la démo. Les 22 migrations de `supabase/migrations/` sont toutes appliquées, et la base
  n'en contient aucune autre (vérifié le 13/12/2026). Aucun projet client n'existe encore.
- **Site** : Netlify (plan gratuit), construit depuis `main` avec `npm run build` (dossier `dist/`).
- **Make** : scénarios de l'équipe Automatisation, qui appellent la fonction `make_ingest` avec la clé d'organisation.

## 2. Ce qui reste à décider ou à faire

| Sujet | État | Où |
|---|---|---|
| Branche `simulation-commerciale` (offre présentée, raison d'achat, taille d'entreprise, espaces de démo) | Non fusionnée. Sa migration **n'est pas** dans la base (vérifié le 13/12). Décision de Khalid à reporter ici | branche `simulation-commerciale` |
| Agent vocal (L1-10) | Idée seulement, aucun code. À chiffrer avant de vendre (tables, ingestion, écran, RGPD) | `docs/lot1-verification-et-decisions.md` |
| L1-07 : rôle du projet « Valtiq » (dev + démo) et projet central | À valider avec Soufyane | même document |
| Dépôt GitHub en privé lors du transfert vers l'organisation `valtiq` | À faire | même document |
| Qui applique les migrations (règle « seul Khalid modifie la base ») | À trancher | même document |
| Avant usage commercial : `src/legal.config.ts`, validation juridique, contrat de sous-traitance (art. 28), registre des traitements | À faire | `README.md` (v0.4.0) |

> Si la branche `simulation-commerciale` est reprise : sa migration porte le nom `v0_11_offres_et_demo`, alors que
> `v0_11` est déjà pris par les forfaits. Il faudra lui donner un nouveau numéro (par ex. `v0_14_offres_et_demo`)
> et une date postérieure à `20261204144833`, puis ajouter les écrans avant de la fusionner.

## 3. Pendant la pause : coûts

| Service | Ce qui se passe | Que faire |
|---|---|---|
| **Supabase (Free)** | Le projet est **mis en pause automatiquement après environ 7 jours sans activité**. Les données sont conservées ; le site affichera des erreurs tant qu'il est en pause. | Rien n'est facturé. Pour reprendre : Dashboard Supabase → projet Valtiq → **Restore project** (quelques minutes). Un projet en pause depuis trop longtemps (90 jours sur le plan gratuit) ne peut plus être restauré depuis le tableau de bord : le restaurer avant, ou faire une sauvegarde (section 4). |
| **Netlify (Free)** | Environ 300 crédits par mois, soit une vingtaine de déploiements. Sans nouveau commit sur `main`, rien n'est consommé. | Ne rien pousser sur `main` pendant la pause. |
| **Anthropic (assistant IA)** | Payé à l'usage, uniquement si le secret `ANTHROPIC_API_KEY` est configuré et que quelqu'un utilise la page Assistant IA. | Pour être sûr de ne rien payer : retirer le secret (Supabase → Edge Functions → Secrets). La page affiche alors « pas encore activé » sans rien consommer. |
| **Make** | Chaque appel consomme des opérations Make. | Désactiver les scénarios VALTIQ si le projet Supabase est en pause (ils échoueraient de toute façon). |
| **GitHub** | Gratuit. La CI (`.github/workflows/ci.yml`) ne tourne qu'aux pushes et PR. | Rien. |

**Modèle de l'assistant** : `supabase/functions/assistant/index.ts` utilise `claude-opus-5-5` (le plus capable, aussi le
plus cher). Pour réduire le coût à la reprise, remplacer la constante `MODEL` par `claude-sonnet-5-5` (bon
équilibre) ou `claude-haiku-5-5` (le moins cher), puis redéployer la fonction. Les quotas d'analyses par jour sont
dans `src/lib/plans.ts` et dans la base (migration v0.13).

## 4. Sauvegarde conseillée avant une longue pause

Le plan gratuit de Supabase n'a pas de sauvegarde téléchargeable. Avec la CLI Supabase, depuis le dossier du dépôt :

```bash
supabase link --project-ref znzdvhfczkhyubkjqvow
supabase db dump -f sauvegarde-schema.sql            # structure
supabase db dump --data-only -f sauvegarde-donnees.sql # données (ne jamais la mettre sur GitHub)
```

Le schéma est de toute façon reproductible avec `supabase/prerequis-nouveau-projet.sql` + `supabase db push`
(testé sur un projet vierge, voir `docs/nouveau-client.md`). Seules les données de démo seraient perdues.

## 5. Redémarrer le projet

1. **Supabase** : restaurer le projet Valtiq (Dashboard → Restore project). Vérifier que les tâches planifiées
   (relances à 6 h UTC) sont actives : `select jobname, active from cron.job;`.
2. **Vérifier la base** : `supabase migration list` doit montrer les mêmes versions que `supabase/migrations/`
   (22 au 13/12/2026). Lancer `supabase/rls_tests.sql` et `supabase/invitations_tests.sql`.
3. **Code** : `git pull` sur `main`, `npm install`, `.env` à partir de `.env.example`, `npm run dev`.
4. **Assistant IA** (si voulu) : remettre le secret `ANTHROPIC_API_KEY`, choisir le modèle (section 3) et
   redéployer : `supabase functions deploy assistant`.
5. **Make** : réactiver les scénarios et tester un envoi (il apparaît dans la page Automatisations).
6. **Netlify** : le prochain commit sur `main` redéploie le site ; vérifier que les variables `VITE_SUPABASE_URL`
   et `VITE_SUPABASE_ANON_KEY` sont toujours renseignées.
7. Reprendre la liste de la section 2, en commençant par la branche `simulation-commerciale`.

## 6. Où trouver le reste

- Installation, fonctionnalités et historique des versions : `README.md`
- Migrations et ordre d'application : `supabase/MIGRATIONS.md`
- Mise en service d'un nouveau client : `docs/nouveau-client.md`
- Sécurité : `docs/securite.md`
- Décisions et vérifications du lot 1 : `docs/lot1-verification-et-decisions.md`
