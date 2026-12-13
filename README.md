# VALTIQ CRM — v0.13.0

CRM multi-organisation en React + TypeScript + Vite, relié à Supabase (authentification, base de données, temps réel).
Les données arrivent aussi par Make (scénarios de l'équipe Automatisation).

> **Projet en pause depuis le 13/12/2026** : état, décisions en attente, coûts et redémarrage dans [`docs/reprise.md`](docs/reprise.md).

## Démarrage
1. `npm install`
2. Copier `.env.example` en `.env` et renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`
   (clé « publishable » uniquement — jamais la clé secrète).
3. Base de données : exécuter `supabase/prerequis-nouveau-projet.sql`, puis, dans l'ordre, les fichiers de
   `supabase/migrations/` (voir `supabase/MIGRATIONS.md` et `docs/nouveau-client.md`),
   par exemple avec la CLI : `supabase link --project-ref <ref>` puis `supabase db push`.
   Tests : `supabase/rls_tests.sql` et `supabase/invitations_tests.sql`. Gardez « Confirm email » activé.
4. `npm run dev` puis ouvrir http://localhost:5173 — `npm run build` produit `dist/` pour Netlify.

## Fonctionnalités
- Comptes : inscription, connexion, mot de passe oublié, organisation, invitations d'équipe, rôles propriétaire / admin / commercial
- Prospects (entreprises + contacts), pipeline d'opportunités, tâches et relances — création, modification, suppression, filtres
- Agenda (rendez-vous urgents mis en avant) et factures (à payer, en retard, payées)
- Boîte de réception : emails classés par IA (module de l'équipe Automatisation), corrections, pièces jointes
- Automatisations : tâche de premier contact, journal des changements d'étape, relance des opportunités inactives (6 h UTC)
- Intégration Make par clé d'organisation ; données mises à jour en temps réel
- Français (langue officielle, par défaut) + espagnol et anglais au choix ; pages légales Espagne, export RGPD et suppression de contact

## Organisation du code
| Dossier / fichier | Contenu |
|---|---|
| `src/App.tsx` | Session, chargement des données, navigation, fenêtres de saisie |
| `src/components/Pages.tsx` | Tableau de bord, prospects, pipeline, tâches, automatisations, paramètres |
| `src/components/Business.tsx` | Agenda, factures, intégration Make |
| `src/components/Inbox.tsx` | Boîte de réception |
| `src/components/Modals.tsx` | Formulaires de création et de modification |
| `src/components/AuthScreens.tsx`, `LegalPages.tsx`, `LangSwitch.tsx`, `ErrorBoundary.tsx` | Connexion, pages légales, choix de langue, écran d'erreur |
| `src/lib/api.ts` | Tous les appels à Supabase |
| `src/lib/format.ts` | Formatage des dates et montants |
| `src/components/Reports.tsx` | Page Rapports (période, indicateurs, export CSV, impression / PDF) |
| `src/components/AssistantIA.tsx` | Page Assistant IA (qualification, résumé de fiche, brouillon de relance) |
| `src/lib/plans.ts` | Forfaits Basic / Business / Premium : modules, nombre d'utilisateurs, analyses IA par jour |
| `src/i18n*.ts` | Traductions (le français sert de clé) |
| `supabase/migrations/` | Migrations de la base, au format CLI Supabase |
| `supabase/functions/assistant/` | Fonction Edge de l'assistant IA (appelle Claude, d'Anthropic ; clé en secret Supabase) |
| `.github/workflows/ci.yml`, `scripts/check-i18n.py` | Vérifications automatiques GitHub : types, construction, traductions, absence de clé secrète, fonction IA |
| `docs/` | Pause et reprise (`reprise.md`), sécurité, vérifications et décisions, mise en service d'un nouveau client (`nouveau-client.md`) |

## Historique des versions

### Version 0.4.0 — Automatisations et RGPD

**Base de données (déjà appliquée sur Supabase par migration)** : `supabase/migrations/20261115152556_automations_v0_4.sql`.
- 3 automatisations : tâche de relance à la création d'un contact, journal d'activité au changement d'étape, alerte quotidienne (6h UTC) sur les opportunités sans mouvement depuis 14 jours.
- Activables/désactivables dans la page « Automatisations » (propriétaire/administrateur) ; journal des exécutions.

**RGPD** :
- Polices hébergées localement (aucune requête vers Google).
- Pages « Mentions légales » et « Politique de confidentialité » (`#/mentions-legales`, `#/confidentialite`), à compléter dans `src/legal.config.ts`.
- Case de consentement à l'inscription (date enregistrée).
- Export JSON des données de l'organisation (Paramètres) et suppression définitive d'un contact (Prospects).
- En-têtes de sécurité Netlify (`public/_headers`).

**À faire avant usage commercial** : compléter `legal.config.ts`, faire valider les textes par un juriste, signer un contrat de sous-traitance (art. 28) avec chaque client, tenir un registre des traitements. Non inclus : suppression de compte en libre-service (nécessite une Edge Function), politique de mot de passe renforcée (plan payant Supabase).


### Version 0.5.0 — Agenda, factures et intégration Make

**Base de données (déjà appliquée sur Supabase)** : `supabase/migrations/20261115210144_v0_5_make_integration.sql`
et `20261115210222_v0_5_1_mk_num_european_format.sql`.
- **Agenda** : rendez-vous par semaine, rendez-vous urgents mis en avant (badge dans le menu + alerte sur la vue d'ensemble).
- **Factures** : à payer / en retard / payées, total à encaisser, encaissé du mois.
- **Temps réel** : les données ajoutées par Make ou par un collègue apparaissent sans recharger la page.
- **Intégration Make** (Paramètres, propriétaire/administrateur) : une clé par organisation (stockée hachée, affichée une seule fois).
  Make appelle `POST {VITE_SUPABASE_URL}/rest/v1/rpc/make_ingest` avec l'en-tête `apikey` (clé publishable) et le corps
  `{"p_token": "...", "p_type": "contact|company|opportunity|appointment|invoice", "p_data": {...}}`.
  Dédoublonnage : `external_id`, puis email (contacts), nom (entreprises) ou numéro (factures).
  Chaque appel est journalisé dans la page Automatisations.


### Version 0.6.0 — Application en trois langues (ES / FR / EN)

- Sélecteur de langue **ES · FR · EN** : écran de connexion, menu latéral, Paramètres et pages légales.
  Le choix est mémorisé sur l'appareil ; par défaut, la langue du navigateur (espagnol si elle n'est ni le français ni l'anglais).
- Les textes sont écrits en français dans le code et servent de clé : `t("Texte français")`.
  Traductions dans `src/i18n.es.ts` et `src/i18n.en.ts`. Les valeurs venant de la base (étapes du pipeline, sources) passent par `tv()`.
  **Tout nouveau texte doit être ajouté aux deux fichiers**, sinon il s'affiche en français.
- Dates et montants au format de la langue choisie (es-ES, fr-FR, en-GB).
- Pages légales réécrites pour une société établie en **Espagne** (LSSI-CE, RGPD, LOPDGDD, AEPD), dans les trois langues,
  et complétées avec le traitement des emails classés par IA. Données à compléter dans `src/legal.config.ts`.


### Version 0.7.0 — Boîte de réception

Nouvelle page **Boîte de réception** pour suivre le module emails de l'équipe Automatisation (migrations v0.6 / v0.7) :
- Liste des emails reçus avec onglets À vérifier · Classés · Ignorés · Erreurs · Tous, et compteur « à vérifier » dans le menu.
- Détail : résumé et niveau de confiance de l'IA, points à vérifier, **ce qui a été créé dans le CRM** (note, tâche, rendez-vous, opportunité), texte de l'email et pièces jointes.
- Corrections via `corriger_classification` (type de message, contact, catégorie, confirmation d'identité) ; « Marquer comme traité » et « Ignorer ».
- RGPD : chaque ouverture d'email et de pièce jointe est journalisée via `journaliser_acces`.
- Aucune modification de la base ni des fonctions `email_*`.

À coordonner avec l'équipe Automatisation : pour un affichage **en direct** des nouveaux emails, ajouter la table `emails`
à la publication `supabase_realtime` (sinon ils apparaissent au rechargement de la page).


### Version 0.8.0 — Sécurité et organisation

- Fonctions de la base sécurisées (migration v0.8), tests de sécurité documentés dans `docs/securite.md`.
- Migrations rangées dans `supabase/migrations/` (copies exactes de la base) ; relances planifiées versionnées.
- Chargement des données plus rapide (toutes les requêtes en parallèle) ; formatage des montants et dates centralisé ;
  code et styles inutilisés retirés ; la compilation refuse désormais les variables inutilisées.
- Le français devient la langue officielle : langue par défaut du site et des emails ; ES et EN restent disponibles
  (sélecteur FR · ES · EN, choix mémorisé sur l'appareil et dans le compte).


### Version 0.9.0 — Modifier, supprimer, filtrer

- **Modifier** prospects, opportunités, tâches, rendez-vous et factures (bouton crayon, formulaire pré-rempli) — tous les rôles.
- **Supprimer** ces éléments (bouton corbeille, avec confirmation) — propriétaires et administrateurs uniquement, comme l'impose la base.
  Supprimer un contact ou une opportunité supprime aussi ses tâches et son historique.
- Prospects : filtre par statut et affichage par pages de 50. Tâches : onglets À faire · Terminées · Toutes.
- Écran d'erreur global : en cas de plantage, message clair et bouton « Recharger la page » au lieu d'une page blanche.


### Version 0.10.0 — Confidentialité des boîtes mail privées

- Base (migration v0.10, validée par l'équipe Automatisation) : le contenu d'un email d'une boîte privée n'est plus
  recopié dans les fiches partagées ; l'export RGPD ne contient que les emails autorisés ; seul le propriétaire de
  l'organisation peut changer la visibilité ou le propriétaire d'une boîte ; nouveaux emails affichés en temps réel.
- Site : politique de sécurité du contenu (CSP) ; serveur de développement limité à l'ordinateur local.
- Décision D-10 : un site Netlify et un projet Supabase par client. Procédure dans `docs/nouveau-client.md` ;
  politique de confidentialité mise à jour en conséquence.
- Fournisseur d'IA retenu (01/12/2026) : Anthropic (modèles Claude), affiché dans la politique de confidentialité.


### Version 0.11.0 — Forfaits par client

- Chaque organisation a un forfait : Basic (3 utilisateurs), Business (8) ou Premium (20). Seul VALTIQ peut le changer.
- La limite d'utilisateurs est appliquée par la base (invitations et membres) et affichée dans Paramètres.
- Le menu affiche les modules du forfait ; un module non inclus apparaît avec un cadenas et invite à changer de forfait.
  Basic : tout le CRM actuel sauf l'assistant IA ; Business et Premium : + assistant IA (puis rapports, agent vocal).
  Répartition modifiable dans `src/lib/plans.ts`.

### Version 0.12.0 — Rapports (Business et Premium)

- Nouvelle page « Rapports » : période au choix (mois en cours, mois dernier, trimestre, année ou dates libres,
  400 jours au maximum), 4 indicateurs clés (nouveaux prospects, ventes gagnées, taux de transformation, encaissé),
  détail par source, ventes, facturation, activité (rendez-vous, tâches) et e-mails par type.
- Calcul fait par la base (fonction `rapport_commercial`, migration 18) avec les droits de l'utilisateur : un
  commercial ne voit pas les e-mails des boîtes privées auxquelles il n'a pas accès. Dates à l'heure de Paris / Madrid.
- Export CSV (lisible par Excel, formules neutralisées) et impression / PDF (menu masqué à l'impression).
- Réservée aux forfaits Business et Premium ; cadenas pour Basic.

### Version 0.13.0 — Assistant IA (Business et Premium)

- Nouvelle page « Assistant IA » : on choisit un contact, puis « Qualifier le prospect » (chaud / tiède / froid,
  signaux d'intérêt, informations manquantes, prochaine action), « Résumer la fiche » ou « Préparer une relance »
  (brouillon d'e-mail modifiable, à copier ou à ouvrir dans sa messagerie : **rien n'est envoyé automatiquement**).
- Réponses produites par Claude (Anthropic, modèle `claude-opus-5-5`) via la fonction Edge `assistant`. La clé
  Anthropic est un **secret Supabase** (`ANTHROPIC_API_KEY`), jamais dans le code, sur GitHub ou dans le navigateur.
  Sans clé, la page indique « pas encore activé ».
- La fiche est lue avec les droits de l'utilisateur (un commercial n'envoie jamais à l'IA les e-mails d'une boîte
  privée qu'il ne voit pas) ; ni adresse e-mail ni téléphone ne sont transmis ; les données sont balisées pour que
  l'IA ne suive pas d'instructions cachées dans un e-mail.
- Quotas appliqués par la base (migrations 19 et 20) : 30 analyses par jour en Business, 100 en Premium, 5 par minute
  et par utilisateur. Chaque appel est enregistré (`ia_utilisations`, jetons consommés) et inscrit au journal d'accès.
- Réservée aux forfaits Business et Premium ; cadenas pour Basic.
