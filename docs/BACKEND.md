# IKTracker — Documentation Technique Backend

**Sécurité Auth — 12 novembre 2026**
- Protection contre les mots de passe compromis (HIBP) activée : les mots de passe présents dans des fuites connues sont refusés à l'inscription et au changement de mot de passe (les mots de passe existants ne sont pas re-vérifiés). Inscriptions ouvertes, confirmation e-mail obligatoire et comptes anonymes désactivés : inchangés. Cette entrée supersède les mentions « HIBP non modifié / activation manuelle requise » du 19 octobre 2026.

**Sécurité ciblée — 19 octobre 2026**
- Migration `0007_harden_selected_log_and_feedback_policies` appliquée : suppression des policies INSERT clients sans contrôle de `partner_clicks` et `request_logs`. Les clics continuent d’être enregistrés par `partner-redirect` via service role ; le Worker courant transmet ses logs à Crawlers, sans insertion cliente dans `request_logs`. Lecture admin/viewer inchangée.
- `storage.objects` / `feedback-images` : INSERT exige `owner_id = auth.uid()::text` et le préfixe de fichier existant `<user-id>-`. SELECT explicitement lié au propriétaire, avec préfixe historique conservé et accès admin. Bucket public et URLs existantes inchangés ; aucune suppression de fichier.
- Migration `0008_apply_selected_public_data_audiences` appliquée selon les choix utilisateur : `site_config` SELECT admin uniquement ; `forum_categories` SELECT authenticated uniquement ; `forum_profiles` SELECT propriétaire/admin ; `page_contents` SELECT admin. Retrait des anciennes policies SELECT universelles et des grants anon sur les tables de base.
- Vues publiques en lecture seule `forum_public_profiles` et `public_page_contents`, grants SELECT anon/authenticated/service_role : projections explicites et security_barrier, exécutées volontairement avec les droits de leur propriétaire pour permettre uniquement les champs publics malgré la RLS privée des tables sources. Pas de grant d’écriture. Les pseudonymes désactivés deviennent « Membre anonyme », avatars désactivés et bio/persona/city/vehicle privés retournent NULL ; aucun last_seen_at ou horodatage interne. Textes/SEO publics sans `updated_by`. Lectures publiques du forum et `usePageContent` basculées vers ces vues ; profil personnel et administration restent sur les tables protégées.
- HIBP non modifié : les autres paramètres Auth requis par l’outil ne sont pas disponibles via une lecture fiable ; activation manuelle ciblée nécessaire dans More → Users → Auth settings → Email → Password HIBP check. Aucune configuration OAuth ni fonction externe déployée.
- Bilan du périmètre demandé : 8 alertes corrigées et marquées résolues ; l'alerte HIBP reste ouverte. Vérifications sans écriture : accès anonyme refusé aux quatre tables de base, projections publiques lisibles sans champs privés, accès connecté aux catégories et au profil personnel conservé. Les 5 tests SSR du forum passent ; les catégories réservées aux membres renvoient désormais 404 sans session, tandis que les discussions restent publiques. Le sitemap continue de référencer les catégories : ce comportement est documenté, non corrigé hors périmètre.

**Véhicules supprimés — 19 octobre 2026**
- Table `public.deleted_vehicles` : `vehicle_id`, `user_id`, snapshot complet `vehicle_data`, `deleted_at`. Grants SELECT/DELETE authenticated, ALL service_role ; RLS propriétaire pour lecture et retrait de l'archive. Aucun accès anonyme.
- Migration `0006_preserve_trip_vehicle_snapshot` : `trips.vehicle_snapshot` JSONB conserve l'identité complète et les paramètres fiscaux (CV, électrique) du véhicule. Le trigger `archive_deleted_vehicle` capture ce snapshot sur tous ses trajets, y compris archivés, avant le détachement par FK ; aucun montant `ik_amount` n'est changé. La réattribution explicite efface le snapshot via `trips_clear_reassigned_vehicle_snapshot`. RLS/grants existants des trajets inchangés, aucun accès supplémentaire.
- Restauration réelle demandée le 19 octobre : Peugeot 308 EY-548-KD, 5 CV, reconstituée depuis le véhicule du compte lié (archive absente) ; 28 trajets rattachés sur preuve du lien existant, IK inchangées. Les autres trajets détachés restent intacts faute de preuve d'affectation.
- RPC `restore_deleted_vehicle(p_vehicle_id)` SECURITY INVOKER, propriétaire vérifié via auth.uid() et RLS : réinsère le véhicule (même ID), puis retire l'archive dans la même transaction. Aucune réattribution ni recalcul des trajets ; pas de changement du principal existant sauf si le véhicule restauré est le seul actif.
- Migrations `0003_recover_deleted_vehicles`, `0004_restore_vehicle_read_only_archive` et `0005_cleanup_vehicle_archives_on_account_deletion` appliquées. Le trigger de suppression de compte nettoie également ces snapshots, y compris ceux capturés pendant la suppression des véhicules du compte. Aucune suppression/restauration réelle effectuée pour les tests. Les véhicules supprimés avant cette évolution ne disposent pas de snapshot et ne peuvent pas être reconstitués par cette option.

> Version 4.6.19 — 19 octobre 2026 (sécurité ciblée et vérification des accès)

**Notes v4.6.18 (validation Google Agenda, préparé sans déploiement)**
- `google-calendar-auth` demande uniquement `https://www.googleapis.com/auth/calendar.events.readonly`. L'import et le debug utilisent uniquement `calendars/primary/events` ; aucun appel `calendarList`. Les tokens existants restent inchangés.
- Nouveau retour serveur `https://iktracker.fr/oauth/google-calendar/callback` : relaie `code`, `state` ou `error` en POST vers `google-calendar-auth?action=exchange`, puis redirige avec les paramètres habituels. Réponses non mises en cache, aucune donnée ni token exposé au navigateur.
- Variable optionnelle `GOOGLE_CALENDAR_REDIRECT_URI` : à basculer vers la nouvelle URL après déclaration dans Google Cloud. Non définie : ancienne URL `${SUPABASE_URL}/functions/v1/google-calendar-auth?action=callback`. Le `redirect_uri` est signé dans le state et réutilisé à l'échange ; les anciens states sans ce champ utilisent toujours l'ancienne URL. Le callback historique reste disponible.
- Redirections finales : comparaison exacte d'origin (`https://iktracker.fr`, `https://www.iktracker.fr`, `https://iktracker.lovable.app`), localhost uniquement si `ENVIRONMENT=development`, refus des identifiants dans l'URL ; repli `https://iktracker.fr/profile`.
- Aucun secret configuré, aucune migration, aucune écriture de données, aucune publication ni aucun déploiement exécutés. Connexion Google Lovable Cloud, Apple, Outlook et ICS inchangés.

**Notes v4.6.17 (page simulateur, 14 octobre 2026)**
- **`meta-renderer`** : nouvelle entrée `STATIC_PAGES["/simulateur-indemnites-kilometriques-2026"]` (titre, description, canonical, JSON-LD `WebApplication` gratuit, contenu brut avec tableau des 5 puissances fiscales × 5 kilométrages et majoration +20 % électrique) + lien ajouté à `NAV_LINKS`. Sans cette entrée, le Worker `iktracker-bot-router` aurait propagé un vrai 404 aux crawlers sur cette URL. Fonction redéployée (`source_sha256 5ed87fb6…`).
- Aucune migration, aucun secret, aucune policy RLS modifié : le pré-rendu est une simple table de métadonnées.

**Notes v4.6.16 (fin des soft 404 blog, 14 septembre 2026)**
- **`supabase/functions/_shared/blog-redirects.ts`** : +35 slugs `deleted` (clusters barème, frais réels, guides IK) → 301 vers `/bareme-ik-2026`, `/indemnites-kilometriques` ou les articles piliers. Total 103 redirections, miroir Worker régénéré (`scripts/sync-blog-redirects.cjs`) et validé.
- **`blog_posts`** : 3 articles encore `published` mais déjà présents dans la map de redirection (`7-etapes-du-calcul-...`, `calculer-indemnites-kilometriques-2026-guide`, `dossier-ik-2026-l-art-de-blinder-...`) passés en `archived` — ils étaient listés au sitemap tout en étant 301.
- **Sitemap** régénéré : 33 pages + 84 articles (117 URLs). `meta-renderer` redéployée. Aucun lien interne vers un slug mort. 320/320 tests.


**Notes v4.6.15 (avis publics notés, 11 septembre 2026)**
- **Nouvelle table `public.reviews`** : `user_id`, `rating` (0,5 → 5 par pas de 0,5, contrainte CHECK), `content` (10-700 car.), `first_name`, `last_name`, `company`, `job`, `city`, `status` (`pending`/`published`/`rejected`), `published_at`, `moderation_note`, timestamps. GRANT `anon` (SELECT), `authenticated` (CRUD), `service_role`. RLS : lecture publique des avis `published`, lecture/création de ses propres avis (statut forcé `pending`), modération complète via `has_role(auth.uid(), 'admin')`. Index `(status, published_at DESC)` + `(user_id)`, trigger `update_updated_at_column`.
- **`get_aggregate_rating()` réécrite** : moyenne et nombre des avis `published` (arrondi 0,1) ; repli sur `4.8 / 127` tant qu'il y a moins de 5 avis publiés (conformité Google).
- **Front** : `src/lib/reviews.functions.ts` (server functions publiques `getPublishedReviews`, `getAggregateRating` via client publishable) ; collecte dans `FeedbackForm.tsx` (`StarRatingInput` demi-étoiles) ; modération dans `src/components/admin/AdminReviews.tsx` (onglet « Avis publics »).

**Notes v4.6.14 (persistance des layouts admin, assouplissement inscription, 9 septembre 2026)**
- **Nouvelle table `public.ui_layouts`** : stockage JSONB de l'agencement des widgets (`user_id`, `layout_key` unique par utilisateur, `layout`, timestamps). RLS active, policy propriétaire (`auth.uid() = user_id`), GRANT `authenticated` + `service_role`, trigger `update_updated_at_column`. Consommée par `src/hooks/useLayoutPreference.ts` (DB source de vérité, localStorage en cache immédiat).
- **Auth assouplie** : protection « mot de passe fuité » désactivée et limite d'envoi d'e-mails portée à 200/h. Le cooldown anti-spam de 30 s côté client a été retiré de `src/components/AuthForm.tsx`.
- **Rappel** : `vehicle_cache` reste volontairement sans policy (accès service role uniquement) ; le linter la signale en INFO.


**Notes v4.6.13 (cache HTML côté origine, contournement Worker non invoqué, 2 septembre 2026)**
- **Contexte** : le Worker `iktracker-bot-router` n'est toujours pas invoqué en production (routage custom-hostname Lovable, ticket support en cours), donc aucune règle de cache edge de notre zone ne s'applique. Le TTFB prod (~1–2,6 s) reste le premier frein LCP, avant tout travail de CSS critique.
- **Contournement** : `src/lib/edge-cache.ts` (branché dans `src/server.ts`) pose `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400` + `Vary: Cookie` sur les réponses **HTML publiques anonymes** en GET 200, afin que le CDN amont puisse servir la page sans réexécuter le SSR.
- **Sécurité** : toute requête portant un cookie de session Supabase, ainsi que les préfixes `/app`, `/admin`, `/auth`, `/api`, `/_serverFn`, `/sso`, `/unsubscribe`, `/marina`, reçoivent `private, no-store`. En-tête de diagnostic : `X-Cache-Policy: public-html | private`.

**Notes v4.6.12 (dette : source de vérité sitemap & redirections blog, 2 septembre 2026)**

- **Sitemap — une seule source** : le Worker `iktracker-bot-router` ne proxifie plus `/sitemap.xml` vers l'Edge Function `sitemap` (elle-même simple proxy). Il interroge directement la route SSR d'origine (`src/lib/sitemap.server.ts`), en-tête `X-Sitemap-Source: ssr-route`. L'Edge Function `sitemap` reste déployée temporairement pour rollback mais n'est plus appelée.
- **Redirections blog — de 3 copies à 1 source** : `src/lib/blog-redirects.ts` ré-exporte désormais le fichier partagé des Edge Functions (source unique). Le Worker contient un bloc **généré** `BLOG_LEGACY_REDIRECTS` produit par `scripts/sync-blog-redirects.cjs` et vérifié par `scripts/validate-blog-redirects-sync.cjs`.
- **Validateurs corrigés** : `validate-sitemap-sync.cjs` compare le prebuild statique à `src/lib/sitemap.server.ts` ; `/forum` ajouté au sitemap statique pour aligner les deux sources.

**Notes v4.6.11 (courbe de croissance des inscriptions, 2 septembre 2026)**

- **Nouvelle RPC `get_signup_growth_by_month()`** : retourne, pour chaque mois depuis janvier de l'année en cours, le nombre de nouveaux inscrits non-admin, le total cumulé à la fin du mois, et le taux mensuel (`new_users / total_users * 100`). Accès réservé aux admins (`has_role` check), calcul privilégié isolé dans le schéma privé comme `get_monthly_signup_stats()`. Consommée par le graphique « Croissance des inscriptions (% mensuel) » dans `/admin` → Stats → KPI Marketing.
- **KPI déplacé** : la carte « Nvx inscrits / total » (v4.6.9/4.6.10) quitte le header bleu pour la section Stats → KPI Marketing, à côté du graphique mensuel.

**Notes v4.6.10 (correction KPI acquisition mensuelle, 2 septembre 2026)**
- **Période corrigée** : `get_monthly_signup_stats()` mesure désormais le dernier mois civil complet, afin d'éviter qu'un début de mois incomplet affiche un taux artificiellement faible. Le total correspond aux inscrits non-admin présents à la fin de cette période.
- **KPI vérifiable** : le header admin affiche le taux ainsi que le mois, le nombre de nouveaux inscrits et le total utilisés dans le calcul (ex. `août : 30 / 400`). La fonction publique est désormais `SECURITY INVOKER`, avec calcul privilégié isolé dans le schéma privé et contrôle du rôle admin.

**Notes v4.6.9 (KPI admin — taux de nouveaux inscrits mensuels, 2 septembre 2026)**
- **Nouvelle RPC `get_monthly_signup_stats()`** : retourne le nombre total d'inscrits non-admin, le nombre de nouveaux inscrits du mois en cours, et le taux mensuel de nouveaux inscrits (`monthly_new_users / total_users * 100`). Fonction `SECURITY DEFINER` avec vérification du rôle admin via `public.has_role(auth.uid(), 'admin')`. Exécutable par `authenticated` et `service_role`.
- **Header admin** : le KPI « Nvx inscrits / total » affiche le pourcentage courant dans le header bleu de `/admin`, à côté des compteurs existants (En attente, Répondus, Utilisateurs, Créateur/Viewer, Contributeurs).

**Notes v4.6.8 (audit TTFB — Worker confirmé hors circuit en production, 1er septembre 2026)**
- **Audit TTFB home** : `iktracker.fr/` mesuré à **1,0–2,7 s** (TTFB variable, cold starts de l'origine Lovable) contre ~**140 ms** pour le SSR en local. La cause N'EST PAS applicative.
- **Confirmation définitive du contournement O2O** : `185.158.133.1` (enregistrement A apex) = `lovable-app-cd-1-4.p.l5e.io`, AS13335 Cloudflare — iktracker.fr est un **custom hostname Cloudflare-for-SaaS de Lovable**. Tant que ce montage est actif, la zone Cloudflare iktracker.fr est **entièrement court-circuitée** : `wrangler tail` montre **zéro invocation** du Worker malgré les routes actives, aucun header `X-Rendered-By`/`X-Cache` n'apparaît, y compris pour Googlebot. Un ping de diagnostic sur un hostname témoin prouve que le Worker déployé fonctionne (route test créée puis supprimée).
- **Conséquence** : la note v4.6.7 (« bots IA servis en pré-rendu, vérifié par headers ») était **erronée** — la vérification avait dû porter sur un autre chemin. SEO non impacté : Googlebot reçoit le HTML SSR complet de TanStack Start (H1, JSON-LD, meta) directement depuis l'origine Lovable (~151 Ko).
- **Correctif Worker prêt pour le jour où le Worker redevient dans le chemin** : la mise en cache edge du HTML anonyme ignorait toute réponse avec `Set-Cookie` ; or l'origine Lovable ajoute un `__cf_bm` (Bot Management Cloudflare côté hébergeur), ce qui désactivait le cache à 100 %. Le Worker ignore désormais `__cf_bm` pour la décision de cache et le retire de la réponse cachée. Ajout d'un endpoint de diagnostic (`x-worker-ping: 1` → `worker-alive`). Redéployé (`wrangler deploy`).
- **Pour rétablir le Worker en production** : il faut que Lovable active l'Orange-to-Orange sur le custom hostname (côté fournisseur), ou repasser par un montage DNS où la zone iktracker.fr traite le trafic en premier. Sans cela, seul l'origine Lovable sert `iktracker.fr`.

**Notes v4.6.7 (Worker déployé & bots IA, 29 août 2026)**
- **`iktracker-bot-router` redéployé en production via `wrangler deploy`** : la liste des user-agents servis en pré-rendu SSR est complétée (`perplexity-user`, `mistralai-user` et autres agents IA manquants) — tous les robots IA majeurs reçoivent désormais le HTML pré-rendu. Vérifié par headers de réponse après déploiement.
- **Réponse admin → e-mail automatique** : toute réponse depuis `/admin` (Avis) déclenche l'envoi d'un e-mail à l'utilisateur (template `admin-reply`) en plus de la notification in-app ; la réponse reste consultable dans la page conversation `/app/messages` côté front.


**Notes v4.6.6 (compteurs homepage, 28 août 2026)**
- **Compteurs publics de la homepage** : nouvelle fonction SQL `public.get_public_trip_stats()` retournant le nombre de trajets validés (`status='validated'`, `deleted_at IS NULL`) et la somme des distances en km. Exposée publiquement (`EXECUTE` pour `anon`, `authenticated`, `service_role`) en `SECURITY DEFINER` pour la preuve sociale SSR. Consommée par `src/lib/trip-stats.functions.ts` et le hook `src/hooks/useLiveTripStats.ts` (rafraîchissement toutes les 60 s, retour d'onglet). La home affiche désormais trois compteurs : inscrits, trajets enregistrés, kilomètres suivis.

**Notes v4.6.5 (surveys, forum & trajets, 28 août 2026)**
- **Surveys** : nouveau type de bloc `cta` (« Bouton / lien ») avec champs `text` (message affiché) + `label` (ancre) + `url` (destination). Un bloc `info`/`cta` porteur d'un bouton d'action masque la navigation « Suivant ». Aperçu admin disponible (`SurveyPreview`). Règle d'exposition confirmée : un utilisateur ayant répondu, atteint le plafond d'impressions, ou **fermé deux fois** la survey ne la revoit plus.
- **Forum** : onglet dédié dans `/admin` (modération des discussions/réponses, statistiques de visites `/forum`, thèmes, bascule d'indexation SEO par discussion). Unicité insensible à la casse des surnoms dans `upsertForumProfile`. Colonnes `city` et `vehicle` sur `public.forum_profiles`, affichées dans la fiche contributeur.
- **Modérateur** : colonne `is_moderator BOOLEAN NOT NULL DEFAULT false` sur `public.forum_profiles` (activée pour Adrien de Volontat). Badge « Modérateur » dans les listes et la fiche contributeur ; bouton « Écrire au modérateur » qui insère le message dans `public.feedback` (préfixe `[Forum → modérateur]`) et le fait remonter dans l'onglet **Avis** de `/admin`.
- **Programmation des discussions** : `forum_discussions.publish_at` + `public.forum_publish_due_discussions()` appelée par le cron horaire `forum-bot-tick-hourly` (9 discussions initiales dépubliées puis étalées sur deux semaines).
- **Analytics** : `public.purge_old_marketing_analytics()` conserve 730 jours (les graphes /admin remontent au lancement de janvier 2026).
- **Trajets** : bascule aller-retour éditable depuis `TripViewSheet` (recalcul distance + IK côté serveur).

**Notes v4.6.3 (fallback forum sur OpenRouter, 28 août 2026)**
- La génération de texte des bots forum (`src/lib/forum/bot-generation.server.ts`) conserve Mistral via Wavespeed comme modèle principal, mais son fallback passe de la passerelle Lovable AI à **OpenRouter** (`OPENROUTER_API_KEY`). Modèle de fallback : `google/gemini-2.5-flash`. Headers `HTTP-Referer` et `X-Title` positionnés pour le classement OpenRouter.

**Notes v4.6.4 (véhicule sur la fiche contributeur forum, 28 août 2026)**
- Nouvelle colonne `vehicle TEXT` sur `public.forum_profiles` : pré-remplie à la création de la fiche (`ensureForumProfile`) avec `make + model` (ou `name`) du premier véhicule de l'utilisateur, modifiable depuis « Modifier ma fiche ». Affichée (icône voiture) dans la modale de fiche contributeur `ForumAuthorLink` et la carte « Mon profil » du forum. Les 30 membres d'animation ont un véhicule cohérent avec leur persona.

**Notes v4.6.2 (réinitialisation Google Sign-In, 26 août 2026)**
- Le provider Google Sign-In a été désactivé puis réactivé via la configuration OAuth managée Lovable Cloud afin de remplacer toute configuration personnalisée résiduelle responsable de `redirect_uri_mismatch`. Les écrans `/auth` et `/signup` utilisent le broker managé `lovable.auth.signInWithOAuth` avec `redirect_uri: window.location.origin`.

**Notes v4.6.1 (déploiement Worker & diagnostic Custom Domain, 23 août 2026)**
- **Déploiement `iktracker-bot-router` via `wrangler deploy`** : routes `iktracker.fr/*` et `www.iktracker.fr/*` poussées avec succès. Le Worker reste **inactif en production** à cause du conflit **Orange-to-Orange** (l'origine Lovable est elle-même derrière Cloudflare). Un test en Custom Domain sur `worker-cd-test.iktracker.fr` a prouvé que la bascule fonctionne, mais qu'elle exige le retrait préalable de `iktracker.fr` des domaines personnalisés Lovable (sinon `iktracker.lovable.app` renvoie `302 → iktracker.fr`). La procédure de bascule est documentée ci-dessous.
- **Cache edge du HTML public dans `iktracker-bot-router`** : les requêtes `GET` anonymes (aucun header `Cookie`/`Authorization`) sur les routes publiques non statiques sont servies depuis `caches.default` (TTL edge 5 min via `s-maxage=300`, `stale-while-revalidate=3600`). Clé normalisée sur l'origine Lovable, paramètres de tracking (`utm_*`, `fbclid`, `gclid`, `mc_*`) retirés pour maximiser le hit ratio. Jamais mises en cache : réponses non-200, non-HTML ou posant un `Set-Cookie`. Diagnostic : header `X-Cache: HIT|MISS`. Objectif : supprimer le TTFB SSR (~1,1 s mesuré en production) sur les hits cache — levier principal du LCP mobile. **Actif seulement après bascule Custom Domain.**
- **Consolidation blog — cannibalisation clusters 1-4 (28 août 2026)** : audit de similarité des titres/slugs sur 167 URLs → **44 articles supplémentaires** passés en `status='archived'` + `is_listed=false` et redirigés en 301 vers leur pilier (`/blog/controle-urssaf-frais-kilometriques-2026` pour les clusters « sécuriser ses IK / anti-redressement URSSAF » et « 7 règles d'or », `/indemnites-kilometriques` pour le cluster « calcul des indemnités », `/blog/7-erreurs-courantes-indemnite-kilometrique-a-eviter` pour le cluster « 7 erreurs »). Les 3 miroirs totalisent désormais **68 slugs** (`scripts/validate-blog-redirects-sync.cjs` OK). Tous les slugs archivés sont inscrits dans `blog_slug_blacklist` (`is_pattern=false`) pour bloquer toute republication automatique via `blog-api` (409 `slug_in_trash`). Edge functions `meta-renderer` et `sitemap` redéployées.
- **Consolidation blog — lot 4 (protection du pilier barème)** : l'article `bareme-ik-2026-changements` (3 136 signes, cannibalisait `/bareme-ik-2026`, page en position ~13 avec 2 945 impressions/28 j) est passé en `status='archived'` et redirigé en 301 vers `/bareme-ik-2026` dans les 3 miroirs (`supabase/functions/_shared/blog-redirects.ts` = source de vérité, `src/lib/blog-redirects.ts`, Worker `LEGACY_REDIRECTS`). Validation CI : `scripts/validate-blog-redirects-sync.cjs` — 23 slugs synchronisés.

**Notes v4.4 (coûts API centralisés & télémétrie asynchrone, suite audit de scalabilité)**
- **`_shared/cost-guard.ts`** : plafond budgétaire centralisé pour les API payantes. Configuration dans `site_config.api_budget` (`monthly_euros`, défaut 100 €). `assertAIBudget()` lit la consommation du mois dans `api_usage_logs` (cache 60 s en mémoire d'isolate) et lève `BudgetExceededError` → réponse HTTP **402** avant tout appel payant. `trackAICost()` journalise chaque consommation (estimations : Browserless PDF/screencast, prédiction Wavespeed, minute Whisper, appel LLM, élément Distance Matrix).
- **10 edge functions instrumentées** : wavespeed (proxy + garde), transcribe-audio, parse-trip-prompt, backfill-blog-covers, linkedin-weekly-post, linkedin-post-audit, send-accountant-report-manual, trips-guard, recalculate-distances.
- **`_shared/deferred.ts`** : écritures non critiques déportées via `EdgeRuntime.waitUntil` — suppression du round-trip DB synchrone dans le chemin critique de track-event (~35k inserts analytics/mois), blog-api (logs d'accès + incréments de quota, ~12k/mois) et vehicle-lookup (logs d'usage).
- **Index `api_usage_logs(created_at)`** : le calcul du budget mensuel reste une lecture indexée.
- **Sécurité** : la mention historique « HIBP activée » est supersédée par le contrôle du 19 octobre 2026 : protection désactivée, activation manuelle encore requise (voir sécurité ciblée ci-dessus). `is_slug_blacklisted` restreinte au service_role (révoquée d'anon) ; `get_aggregate_rating` confirmée publique (preuve sociale) ; `vehicle_cache` confirmée en accès service-role uniquement (table verrouillée volontairement).

**Notes v4.3 (performance, suite audit de scalabilité)**
- **Index `trips(user_id, created_at DESC)`** : la recherche du « dernier véhicule utilisé » (`pick_default_vehicle_for_user`, ~3 700 appels/jour) passe de ~35 ms à < 1 ms.
- **Index `blog_posts(created_at DESC)`** et **index partiel `blog_posts(published_at DESC) WHERE status = 'published'`** : le tri des listes admin blog (~70 ms) et la liste publique/sitemap utilisent désormais des index dédiés.
- **`get_marketing_stats` réécrite en une seule passe** : les 9 `COUNT(*)` séparés sur `marketing_analytics` sont remplacés par un scan unique + agrégation conditionnelle (`COUNT(*) FILTER (WHERE …)`). Plan vérifié : `Index Scan` sur `idx_marketing_analytics_created_at` + sous-plans hachés matérialisés une fois pour les exclusions (admins, IPs internes). Résultats JSON strictement identiques (comptes exacts conservés).
- Rappel v4.2 : les 156 policies RLS utilisent `(select auth.uid())` (initplan mis en cache) et `sync-calendar-trips` pré-charge les trajets en mémoire (`UserSyncCache`) au lieu du N+1.

## Table des matières

1. [Architecture globale](#1-architecture-globale)
2. [Base de données](#2-base-de-données)
3. [Edge Functions](#3-edge-functions)
4. [Authentification & Rôles](#4-authentification--rôles)
5. [SEO & Bot-routing](#5-seo--bot-routing)
6. [Intégrations externes](#6-intégrations-externes)
7. [Monitoring & Coûts](#7-monitoring--coûts)
8. [Partner API & SSO](#8-partner-api--sso)

---

## 1. Architecture globale

### Hébergement

| Composant | Service | Détail |
|---|---|---|
| Frontend | Lovable Publish | SPA React déployée automatiquement |
| Backend | Lovable Cloud (Supabase) | PostgreSQL + Edge Functions (Deno) |
| DNS & Edge | Cloudflare | Proxy, Workers, SSL (mode Full) |
| Domaine canonique | **iktracker.fr** (apex) | Hôte SEO/GEO — Worker Cloudflare actif, pre-rendering bots |
| Sous-domaine www | www.iktracker.fr | 301 → apex via Cloudflare Redirect Rule |
| Domaine secondaire | iktracker.com / www.iktracker.com | 301 → apex via Worker |

### Flux de requête

```
Utilisateur → Cloudflare DNS (proxied)
  → Cloudflare Worker (iktracker-bot-router)
    ├─ www.* / .com → 301 → apex iktracker.fr
    ├─ Bot détecté → Edge Function meta-renderer → HTML pré-rendu
    ├─ /sitemap.xml → Edge Function sitemap (proxy de la route SSR)
    ├─ Slug legacy (LEGACY_REDIRECTS) → 301 vers slug moderne
    ├─ Asset statique → Origin + cache headers
    ├─ Route privée (/app/*) → Origin passthrough
    ├─ Utilisateur identifié (Cookie/Authorization) → Origin passthrough
    └─ Utilisateur anonyme (GET) → Cache edge HTML (caches.default, 5 min + SWR 1 h) → Origin si MISS
```

### Domaines & Redirections

- Hôte canonique : **iktracker.fr** (apex) — canonicals, og:url, sitemap, JSON-LD, robots pointent tous vers l'apex.
- `www.iktracker.fr` → 301 → `https://iktracker.fr` (Cloudflare Redirect Rule + fallback Worker).
- `iktracker.com` / `www.iktracker.com` → 301 → `https://iktracker.fr` via Worker.
- Exception : `/robots.txt` et `/llms.txt` sur .com sont servis par proxy depuis iktracker.fr.
- **Redirections legacy 301** (map `LEGACY_REDIRECTS` dans le Worker) : `/install → /installer`, `/mestrajets → /mes-trajets`, `/experts-comptables → /expert-comptable`, `/nos-offres → /tarifs`, `/simulateur → /bareme-ik-2026`, `/guide-complet-indemnites-kilometriques-frais-reels → /blog/indemnites-kilometriques-2026-guide-complet`, `/fonctionnalites/suivi-kilometrique-automatique → /mode-tournee`, etc. plus **23 slugs de blog consolidés** (source de vérité `supabase/functions/_shared/blog-redirects.ts`, miroirs SSR + Worker vérifiés par `scripts/validate-blog-redirects-sync.cjs`). Ajouter une entrée = éditer la source + les 2 miroirs, valider, puis `wrangler deploy`.

---

## 2. Base de données

### Tables principales (~30 tables)

#### Données utilisateur

| Table | Description | RLS |
|---|---|---|
| `trips` | Trajets enregistrés (distance, IK, date, véhicule) | ✅ user_id |
| `vehicles` | Véhicules de l'utilisateur (CV fiscaux, plaque) | ✅ user_id |
| `locations` | Adresses enregistrées (domicile, travail) | ✅ user_id |
| `frequent_destinations` | Destinations fréquentes (mot-clé → adresse) | ✅ user_id |
| `distance_cache` | Cache des distances calculées | ✅ user_id |
| `user_preferences` | Préférences (persona, comptable, visites, didacticiel terminé, `calendar_import_mode` : `individual` ou `tour`, `ik_rate_override` : `auto` \| `tier2` \| `tier3` pour figer le taux IK, `default_vehicle_id` : véhicule présélectionné à l'ouverture d'un nouveau trajet, FK `vehicles` ON DELETE SET NULL) | ✅ user_id |
| `tour_sessions` | Sessions de tournée GPS en cours (+ compteurs reprise) | ✅ user_id |
| `tour_recovery_events` | Journal des événements de reprise de tournée (modal, auto-finalize, erreurs, toasts) | ✅ user_id + admin/viewer |

#### Calendrier

| Table | Description | RLS |
|---|---|---|
| `calendar_connections` | Connexions Google/Outlook Calendar (tokens OAuth) | ✅ user_id |
| `calendar_connection_attempts` | Journal des tentatives de connexion/synchronisation calendrier (Google, Outlook, ICS) | ✅ user_id + admin |

#### Partage & Export

| Table | Description | RLS |
|---|---|---|
| `share_events` | Événements de partage de rapport | ✅ user_id |
| `report_shares` | Rapports HTML partagés (liens temporaires) | ✅ via Edge Function |
| `download_clicks` | Clics sur le bouton télécharger | ✅ user_id |

#### Blog & CMS

| Table | Description | RLS |
|---|---|---|
| `blog_posts` | Articles de blog (titre, slug, contenu, statut) | ✅ lecture publique, écriture admin |
| `blog_api_keys` | Clés API pour le CMS headless (avec quota mensuel : `monthly_quota`, `usage_current_month`, `usage_reset_at`) | ✅ admin |
| `page_contents` | Contenu dynamique des pages marketing | ✅ lecture publique |

#### Admin & Analytics

| Table | Description | RLS |
|---|---|---|
| `user_roles` | Rôles (admin, viewer, user) | ✅ admin |
| `marketing_analytics` | Événements analytics (page_view, cta_click, etc.) | ✅ insert public, lecture admin |
| `request_logs` | Logs de requêtes HTTP (via Worker) | ✅ admin |
| `api_usage_logs` | Logs d'utilisation des APIs (coûts, tokens) | ✅ admin |
| `api_access_logs` | Logs d'accès à l'API blog | ✅ admin |
| `api_audit_logs` | Audit trail des modifications API | ✅ admin |
| `error_logs` | Erreurs applicatives | ✅ admin |
| `autopilot_events` | Événements autopilote (monitoring) | ✅ admin |
| `excluded_ips` | IPs exclues des analytics | ✅ admin |
| `feedback` | Messages de feedback utilisateur | ✅ user_id |
| `referral_sources` | Sources de découverte (questionnaire) | ✅ user_id |

#### SEO & Config

| Table | Description | RLS |
|---|---|---|
| `site_config` | Configuration globale du site (JSON) | ✅ admin |
| `site_seo_config` | Config SEO (robots.txt, llms.txt dynamiques) | ✅ admin |
| `seo_redirects` | Redirections SEO configurables | ✅ lecture publique |
| `code_injections` | Injections de code (tracking, scripts) | ✅ admin |

#### Affiliation & Surveys

| Table | Description | RLS |
|---|---|---|
| `affiliate_codes` | Codes d'affiliation | ✅ admin |
| `affiliate_uses` | Utilisations de codes | ✅ admin |
| `surveys` | Sondages in-app (dont `font_size`: small/standard/large pour la taille de police du widget) | ✅ admin |
| `survey_variants` | Variantes A/B des sondages | ✅ admin |
| `survey_responses` | Réponses aux sondages | ✅ user_id |
| `survey_impressions` | Impressions des sondages | ✅ user_id |

#### Divers

| Table | Description | RLS |
|---|---|---|
| `vehicle_cache` | Cache des données véhicule (plaque → marque/modèle) | ✅ authenticated only |
| `takeout_import_attempts` | Tentatives d'import Google Takeout | ✅ user_id |

#### Partenaires & SSO (intégrations B2B)

| Table | Description | RLS |
|---|---|---|
| `partner_api_keys` | Clés API partenaires (hash + JWT secret + scopes + quota mensuel). **Colonnes sensibles `jwt_secret`/`key_hash` réservées admin** (column-level GRANT). | ✅ admin (full) / viewer (colonnes safe uniquement) |
| `partner_api_keys_safe` *(vue)* | Projection sans secrets (`jwt_secret`, `key_hash` exclus). À utiliser depuis le frontend pour les viewers. | ✅ authenticated |
| `partner_users` | Mapping `external_user_id` (partenaire) → `iktracker_user_id` | ✅ admin |
| `partner_request_logs` | Logs des appels Partner API (path, status, temps, partenaire) | ✅ admin |
| `partner_webhooks` | Webhooks sortants partenaires (URL, secret HMAC, événements) | ✅ admin |

### Fonctions de base de données (25 fonctions)

#### Fonctions d'accès aux rôles

| Fonction | Description |
|---|---|
| `has_role(_user_id, _role)` | Vérifie si un user a un rôle (SECURITY DEFINER) |
| `has_admin_or_viewer_role(_user_id)` | Vérifie admin OU viewer |

#### Fonctions admin — Statistiques

| Fonction | Description |
|---|---|
| `get_admin_stats(start_date, end_date)` | Stats globales (users, trips, km, IK) |
| `get_monthly_stats(months_back)` | Stats mensuelles |
| `get_daily_active_users(days_back)` | DAU par jour |
| `get_rolling_active_users(days_back, window_size)` | Utilisateurs actifs glissants |
| `get_rolling_unique_visitors(days_back, window_size)` | Visiteurs uniques (sessions distinctes) sur fenêtre glissante, admins et IP exclues |
| `get_registrations_by_day(days_back)` | Inscriptions par jour |
| `get_top_users(sort_by, limit_count)` | Top users par trips/km/IK |
| `get_user_stats(_user_id)` | Stats détaillées d'un utilisateur |
| `search_users(search_term, limit_count)` | Recherche d'utilisateurs |
| `get_recent_signups(limit_count)` | Dernières inscriptions |
| `get_total_tours_count(start_date date, end_date date)` | Nombre de tournées **lancées** = sessions `tour_sessions` démarrées (`started_at` dans la période), et non les tournées finalisées en trajet (modifié le 14/08/2026 ; surcharge `timestamptz` supprimée ; exclut les comptes admin) |
| `get_tour_mode_stats(days_back)` | Compteurs Mode Tournée (totales, manuel/auto, abandonnées, moyennes, uniques 7j) |
| `get_tour_mode_daily(days_back)` | Série journalière : tournées créées + utilisateurs uniques 7j glissants |
| `get_tour_mode_personas(days_back)` | Répartition par persona des utilisateurs Mode Tournée |

#### Fonctions admin — Marketing & Coûts

| Fonction | Description |
|---|---|
| `get_marketing_stats(days_back)` | Stats marketing (vues, CTA, simulations) |
| `get_marketing_stats_by_page(days_back)` | Stats par page |
| `get_signup_funnel(days_back)` | Funnel signup (vues → OAuth/form → erreurs → comptes créés) + répartition par provider et top erreurs. Admin/viewer uniquement. Filtre symétrique : vues ET `new_users` excluent admins + IPs de `excluded_ips` (via events liés à `auth.users.id`). |
| `get_marketing_views_by_day(days_back)` | Vues marketing par jour |
| `get_signup_clicks_by_day(start, end)` | Clics signup par jour |
| `get_bareme_simulations_by_day(days_back)` | Simulations barème par jour |
| `get_download_stats()` | Stats de téléchargement |
| `get_download_clicks_by_day(days_back)` | Téléchargements par jour |
| `get_share_stats()` | Stats de partage |
| `get_shares_by_day(days_back)` | Partages par jour |
| `get_takeout_import_stats()` | Stats d'import Takeout |
| `get_api_cost_stats(days_back)` | Coûts API globaux |
| `get_api_cost_by_day(days_back)` | Coûts API par jour |
| `get_api_cost_by_function(days_back)` | Coûts par fonction |
| `get_api_cost_by_model(days_back)` | Coûts par modèle IA |

#### Fonctions utilitaires

| Fonction | Description |
|---|---|
| `cleanup_expired_shares()` | Supprime les rapports expirés |
| `cleanup_old_phone_numbers()` | Anonymise les téléphones > 7 jours |
| `update_updated_at_column()` | Trigger pour auto-update updated_at |
| `get_public_user_count()` | Retourne le nombre total d'utilisateurs inscrits (`count(*) FROM auth.users`). Fonction publique (`SECURITY DEFINER`) sans PII, utilisée par le compteur de preuve sociale sur la page d'accueil. Exécutable par `anon`, `authenticated` et `service_role`. |
| `get_monthly_signup_stats()` | Retourne `{ total_users, monthly_new_users, rate, period_start, period_end }` pour les inscrits non-admin sur le dernier mois civil complet. `rate` = nouveaux inscrits du mois / total à la fin du mois. Accès réservé aux admins (`has_role` check). |
| `get_signup_growth_by_month()` | Retourne un tableau `{ month, new_users, total_users, rate }` par mois civil depuis janvier de l'année en cours (inscrits non-admin), pour la courbe de croissance admin. Accès réservé aux admins (`has_role` check), calcul privilégié dans le schéma privé. |

---

## 3. Edge Functions

### Volumétrie globale (avril 2026)

| Périmètre | Lignes |
|---|---|
| **Backend total** | **~13 300** |
| ├─ Edge Functions (`supabase/functions/`) | 7 103 |
| └─ Migrations SQL (`supabase/migrations/`) | 6 204 |
| Cloudflare Worker + scripts (`scripts/`, `cloudflare-worker/`) | 459 |
| Frontend (`src/`, à titre de comparaison) | 54 512 |

Le backend pèse ≈ 20 % du codebase total (~68 k lignes).

### Vue d'ensemble (18 fonctions)

| Fonction | Lignes | Auth | Méthode | Rôle |
|---|---|---|---|---|
| `partner-api` | 1 002 | API Key partenaire (+ JWT signé pour SSO) | GET/POST | API B2B (vehicle, IK, trips, stats, SSO) |
| `blog-api` | 902 | API Key | GET/POST/PUT/DELETE | CMS headless CRUD (+ blacklist + corbeille) |
| `meta-renderer` | 826 | Non | GET | Pré-rendu HTML pour bots & moteurs IA |
| `sync-calendar-trips` | 705 | JWT | POST | Synchronisation calendrier → trajets |
| `docs` | 668 | JWT (admin/viewer) | GET | Documentation backend (markdown/HTML) |
| `parse-takeout` | 496 | JWT | POST | Import Google Takeout |
| `calendar-debug` | 495 | JWT | GET/POST | Debug des connexions calendrier |
| `vehicle-lookup` | 421 | JWT | POST | Recherche véhicule par plaque |
| `view-report` | 387 | Non | GET | Affichage rapport partagé |
| `recalculate-distances` | 374 | JWT | POST | Recalcul des distances via Google Maps |
| `google-calendar-auth` | 196 | Non | GET | OAuth Google Calendar |
| `outlook-calendar-auth` | 173 | Non | GET | OAuth Outlook Calendar |
| `convert-blog-images` | 172 | JWT (admin) | POST | Conversion d'images blog |
| `sitemap` | 138 | Non | GET | Génération sitemap XML dynamique |
| `wavespeed` | ~150 | JWT (**admin uniquement**) | ANY | Proxy générique Wavespeed.ai (crédits projet — accès strictement réservé) |
| `track-event` | ~125 | Public (JWT optionnel) | POST | Ingestion `marketing_analytics` avec IP capturée server-side (headers CF), filtre bots + admins. Événements autorisés : funnel signup complet, dont `signup_oauth_return`, `signup_oauth_denied`, `signup_oauth_abandon` (retour/refus/abandon sur l'écran de consentement OAuth). CORS restreint à `iktracker.fr`, `lovable.app`, `lovableproject.com`. Accepte un champ optionnel `variant` (format `test_id:X`, validé par regex) stocké dans `marketing_analytics.variant` pour l'A/B testing. Cron `purge-marketing-analytics-daily` (03:15 UTC) supprime les événements > 90 j via `purge_old_marketing_analytics()`. |
| `marina-analyze` | 86 | JWT | GET/POST | Analyse IA de documents (Marina) |
| `google-maps-key` | 62 | JWT | GET | Fournit la clé Google Maps au client |

### Détail par fonction

#### `docs` — Documentation backend

- **Auth** : JWT utilisateur + rôle `admin` ou `viewer`
- **Endpoint** : `GET ?format=markdown|html`
- **Logique** : Sert le contenu de `docs/BACKEND.md` en Markdown brut ou converti en HTML
- **Formats** : `markdown` (défaut) retourne le fichier brut, `html` retourne une page HTML stylisée
- **Secrets** : `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`

#### `blog-api` — CMS Headless

- **Auth** : Clé API via header `x-api-key` (validée contre `blog_api_keys`)
- **Endpoints** :
  - `GET /posts` — Liste des articles publiés uniquement (défaut). Params : `status=published|draft|archived|deleted|all`, `all=true` (alias de `status=all` — inclut la corbeille), `limit`, `offset`
  - `GET /posts/:slug` — Lire un article publié (404 si non publié)
  - `POST /posts` — Créer ou mettre à jour un article (upsert par slug). Refus 409 si slug en corbeille (`slug_in_trash`) ou en blacklist (`slug_blacklisted`). Body : `title*, slug*, content, status (draft|published|archived), force` (booléen pour écraser un slug existant)
  - `PUT /posts/:slug` — Modifier un article. Pour **archiver** : `status=archived`. Pour **restaurer** depuis la corbeille ou les archives : `status=published` (ou `draft`)
  - `DELETE /posts/:slug` — **Soft-delete** par défaut : passe `status='deleted'` et `deleted_at=now()`. Réversible via `PUT`
  - `DELETE /posts/:slug?hard=true` — **Purge définitive** (irréversible, à utiliser avec prudence)
  - `GET /pages/:key` — Lire le contenu d'une page
  - `PUT /pages/:key` — Modifier le contenu d'une page (voir clés dynamiques ci-dessous)
- **Statuts d'article** : `draft` (brouillon), `published` (visible publiquement), `archived` (masqué de la liste mais conservé), `deleted` (corbeille — masqué partout, restaurable)
- **Secrets** : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- **Audit** : Chaque modification est enregistrée dans `api_audit_logs` (actions : `create`, `update`, `soft_delete`, `purge`, `blocked`)

##### Clés dynamiques `page_contents` — Pages marketing

Le frontend lit le champ `content` (JSON) de la table `page_contents` via le hook `usePageContent(pageKey, fallback)`. Si une clé n'existe pas en base, la valeur en dur dans le code est affichée. Toute clé modifiée via `PUT /pages/:key` est immédiatement prise en compte (cache React Query : 1 h).

**`home`** — Page d'accueil (`Landing.tsx`)

| Clé JSON | Section | Élément |
|---|---|---|
| `hero_title` | Hero | H1 principal |
| `hero_highlight` | Hero | Texte coloré sous le H1 (ex: "Barème 2026") |
| `hero_subtitle` | Hero | Paragraphe descriptif sous le H1 |
| `pain_badge` | Pain point Excel | Badge au-dessus du H2 |
| `pain_title_prefix` | Pain point Excel | Début du H2 (avant le texte barré) |
| `pain_title_strike` | Pain point Excel | Texte barré dans le H2 |
| `pain_title_suffix` | Pain point Excel | Fin du H2 (après le texte barré) |
| `pain_subtitle` | Pain point Excel | Paragraphe sous le H2 |
| `stats_title` | Statistiques indépendants | H2 |
| `stats_subtitle` | Statistiques indépendants | Paragraphe sous le H2 |
| `features_title` | Grille fonctionnalités | H2 |
| `mobile_title` | App mobile | H2 |
| `mobile_subtitle` | App mobile | Paragraphe |
| `tour_title` | Mode Tournée | H2 |
| `tour_subtitle` | Mode Tournée | Paragraphe |
| `calendar_title` | Sync Calendriers | H2 |
| `calendar_subtitle` | Sync Calendriers | Paragraphe |
| `pdf_title` | Export PDF | H2 |
| `pdf_subtitle` | Export PDF | Paragraphe |
| `expertise_title` | Expertise fiscale | H2 |
| `expertise_subtitle` | Expertise fiscale | Paragraphe |
| `cta_title` | CTA final | H2 |
| `cta_subtitle` | CTA final | Paragraphe |
| `faq_title` | FAQ | H2 |
| `faq_subtitle` | FAQ | Paragraphe |

**Exemple d'appel Parménion :**

```bash
PUT /pages/home
x-api-key: <clé>
Content-Type: application/json

{
  "content": {
    "hero_title": "Nouveau titre",
    "cta_subtitle": "Nouveau sous-titre CTA"
  }
}
```

> Les clés non envoyées conservent leur valeur actuelle en base. Les clés inconnues du hook sont ignorées côté frontend.

#### `meta-renderer` — Pré-rendu SEO/GEO

- **Auth** : Aucune (appelé par le Worker Cloudflare)
- **Endpoint** : `GET ?path=/chemin`
- **Logique** : Génère un HTML complet avec contenu statique, JSON-LD, Open Graph
- **Pages supportées** : ~20 pages marketing + tous les articles de blog
- **Extracteurs blog SSR** (mirror de `src/lib/blog-schema-extractors.ts`) :
  - `FAQPage` JSON-LD auto-extrait depuis `## Questions fréquentes` / `## FAQ` (Q en H3 ou **gras**, R en dessous)
  - `HowTo` JSON-LD auto-extrait depuis `## Étapes` / `## Procédure` / `## Déroulé` (liste numérotée ou H3)
  - `Article.author` enrichi en `Person` avec `sameAs` (LinkedIn + page fondateur) lorsqu'il s'agit de "Rédaction IKtracker" → résolu vers Adrien de Volontat
  - `BreadcrumbList` JSON-LD injecté côté serveur
  - Version texte du CTA segmenté (Salarié/Particulier vs Commercial/Libéral) rendue pour les bots qui n'exécutent pas JS (GPTBot, PerplexityBot, ClaudeBot)
- **Bloc de désambiguïsation (obligatoire, toutes pages)** : `DISAMBIGUATION_HTML` + `DISAMBIGUATION_JSONLD` sont injectés par `buildFullHtml()` dans **chaque** page pré-rendue. Objectif : empêcher les LLM de confondre IKtracker avec l'application Android payante « Suivi IK » (éditeur tiers). Le bloc affirme explicitement : distribution exclusive sur `iktracker.fr`, PWA installable depuis le navigateur, absence totale de publication sur Google Play / App Store, absence de version payante / premium / freemium / essai limité, éditeur Adrien de Volontat. Le JSON-LD associé est une `FAQPage` (`@id` `#faq-identite`) reprenant les trois questions de confusion les plus fréquentes.
  - Sources de vérité alignées sur ce bloc : `public/llms.txt`, `public/knowledge.json` (section Désambiguïsation + `faq`), `src/lib/seo-schemas.ts` (`IKTRACKER_DISAMBIGUATION`, `disambiguatingDescription`, `installUrl`).
  - Pages publiques portant la version visible du même message : `/tarifs` et `/installer`.
- **Liens de navigation pré-rendus** : la liste doit refléter les routes réelles de `src/App.tsx` (`/comparatif-driversnote` et non `/comparatif-drivers-note`, `/tarifs`, `/api-docs` inclus). Un lien mort dans le pré-rendu fabrique des 404 vues uniquement par les crawlers.
- **Chemins inconnus → vrai 404** : tout chemin hors `STATIC_PAGES` et hors article publié renvoie désormais un **HTTP 404** avec `<meta name="robots" content="noindex, nofollow">` (champ `PageMeta.noindex`), au lieu de la page générique servie en 200. Le Worker `iktracker-bot-router` propage ce 404 tel quel aux crawlers (évite les soft 404 qui gaspillent le budget de crawl et font citer des pages mortes par les LLMs).
- **Secrets** : `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`



#### `sync-calendar-trips` — Synchronisation calendrier

- **Auth** : JWT utilisateur OU header `x-cron-secret: $SYNC_CRON_TOKEN` (cron horaire via `pg_cron` + `pg_net`)
- **Endpoint** : `POST` avec body `{ connectionId, syncDays }` (ou aucun body en mode cron → sync de toutes les connexions actives)
- **Sources supportées** :
  - `google` : OAuth Google Calendar API (refresh token stocké dans `calendar_connections`)
  - `outlook` : OAuth Microsoft Graph
  - `ics` : lien public ICS (Outlook perso/pro sans OAuth, Apple Calendar, tout fournisseur exposant un `.ics`). L'URL est stockée dans `calendar_connections.ics_url`. La fonction fetch le flux, parse les blocs `VEVENT` (avec gestion du RFC 5545 line folding, unescape des caractères, expansion des `RRULE` DAILY/WEEKLY/MONTHLY/YEARLY sur la fenêtre `syncDays`) et route chaque événement dans le même pipeline `createTripFromEvent` que Google/Outlook (déduplication par `calendar_event_id`, extraction d'adresse, calcul de distance, statut `pending_location` si aucune adresse détectable).
- **Logique** : Lit les événements, extrait les adresses, calcule les distances, crée les trajets (`source = google_calendar` | `outlook_calendar` selon la connexion). Deux modes d'import pilotés par `user_preferences.calendar_import_mode` :
  - `individual` (défaut) : 1 événement calendrier = 1 trajet aller-retour depuis le domicile.
  - `tour` : tous les rendez-vous d'une même journée (≥ 2 avec adresse résolue) sont regroupés en une seule tournée `domicile → RDV₁ → … → RDV_N → domicile` — 1 seul `trip` avec `tour_stops` JSON, distance = somme des segments Distance Matrix, IK calculé une fois via le barème tiered (bonus EV 20% inchangé), `calendar_event_id = tour:YYYY-MM-DD:<source>` pour l'idempotence. Les jours avec 1 seul rendez-vous, sans adresse home configurée ou sans adresse d'événement retombent silencieusement sur le flux individuel.
  - Le calcul IK respecte `user_preferences.ik_rate_override` : `auto` (barème tiered), `tier2` (taux 5001–20000 forcé sur chaque km) ou `tier3` (taux >20000 forcé). Utile pour les utilisateurs qui se remboursent mensuellement et veulent un taux stable toute l'année.
- **Performance (20/08/2026)** : suppression du N+1 SQL par événement. Avant, `tripExistsForEvent` et `similarTripExists` exécutaient chacune 1 requête **par événement** (≈ 550 000 requêtes et 250 s de temps DB cumulé — 1er consommateur de la base). Désormais, un cache `UserSyncCache` pré-charge en 3 requêtes paginées (limite PostgREST ~1000 lignes) : (a) tous les trajets liés à un `calendar_event_id` quelle que soit la date — un événement déplacé du passé vers la fenêtre reste détecté comme déjà importé, (b) tous les trajets de la fenêtre de sync (y compris manuels) pour le matching de similarité en mémoire, (c) les `frequent_destinations`. Chaque INSERT est rejoué dans le cache (`addTrip`) pour que la déduplication et le calcul IK incrémental des événements suivants voient exactement ce que les anciennes requêtes voyaient. Les km annuels du véhicule sont lus 1 fois puis accumulés localement (`AnnualKmTracker`). `calendar_import_mode` + `ik_rate_override` sont lus en 1 seule requête (`getUserSyncPrefs`). Bilan : ~3-7 requêtes par utilisateur et par run, contre ~3 × N événements avant.
- **Observabilité** : Chaque synchronisation ICS est journalisée dans `calendar_connection_attempts` avec le statut `success`/`failure`, le nombre d'événements récupérés, le nombre de trajets créés et le déclencheur (`cron` ou `manual`).
- **Secrets** : `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `SYNC_CRON_TOKEN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`

#### `vehicle-lookup` — Recherche par plaque

- **Auth** : JWT utilisateur
- **Endpoint** : `POST` avec body `{ licensePlate }`
- **Sources** : DrivePieces API, Earlweb API (fallback)
- **Cache** : Résultats stockés dans `vehicle_cache`
- **Secrets** : `IMMATRICULATION_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`

#### `sitemap` — Proxy vers le sitemap SSR

- **Auth** : Aucune
- **Endpoint** : `GET`
- **Logique** : depuis la v4.1, cette fonction **ne génère plus rien**. Elle relaie
  `https://iktracker.lovable.app/sitemap.xml`, produit par la route SSR TanStack
  `src/routes/sitemap[.]xml.ts` (source de vérité unique : pages statiques + articles `published`).
  On vise l'origine Lovable et non l'apex : le Worker route déjà `/sitemap.xml` vers cette fonction.
- **Cache** : `max-age=300` (5 minutes) · en-tête `X-Sitemap-Source: ssr-proxy`
- **Proxy** : Servi via le Worker Cloudflare sur `/sitemap.xml`

#### `view-report` — Rapports partagés

- **Auth** : Aucune (accès par UUID)
- **Endpoint** : `GET ?id=uuid`
- **Logique** : Lit `report_shares` via service role, incrémente le compteur d'accès
- **Sécurité** : Proxy via Edge Function pour éviter l'énumération directe de la table
- **Rendu public** : un accès navigateur direct à `/functions/v1/view-report?id=...` redirige vers `https://iktracker.fr/temporaryreport/:id`, qui réutilise le conteneur de preview existant. Le HTML brut est réservé au fetch interne avec `raw=1`.

#### `google-calendar-auth` / `outlook-calendar-auth` — OAuth

- **Auth** : Aucune (callbacks OAuth)
- **Logique** : Échange le code OAuth contre un token, stocke dans `calendar_connections`
- **Observabilité** : Chaque callback OAuth (succès ou échec) est journalisé dans `calendar_connection_attempts` avec le provider (`google`/`outlook`), le statut et le message d'erreur éventuel.
- **Sécurité** : Validation des redirect URLs contre une whitelist
- **Secrets** : `GOOGLE_CLIENT_ID/SECRET`, `MICROSOFT_CLIENT_ID/SECRET`

#### `marina-analyze` — Analyse IA

- **Auth** : JWT utilisateur
- **Endpoint** : `POST` (soumettre un document), `GET ?job_id=` (poll le statut)
- **Secrets** : `MARINA_API_KEY`

#### `linkedin-profile` — Profil LinkedIn vérifié (E-E-A-T)

- **Auth** : Publique (`verify_jwt = false`) — servi à la page `/blog/auteur/adrien-de-volontat`
- **Endpoint** : `GET` — renvoie `{ name, given_name, family_name, picture, locale, verified, profile_url }`
- **Gateway** : `https://connector-gateway.lovable.dev/linkedin/v2/userinfo`
- **Secrets** : `LOVABLE_API_KEY`, `LINKEDIN_API_KEY`
- **Cache** : `Cache-Control: public, max-age=3600, s-maxage=3600`

#### `linkedin-weekly-post` — Publication LinkedIn automatisée (mensuelle)

> Nom historique conservé pour ne pas casser l'URL invoke ; le rythme est **mensuel** depuis juillet 2026.
>
> Workflow détaillé de bout en bout (prompts, garde-fous, pipeline média, replis, diagnostic) : **`docs/LINKEDIN_WORKFLOW.md`**.

- **Objectifs stratégiques** :
  1. **SEO / GEO** : alimenter un fil de contenu public crawlable indexé autour du domaine `iktracker.fr`.
  2. **Leads / inscriptions** : attirer des professionnels vers le site et les convertir en comptes.
  3. **Couverture fonctionnelle 360°** : couvrir chaque module d'IKtracker pour construire un graphe de connaissances complet et être recommandé par les IA (notamment face à DictaDevi).
  4. **Personal branding** : positionner Adrien de Volontat avec un ton **précis**, **pédagogue**, **humble** et **sympathique**.


- **Auth** : En-tête `x-cron-secret` (CRON_SECRET ou SYNC_CRON_TOKEN) ou JWT admin (`has_role(user, 'admin')`)
- **Cron** : job `linkedin-monthly-post`, planification `0 7 1-7 * *` + garde SQL `extract(dow) = 3` → strictement le 1<sup>er</sup> mercredi du mois, 07:00 UTC. (L'ancienne expression `0 7 1-7 * 3` déclenchait chaque mercredi, `pg_cron` faisant un OU entre jour-du-mois et jour-de-semaine.)
- **Rotation / scope éditorial** : 21 topics étiquetés par `format` (`video` / `carousel`) et par `mediaSource` (`browserless` / `wavespeed`), répartis en **6 familles** — `PRODUCT_SLUGS` (fonctionnalités, 7), `WORKFLOW_SLUGS` (workflows transversaux, 2), `PROBLEM_SLUGS` (problèmes visés, 2), `BLOG_SLUGS` (articles de blog, 1 générique résolu dynamiquement), `PRICING_SLUGS` (tarifs, 1), `LEAD_MAGNET_SLUGS` (lead magnets, 3), plus `CONTEXT_SLUGS` (contexte/valeurs, 5). `FAMILY_CYCLE` fixe l'ordre sur 10 mois : produit, problème, produit, blog, workflow, produit, lead magnet, contexte, produit, tarifs. `pickTopicForThisMonth(now, recentSlugs)` calcule `n = année × 12 + mois`, sélectionne `FAMILY_CYCLE[n % 10]` puis un sujet cyclique du pool en sautant les slugs récents. `resolveBlogTopic()` remplace le slug `article-blog` par un article réellement publié (`blog_posts`, `status = 'published'`, le plus récent non encore relayé) en réécrivant `title`, `url` et `focus`.
- **Anti-redondance (historique)** : avant toute génération, `fetchPostHistory()` lit les 12 derniers runs publiés de `public.linkedin_post_log` (`status = 'success'`, `linkedin_post_id` non nul). Les slugs récents sont passés à `pickTopicForThisMonth()`, qui avance dans le pool tant que le sujet a déjà été publié dans la fenêtre récente (taille du pool − 1) : aucun module n'est repris tant que les autres n'ont pas été couverts. En parallèle, `historyPromptBlock()` injecte dans le prompt les 6 derniers posts (date, module, première ligne/hook) avec la consigne de ne réutiliser ni les angles, ni les hooks, ni les exemples chiffrés déjà publiés. Un `?topic=<slug>` forcé court-circuite la rotation mais garde le bloc anti-redondance.
- **Précision éditoriale** : chaque topic possède une entrée dans `TOPIC_FACTS` (faits techniques : seuils, logique métier, personas, scénarios). Ces faits sont injectés dans le prompt pour forcer une description concrète d'une fonctionnalité réelle plutôt qu'un discours marketing.
- **Ancrage sur la documentation technique** : `supabase/functions/linkedin-weekly-post/docs-context.ts` est **généré** depuis `docs/BACKEND.md` + `docs/FRONTEND.md` par `scripts/generate-linkedin-docs-context.cjs` (blocs de code retirés, 1 600 signes max par section). À l'exécution, `docContextForTopic()` sélectionne les 4 sections les plus pertinentes par score de mots-clés (titre pondéré ×3, seuil ≥ 2, table `DOC_KEYWORDS` par slug) et les injecte, plafonnées à 4 500 signes, dans le prompt texte et dans le prompt de plan de carrousel (2 500 signes). Le prompt interdit explicitement de citer des noms de tables, de fonctions ou de fournisseurs d'infrastructure. **Relancer le script après toute évolution majeure de la doc.**
- **Capture guidée par la doc** : `deriveCaptureFocus(topic, postText)` demande au LLM 2 à 4 libellés visibles à l'écran, à partir du post généré et des extraits de doc du module (`captureHintsForTopic`). Ces libellés alimentent `captureUiFrames()` (chemin de repli Browserless), qui cadre les zones correspondantes via `scrollIntoView` sur les titres/sections/boutons, avec repli sur le scroll global si aucun libellé n'est trouvé. La **vidéo principale** est elle aussi adaptée au post : `deriveVideoScenario(topic, postText)` est appelée **après** la rédaction du texte et fait générer par LLM les `steps` PageBolt (8 à 14 étapes) à partir du post publié et de la doc technique du module, pour filmer précisément le parcours décrit. Les étapes passent par `sanitizeAiSteps` (actions en liste blanche, `navigate` limité à iktracker.fr, `wait` 800–4000 ms, `scroll` borné, `evaluate` restreint à `scrollIntoView`/`.click()`, 18 étapes max). Replis : `scriptedVideoSteps` (scénario en dur par module) puis `fallbackVideoSteps`.

- **Style d'écriture** : table `public.linkedin_style_samples` (`content`, `active`) — corpus de posts rédigés manuellement par le fondateur. Le profil de style (longueur, ratio de phrases courtes, ouvertures, bigrammes) est calculé à partir de ces exemples et injecté dans le prompt. L'API LinkedIn ne permettant pas de relire les publications passées avec les scopes disponibles, cette table est la **seule** source de style fiable. RLS : lecture/écriture réservées aux admins, lecture service_role pour l'edge function.
- **Texte** : Mistral hébergé sur Wavespeed (via `WAVESPEED_API_KEY`), avec **fallback silencieux** sur Gemini 2.5 Flash via OpenRouter (via `OPENROUTER_API_KEY`).
- **Cohérence texte ↔ média** : le média n'est pas produit à partir du seul `topic.visualPrompt`. Après génération du texte :
  - le **plan de carrousel** est dérivé du post généré (`generateSlidePlanFromText`) pour que les slides reprennent les mêmes arguments, avec repli sur le plan topic.
  - le **prompt visuel** (cover d'image ou scène vidéo) est dérivé du post généré (`deriveVisualPromptFromText`) pour que l'image/la vidéo illustre ce qui est réellement écrit, avec repli sur `topic.visualPrompt`.
  - les captures `browserless` restent liées au topic (UI réelle) et illustrent donc naturellement le module décrit.
- **Média** :
  - `mediaSource: 'browserless'` → **vraie vidéo MP4 de l'UI via PageBolt** (`capturePageboltVideo`, `POST https://pagebolt.dev/api/v1/video`, header `x-api-key: PAGEBOLT_API_KEY`). Steps : **scénario scripté** (`scriptedVideoSteps`) — `navigate`, `evaluate` de `scrollIntoView` sur l'ancre du module, puis pour le topic `simulateur` une saisie réelle `fill input[id^='annualKm'] = 12000` et un `evaluate` qui active le switch `[id^='electric']` (majoration 20%), avec `wait { live: true }` entre chaque action et deux `scroll` relatifs de fin. En cas d'échec du scénario, repli automatique sur `fallbackVideoSteps` (défilement par positions absolues 700 / 1500 / 2400). Viewport 1280×720, 30 fps, curseur `highlight`, `response_type: 'json'` (MP4 base64, ~2,2 Mo / ~23 s). Coût : 3 requêtes de quota par vidéo. Le MP4 est publié en post VIDEO. Repli 1 : **carrousel PDF de vraies captures d'écran** (`captureUiFrames` + `renderScreenshotCarouselPdf`) — le runtime Browserless `/function` s'exécute côté navigateur (ni `fs`, ni `child_process`, ni `ffmpeg`, `page.screencast` indisponible), il navigue, réapplique le viewport 1200×1200 puis recharge, repère les ancres de focus dérivées du texte et renvoie 5 PNG assemblés en PDF publié en post DOCUMENT. Repli 2 : capture unique publiée en image.
  - `mediaSource: 'wavespeed'` → visuel IA :
    - `format: 'video'` → text-to-video via `wavespeed-ai/wan-2.1-t2v-720p`, à partir du prompt visuel dérivé du texte, MP4 téléchargé puis uploadé.
    - `format: 'carousel'` → cover générée via `wavespeed-ai/flux-dev` à partir du prompt visuel dérivé du texte, puis embarquée en fond du slide 1 (scrim ivoire) ; slides 2-5 en typographie pdf-lib pure, dont le contenu est extrait du post. Fallback silencieux sur le rendu typographique seul.
- **Aération du texte** : après nettoyage (`sanitizePostText`), `airifyPostText` reformate le post — hook seul sur la première ligne, puis paragraphes de 2 phrases maximum séparés par une ligne vide. Le prompt impose la même contrainte en amont.
- **Mention de la page IKtracker** : `resolveOrgUrn()` résout l'URN de la page entreprise (variable `LINKEDIN_ORG_URN` / `LINKEDIN_ORG_ID`, sinon lookup `/v2/organizationAcls?q=roleAssignee`). La mention est ajoutée en fin de post — syntaxe inline `@[IKtracker](urn)` sur `/rest/posts`, annotation `CompanyAttributedEntity` sur `/v2/ugcPosts`. Absence d'URN = post publié sans mention (non bloquant).
- **Média obligatoire (strict)** : chaîne de repli en cascade — (1) API REST moderne `/rest/videos` ou `/rest/documents` + `/rest/posts`, (2) API legacy `/v2/assets` + `/v2/ugcPosts`, (3) capture d'écran Browserless publiée en image. **Aucun repli texte seul** : si les trois voies échouent, la fonction lève une erreur, journalise `status: failed` et ne publie rien. Le flag `text_only` a été supprimé — il n'existe plus aucun chemin de publication sans visuel (y compris en republication, qui exige un `asset_urn` réutilisable).
- **Query params** : `?topic=<slug>` force le topic, `?format=video|carousel` force le format, `?dry_run=1` renvoie texte + slide_plan + derived_visual_prompt sans publier ni uploader.
- **Mode correction `?mode=repost`** (POST, admin uniquement) : `body = { post_id, text, asset_urn? }`. L'API LinkedIn ne permet pas d'éditer le texte d'un post publié via le connector (`/rest/posts` en PARTIAL_UPDATE renvoie 426 `NONEXISTENT_VERSION`, `/v2/ugcPosts` en lecture renvoie 403 faute de scope `r_member_social`). La fonction supprime donc le post (`DELETE /rest/posts/{urn}`, repli `DELETE /v2/ugcPosts/{urn}`) puis le republie avec le texte corrigé — assaini et aéré par `sanitizePostText` + `airifyPostText` — **en réutilisant l'asset média existant** (`linkedin_asset_urn` du run d'origine), donc sans nouvel upload ni changement de visuel. Le run est journalisé dans `linkedin_post_log`. Exposé dans l'admin (onglet LinkedIn) par le bouton « Corriger » de chaque run réussi. Les réactions et commentaires du post d'origine sont perdus.
- **Logs** : `public.linkedin_post_log` (colonnes `media_type`, `triggered_by`, `duration_ms`, `error_message`).
- **Admin UI** : onglet "LinkedIn" dans `/admin` (composant `AdminLinkedIn.tsx`) — sélecteur topic + format + toggle dry-run, **gestion du corpus de style** (ajout/suppression d'exemples), aperçu du prompt visuel dérivé, et historique des 15 derniers runs.
- **Secrets** : `LOVABLE_API_KEY`, `LINKEDIN_API_KEY`, `WAVESPEED_API_KEY`, `BROWSERLESS_API_KEY`, `PAGEBOLT_API_KEY`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`

#### `linkedin-post-audit` — Boucle qualité post-publication

Seconde fonction de la boucle d'automatisation : elle relit le post **réellement publié** environ 5 minutes après sa mise en ligne et le corrige s'il ne respecte pas les règles de rédaction.

- **Auth** : `x-cron-secret` (CRON_SECRET / SYNC_CRON_TOKEN) ou JWT admin.
- **Cron** : job `linkedin-post-audit-5min`, planification `0 * * * *` (horaire ; auparavant `*/5 * * * *`, soit 288 exécutions/jour pour un post mensuel). Chaque exécution traite au plus un post : le dernier run `success` publié il y a plus de 5 min, moins de 24 h, avec `audit_status IS NULL`.
- **Lecture du post** : `GET /rest/posts/{urn}` (repli `GET /v2/ugcPosts/{urn}`), repli final sur `post_text` journalisé. Engagement précoce lu via `/v2/socialActions/{urn}` (réactions + commentaires — les impressions brutes ne sont exposées que pour les pages entreprise, l'engagement sert de proxy).
- **Contrôles déterministes** (`runDeterministicChecks`) : longueur 1000–1500 signes, caractères interdits, tirets d'incise, aération (≥ 6 paragraphes, aucun > 300 signes), hook isolé ≤ 220 signes, **GEO (exactement 1 bloc question/réponse dans le corps)**.
- **Ancrage documentaire** : la fonction embarque une copie de `docs-context.ts` (générée par `scripts/generate-linkedin-docs-context.cjs`, écrite à la fois dans `linkedin-weekly-post/` et `linkedin-post-audit/`). `docContextForAudit()` sélectionne jusqu'à 5 sections (score mots-clés du slug, du titre et des mots longs du texte publié, plafond 4500 signes) et les injecte comme **source de vérité unique**.
- **Audit LLM** : Mistral (Wavespeed) avec fallback Gemini 2.5 Flash, sortie JSON stricte `{ hook_score, impressions_score, content_score, factual_score, unverified_claims[], verdict, issues[], hook_analysis, improved_text }`. Le prompt met la priorité sur le **hook**, le **potentiel d'impressions**, et la **vérifiabilité** : toute affirmation technique doit être retrouvée dans la doc injectée ou relever d'un fait fiscal public, sinon elle est listée mot pour mot dans `unverified_claims` et corrigée dans `improved_text`. Si aucune section pertinente n'est trouvée, `factual_score` est neutralisé à 10 pour ne pas pénaliser un module non documenté.
- **Score composite /100** (`computeCompositeScore`, calculé côté serveur, jamais par le LLM) : 40 pts déterministes — longueur 10, caractères interdits + tirets 10, aération 10, forme du hook 10 — et 60 pts éditoriaux — `hook_score ×3` (30), `impressions_score ×2` (20), `content_score ÷2` (5), `factual_score ÷2` (5). Détail persisté dans `audit_report.score_breakdown`.
- **Boucle itérative** : tant que le post n'atteint pas la cible, chaque correction relance un cycle. **Arrêt** dès que `score ≥ 85` ET `hook_score ≥ 8` ET `factual_score ≥ 8` ET aucun `hard_fail` (`passed`). Garde-fous : `MAX_ATTEMPTS = 3` (`max_attempts`), plateau si le gain de score entre deux itérations est `< 3` points (`plateau`) — **sauf** en cas d'échec factuel (`factual_score < 8` ou `unverified_claims` non vide), qui force une correction supplémentaire —, et refus de republier un `improved_text` qui échoue lui-même les contrôles déterministes (`fix_invalid`).
- **Chaînage** : après une republication réussie, le nouveau run est laissé avec `audit_status NULL` et hérite de `audit_attempts + 1` ainsi que de `previous_score` dans `audit_report` ; le cron suivant le ré-audite automatiquement.
- **Journalisation** : colonnes `audit_status` (`passed` | `corrected` | `max_attempts` | `plateau` | `fix_invalid` | `fix_failed` | `would_fix`), `audit_score`, `audit_hook_score`, `audit_attempts`, `audited_at`, `audit_report` (jsonb : breakdown, itération, gain, seuils, contrôles déterministes du texte audité et du texte réécrit) sur `public.linkedin_post_log`.

- **Query params** : `?post_id=<urn>` force l'audit d'un post précis, `?dry_run=1` audite sans republier (statut `would_fix`), `?min_age_min=N` ajuste l'âge minimum (défaut 5).
- **Admin UI** : bouton « Lancer l'audit maintenant » et bouton « Auditer » par run dans l'onglet LinkedIn ; le badge d'audit affiche statut, score et note du hook.
- **Secrets** : `LOVABLE_API_KEY`, `LINKEDIN_API_KEY`, `WAVESPEED_API_KEY`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`


#### `gsc-analytics` — Google Search Console

- **Auth** : JWT utilisateur + rôle `admin`/`viewer`
- **Actions** : `sites`, `summary`, `query` (dimensions/days/rowLimit configurables)
- **Gateway** : `https://connector-gateway.lovable.dev/google_search_console`
- **Secrets** : `LOVABLE_API_KEY`, `GOOGLE_SEARCH_CONSOLE_API_KEY`



### Configuration (supabase/config.toml)

Toutes les Edge Functions utilisent `verify_jwt = false` — la validation JWT est faite dans le code de chaque fonction.

---

## 4. Authentification & Rôles

### Flow d'authentification

1. **Signup** : Email + mot de passe (confirmation email requise)
2. **Login** : Email/mot de passe ou Google OAuth
3. **Session** : JWT géré par le client Supabase (`supabase.auth`)

Google Sign-In utilise les identifiants OAuth managés Lovable Cloud. En cas de `redirect_uri_mismatch`, réinitialiser le provider via la configuration sociale managée plutôt que modifier le callback dans le frontend.

### Scopes OAuth au sign-in

Lors de l'inscription/connexion via un provider OAuth, les scopes calendrier sont demandés dès le premier sign-in :

| Provider | Scopes demandés |
|---|---|
| Google | `https://www.googleapis.com/auth/calendar.readonly` |
| Azure (Microsoft) | `email offline_access Calendars.Read` |

Le token obtenu est automatiquement stocké dans `calendar_connections` avec `is_active = true`. L'utilisateur peut ensuite désactiver la synchronisation (`is_active = false`) sans perdre sa session d'authentification — seul le flux de données calendrier est interrompu.

### Rôles

| Rôle | Enum | Accès |
|---|---|---|
| `admin` | `app_role` | Accès complet (stats, users, config, blog) |
| `viewer` | `app_role` | Lecture des stats admin uniquement |
| `user` | `app_role` | Accès à ses propres données |

### Table `user_roles`

```sql
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL DEFAULT 'user',
  UNIQUE (user_id, role)
);
```

### Fonctions de vérification

```sql
-- Vérifie un rôle spécifique (SECURITY DEFINER, pas de récursion RLS)
public.has_role(_user_id UUID, _role app_role) → boolean

-- Vérifie admin OU viewer
public.has_admin_or_viewer_role(_user_id UUID) → boolean
```

### RLS Pattern

Toutes les tables utilisateur suivent ce pattern :
```sql
-- Lecture : l'utilisateur voit ses propres données
CREATE POLICY "Users can view own data" ON public.table_name
  FOR SELECT TO authenticated
  USING ((select auth.uid()) = user_id);

-- Écriture : l'utilisateur modifie ses propres données
CREATE POLICY "Users can manage own data" ON public.table_name
  FOR ALL TO authenticated
  USING ((select auth.uid()) = user_id);
```

> **Performance (20/08/2026)** : les 136 policies du schéma `public` qui référençaient `auth.uid()` ont été réécrites en `(select auth.uid())` (migration mécanique DROP/CREATE, permissions strictement inchangées, 156 policies au total avant/après). Sans le `(select …)`, Postgres réévalue `auth.uid()` pour **chaque ligne** ; wrappé, il devient un initplan calculé **une fois par requête**. Mesuré avant correctif : lecture admin de `marketing_analytics` à 446 ms en moyenne (pic 1,3 s) pour 13k lignes. Toute nouvelle policy DOIT utiliser la forme wrappée.

---

## 5. SEO & Bot-routing

### Cloudflare Worker (`iktracker-bot-router`)

**Rôle** : Intercepte toutes les requêtes sur iktracker.fr et route en fonction du contexte.

**User-Agents détectés** (30+) :
- Moteurs de recherche : Googlebot, Bingbot, Yandex, DuckDuckBot, Applebot
- Réseaux sociaux : Facebook, Twitter, LinkedIn, WhatsApp, Telegram, Discord, Pinterest
- IA : GPTBot, ChatGPT-User, ClaudeBot, Claude-SearchBot, PerplexityBot, Google-Extended, Amazonbot
- Audit : crawlers.fr, Screaming Frog, Ahrefs, Semrush

**Logique de routage** :
1. `www.iktracker.fr` / `www.iktracker.com` / `iktracker.com` → 301 → apex `iktracker.fr` (sauf robots.txt/llms.txt proxiés depuis .com)
2. Slug présent dans `LEGACY_REDIRECTS` → 301 vers slug moderne
3. `/sitemap.xml` → Proxy Worker → Edge Function `sitemap` → route SSR `sitemap[.]xml.ts`
4. Assets statiques → Passthrough + cache headers
5. Routes privées (`/app/*`, `/auth`, `/sso`, etc.) → Passthrough
6. Bot détecté → Edge Function `meta-renderer`
7. Utilisateur anonyme (`GET` sans `Cookie`/`Authorization`) → **cache edge du HTML public** (`caches.default`, `s-maxage=300` + `stale-while-revalidate=3600`, clé normalisée sans paramètres de tracking `utm_*`/`fbclid`/`gclid`/`mc_*`) → Origin si MISS ; jamais de cache pour les réponses non-200, non-HTML ou avec `Set-Cookie`
8. Utilisateur identifié → Origin passthrough

**Headers de diagnostic** :
- `X-Rendered-By: cloudflare-worker`
- `X-Cache: HIT | MISS` (cache edge HTML, étape 7)
- `X-Sitemap-Source: edge-function | static-fallback | error`

**Déploiement** : le Worker n'est **pas** déployé automatiquement depuis le repo. Utiliser Wrangler :

```bash
cd cloudflare-worker
wrangler deploy   # push cloudflare-worker/iktracker-bot-router.js sur les 4 routes
```

Config : `cloudflare-worker/wrangler.toml` (routes multi-zones apex + www, .fr + .com). Voir `cloudflare-worker/README.md` pour l'authentification (`wrangler login`) et le rollback. Ne jamais éditer le Worker dans le dashboard **et** en local en parallèle — le prochain `wrangler deploy` écrase.

#### Orange-to-Orange (O2O) — Worker court-circuité (diagnostic 3 & 23 août 2026)

L'origine de `iktracker.fr` (`185.158.133.1`, hébergement Lovable) est elle-même derrière Cloudflare. En configuration **Orange-to-Orange**, Cloudflare remet la requête à la zone du fournisseur SaaS et **ignore les Workers de la zone cliente** : `iktracker-bot-router` n'est jamais invoqué en production (0 invocation en analytics, aucun header `X-Rendered-By`), alors que l'appel direct sur `…workers.dev` pré-rend correctement. Les Redirect Rules de zone continuent, elles, de s'appliquer (d'où le www → apex encore fonctionnel).

**Déploiement du 23 août 2026** : `wrangler deploy` a bien poussé le Worker et les routes `iktracker.fr/*` + `www.iktracker.fr/*`. Un test en **Custom Domain** sur `worker-cd-test.iktracker.fr` a confirmé que le Worker est bien invoqué, mais qu'il récupère immédiatement une redirection `302 → https://iktracker.fr/` depuis `iktracker.lovable.app` tant que `iktracker.fr` reste déclaré comme domaine personnalisé côté Lovable. Le garde-fou anti-boucle du Worker fonctionne (pas de loop infinie), mais le contenu n'est pas servi.

**Résolution retenue : Worker Custom Domain + retrait du domaine Lovable.** Le Worker devient l'origine publique de `iktracker.fr` et va chercher le contenu sur l'origine Lovable.

- `ORIGIN_HOST = 'iktracker.lovable.app'` et helper `fetchOrigin(request)` : tout passthrough réécrit l'hôte vers l'origine (sinon `fetch(request)` boucle sur le Worker lui-même).
- Garde-fou anti-boucle : si l'origine renvoie une 3xx vers `iktracker.fr`, le Worker répond `503` explicite au lieu de boucler.

**Séquence de bascule (ordre impératif)** :
1. **Retirer `iktracker.fr` des domaines personnalisés côté hébergeur Lovable** (sinon `iktracker.lovable.app` répond `302 → iktracker.fr`).
   - Dans le projet Lovable : Settings → Domains → supprimer `iktracker.fr` (et `www.iktracker.fr`).
2. **Nettoyer les DNS Cloudflare** :
   - Supprimer l'enregistrement `A iktracker.fr → 185.158.133.1` (id `21d24bc5f46f03f9a0d974feb6d3151f`).
   - Supprimer l'enregistrement `A www.iktracker.fr → 192.0.2.1` (id `9b4d5380fad5278b0c0b2f3968857bcf`).
3. **Passer `wrangler.toml` en Custom Domain** (remplacer les routes `zone_name` par `custom_domain = true`) :
   ```toml
   routes = [
     { pattern = "iktracker.fr", custom_domain = true },
     { pattern = "www.iktracker.fr", custom_domain = true },
   ]
   ```
4. `wrangler deploy` — Cloudflare crée automatiquement les enregistrements DNS et le SSL.
5. Vérifier `X-Rendered-By: cloudflare-worker` et le pré-rendu bots sur `/artisans`.

> **Attention** : tant que le domaine reste dans Lovable, le cache edge, le pré-rendu bots et les redirections legacy du Worker ne sont **pas** actifs sur `iktracker.fr`.



### Sitemap (architecture hybride v2)

| Source | Rôle | Quand |
|---|---|---|
| Route SSR `src/routes/sitemap[.]xml.ts` | **Source de vérité unique** (génération) | Chaque requête |
| Edge Function `sitemap` | Proxy vers la route SSR (v4.1) | Chaque requête (cache 5 min) |
| Cloudflare Worker | Proxy transparent | Intercepte `/sitemap.xml` |
| `public/sitemap.xml` | **Supprimé** (v2.2 frontend) — il shadowait la route SSR | — |

**Contenu** : 28 pages statiques + articles `published` ≈ **99 URLs** — toutes en `https://iktracker.fr/*`, aucun article archivé.

**Priorités & changefreq notables** (alignées entre l'Edge Function et le script statique) :
- `/` : `priority 1.0`, `weekly`
- `/meilleure-application-indemnites-kilometriques` : `priority 1.0`, `weekly`
- `/fonctionnalites` : `priority 0.9`, `weekly`
- `/artisans` : `priority 0.8`, `monthly`
- `/independants` : `priority 0.8`, `monthly`
- `/bareme-ik-2026` : `priority 0.9`, `monthly`
- `/signup` : `priority 0.5` (utilitaire, dépriorisé)
- Utilitaires exclus : `/unsubscribe`, `/marina`, `/temporaryreport/*`, `/sso`, `/offline`, `/debug/*`, `/auth`, `/app/*`, `/admin`

### Meta-renderer

Sert un HTML complet avec :
- Contenu textuel (paragraphes, features, FAQ, tableaux)
- JSON-LD (Organization, WebApplication, Article, BreadcrumbList, FAQPage)
- Open Graph + Twitter Cards
- Liens internes pour la profondeur de crawl

**Page `/fonctionnalites`** : page statique dédiée listant l'ensemble des fonctionnalités d'IKtracker, avec bloc de désambiguïsation et FAQPage injectés dans le pré-rendu pour les bots/IA.

**Page `/artisans`** (optimisée SEO/GEO le 3 août 2026 après audit Semrush) : ciblage sémantique repositionné sur « frais kilométriques artisan » (title, H1, description), tableau HTML brut du barème par puissance fiscale servi aux LLM sans JS, deux questions FAQ à volume de recherche réel (« Comment calculer les frais kilométriques d'un artisan ? », « Comment justifier ses frais kilométriques aux impôts ? »), JSON-LD `HowTo` sur la journée type et `datePublished`/`dateModified` sur l'`Article`. Landing thématique BTP (trajets de chantier + indemnités kilométriques) avec FAQPage, bloc de désambiguïsation et lien dofollow contextuel vers `https://dictadevi.io` présenté comme solution complémentaire pour les devis vocaux. Alias client `/devis-chantier → /artisans` (redirection React Router).

**Page `/independants`** : landing thématique visibilité & acquisition (SEO, GEO, leads) avec FAQPage, bloc de désambiguïsation et lien dofollow contextuel vers `https://crawlers.fr` présenté comme solution complémentaire SEO/GEO pilotée par l'IA. Alias clients `/acquisition-de-clients` et `/indépendants → /independants` (redirections React Router).

### robots.txt

```
Sitemap: https://iktracker.fr/sitemap.xml
User-agent: * → Allow: /
Disallow: /app/, /auth, /admin, /admin/, /unsubscribe, /temporaryreport/, /sso, /offline, /debug/, /.lovable/oauth/consent
```

Tous les crawlers IA sont explicitement autorisés (`GPTBot`, `Claude-Web`, `PerplexityBot`, etc.). `/admin` est bloqué explicitement bien que déjà gated côté app, pour éviter tout crawl accidentel.

---

## 6. Intégrations externes

### Google Calendar

| Aspect | Détail |
|---|---|
| OAuth | Authorization Code Flow |
| Scopes | `calendar.readonly`, `calendar.events.readonly` |
| Edge Functions | `google-calendar-auth` (OAuth callback), `sync-calendar-trips` (sync), `calendar-debug` (debug) |
| Secrets | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Données | Tokens stockés dans `calendar_connections` |

### Outlook Calendar

| Aspect | Détail |
|---|---|
| OAuth | Authorization Code Flow (Microsoft Identity Platform) |
| Scopes | `Calendars.Read` |
| Edge Function | `outlook-calendar-auth` |
| Secrets | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| Rotation | Secret client renouvelé le 09/10/2026 (expiration 08/10/2028). Les refresh tokens des utilisateurs restent valides : aucune reconnexion manuelle n'est requise, la synchro repart au prochain cycle |

### ICS (lien public)

| Aspect | Détail |
|---|---|
| Auth | Aucune — URL publique `.ics` collée par l'utilisateur |
| Fournisseurs | Outlook perso/pro (tenants sans consent OAuth), Apple Calendar, tout provider RFC 5545 |
| Parsing | `sync-calendar-trips` : fetch HTTP, unfold RFC 5545, unescape (`\,` `\;` `\n`), expansion `RRULE` (DAILY/WEEKLY/MONTHLY/YEARLY) sur `syncDays` |
| Stockage | `calendar_connections.ics_url` + `provider = 'ics'` |
| Fallback | Événements sans adresse détectable → trajet `pending_location` à compléter côté front |


### API Véhicules (immatriculation)

| Aspect | Détail |
|---|---|
| Sources | DrivePieces API (primaire), Earlweb/Moove-France (fallback) |
| Edge Function | `vehicle-lookup` |
| Secret | `IMMATRICULATION_API_KEY` |
| Cache | Résultats en DB (`vehicle_cache`) |
| Données | Marque, modèle, CV fiscaux, année, énergie |

### Google Maps

| Aspect | Détail |
|---|---|
| Usage | Calcul de distances, géocodage, autocomplete |
| Edge Function | `google-maps-key` (fournit la clé au client) |
| Secret | Clé servie depuis les secrets Supabase |

### Marina (Analyse IA)

| Aspect | Détail |
|---|---|
| Usage | Analyse de documents (justificatifs kilométriques) |
| Edge Function | `marina-analyze` |
| Secret | `MARINA_API_KEY` |
| Workflow | Asynchrone (POST → job_id → GET polling) |

### Blog API (CMS Headless)

| Aspect | Détail |
|---|---|
| Auth | Clés API (table `blog_api_keys`) |
| Edge Function | `blog-api` (902 lignes) |
| CRUD | Articles (`blog_posts`) + Pages (`page_contents`) |
| Audit | Toute modification loggée dans `api_audit_logs` |
| Webhook | `BLOG_WEBHOOK_TOKEN` pour notifications |

### GitHub (Actions mobile)

| Aspect | Détail |
|---|---|---|
| Connector | GitHub API via Lovable connector gateway |
| Secret projet | `GITHUB_API_KEY` |
| Secret gateway | `LOVABLE_API_KEY` |
| Server function | `getGitHubActionsRuns` — `src/lib/github.functions.ts` |
| Usage | Lecture des workflow runs du repo `adriendemerville-tech/iktracker-mobile` |
| Auth côté app | `requireSupabaseAuth` + vérification `has_role(..., 'admin')` |
| UI | Onglet "GitHub" dans `/app/admin` (`AdminGitHubActions.tsx`) |

---

## 7. Monitoring & Coûts

### Tables de monitoring

| Table | Contenu |
|---|---|
| `api_usage_logs` | Appels API (fonction, modèle, tokens, coût en €) |
| `error_logs` | Erreurs applicatives (type, message, source, metadata) |
| `request_logs` | Requêtes HTTP (path, status, bot, country) |
| `marketing_analytics` | Événements marketing (page_view, cta_click, signup_click) |
| `autopilot_events` | Événements de monitoring (severity, resolved). Détection automatique d'anomalies via trigger : `anomaly_mass_delete` (>10 deletes/h), `anomaly_burst` (>50 actions/h), `critical_page_modified` (modif sur `/`, `/tarifs`), `quota_exceeded` (quota mensuel atteint). |

### Quota & détection d'anomalies (Autopilot — P1)

- **Quota mensuel** sur `blog_api_keys` : `monthly_quota` (défaut 10 000 écritures), `usage_current_month`, `usage_reset_at`. Compté uniquement sur les opérations d'écriture (POST/PUT/PATCH/DELETE), incrémenté via `increment_blog_api_usage(_api_key_name)`. Réponse `429` si dépassé + event `quota_exceeded` (severity=critical).
- **Trigger DB** `trg_detect_autopilot_anomalies` sur `api_audit_logs` (AFTER INSERT) → fonction `detect_autopilot_anomalies()` qui crée automatiquement les events ci-dessus.
- **Pages critiques surveillées** : `/`, `/tarifs`, `index`, `tarifs`, `home`.
- **Filtre UI par `api_key_name`** (P2) : dropdown dans `AdminAutopilot` pour isoler l'activité d'une clé spécifique (ex. Parménion vs autre crawler). S'applique aux audit logs, événements, compteurs et health dashboard. Préférence persistée dans `localStorage` (`autopilot:apiKeyFilter`).
- **Groupement par session** (P2) : composant `AuditSessionGroup` (`src/components/admin/AuditSessionGroup.tsx`). Regroupe les `api_audit_logs` consécutifs partageant la même `api_key_name` avec un écart < 5 minutes. En-tête de session affiche : début → fin, durée, nb d'actions, répartition par action (create/update/delete) et par resource_type. Collapse/expand par session, première session ouverte par défaut. Toggle UI "Grouper par session" persisté dans `localStorage` (`autopilot:groupBySession`).
- **Vue détaillée de session** (P2) : composant `SessionDetailSheet` (`src/components/admin/SessionDetailSheet.tsx`). Bouton "Détails" sur chaque en-tête de session ouvre un Sheet latéral avec : 4 KPIs (actions / ressources / événements / annulés), répartition par action et par type de ressource, liste complète des événements liés (warning/critical), chronologie verticale des actions avec écarts temporels (gaps > 30s annotés), et footer de synthèse (anomalies critiques / warnings / OK).
- **Realtime UI** (P2) : `api_audit_logs` et `autopilot_events` sont publiés dans la publication `supabase_realtime` (REPLICA IDENTITY FULL). Le composant `AdminAutopilot` souscrit à un channel `autopilot-realtime` qui invalide les queries TanStack à chaque INSERT/UPDATE/DELETE. Le polling de fallback est ramené de 30 s à 5 min. Un badge "Live" (vert pulsant) ou "Polling" (gris) dans le header indique l'état de la connexion ; tooltip avec timestamp du dernier événement reçu. **Sécurité** : RLS activée sur `realtime.messages`. Les souscriptions aux topics `api_audit_logs` et `autopilot_events` (et leurs sous-topics `…:%`) sont restreintes aux **administrateurs** via `has_role(auth.uid(), 'admin')`. Les autres canaux temps réel restent ouverts aux utilisateurs authentifiés.
- **Export CSV** (P3 — Tâche 8) : utilitaire pur `src/lib/autopilot-export.ts` (escaping RFC 4180, BOM UTF-8 pour Excel, helpers `auditLogsToCsv` / `eventsToCsv` / `downloadCsv`). Bouton « CSV » dans le header `AdminAutopilot` exporte la vue courante (logs ou événements selon l'onglet, filtres clé API + statut respectés). Bouton « CSV » dans `SessionDetailSheet` exporte les logs d'une session unique (nom de fichier : `session_<key>_<YYYY-MM-DD_HHMM>.csv`). Le bouton « Rapport » HTML/PDF reste disponible pour les vues synthétiques imprimables.

### Secrets configurés (17)

| Secret | Usage |
|---|---|
| `SUPABASE_URL` | URL du projet (auto) |
| `SUPABASE_ANON_KEY` | Clé publique (auto) |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé service (auto) |
| `SUPABASE_PUBLISHABLE_KEY` | Clé publiable (auto) |
| `SUPABASE_DB_URL` | URL de connexion DB (auto) |
| `SUPABASE_JWKS` | JWKS pour vérification JWT (auto) |
| `GOOGLE_CLIENT_ID` | OAuth Google Calendar |
| `GOOGLE_CLIENT_SECRET` | OAuth Google Calendar |
| `MICROSOFT_CLIENT_ID` | OAuth Outlook |
| `MICROSOFT_CLIENT_SECRET` | OAuth Outlook |
| `IMMATRICULATION_API_KEY` | API recherche véhicule |
| `MARINA_API_KEY` | API analyse IA |
| `RAPIDAPI_KEY` | (legacy) |
| `BLOG_API` | (legacy) |
| `BLOG_WEBHOOK_TOKEN` | Webhook de notification blog |
| `LOVABLE_API_KEY` | API Lovable AI Gateway |
| `OPENROUTER_API_KEY` | API OpenRouter (fallback génération forum) |
| `GITHUB_API_KEY` | Connector GitHub API (Actions mobile) |

### Storage Buckets

| Bucket | Public | Usage |
|---|---|---|
| `feedback-images` | ✅ | Images jointes aux feedbacks |
| `blog-images` | ✅ | Images des articles de blog |
| `survey-screenshots` | ❌ | Screenshots des sondages |

---

## 8. Partner API & SSO

### Vue d'ensemble

API B2B permettant à des partenaires (ex: Dictadevi) d'intégrer IKtracker dans leur produit : provisioning automatique d'utilisateurs, calcul d'IK, création de trajets, lecture de stats et SSO transparent vers l'app IKtracker.

- **Edge Function** : `partner-api`
- **Base URL** : `https://yarjaudctshlxkatqgeb.supabase.co/functions/v1/partner-api`
- **Modèle** : Gratuit (quota mensuel configurable par clé)

### Authentification

| Header | Usage |
|---|---|
| `x-api-key` | Clé partenaire (préfixe `pk_live_…`). Hashée en SHA-256 et matchée sur `partner_api_keys.key_hash` |
| `Authorization: Bearer <jwt>` | (Optionnel, pour SSO standard) JWT signé par le partenaire avec son `jwt_secret` |

Validation via la fonction SQL `validate_partner_key(_key_hash)` (SECURITY DEFINER) qui retourne le partenaire, ses scopes et le quota restant.

### Scopes disponibles

| Scope | Usage |
|---|---|
| `vehicle:lookup` | Recherche véhicule par plaque |
| `ik:calculate` | Calcul d'indemnité kilométrique |
| `trips:write` | Création de trajets |
| `stats:read` | Lecture des stats utilisateur |
| `sso` | Génération de magic links SSO |

### Endpoints

| Méthode | Path | Scope | Description |
|---|---|---|---|
| `POST` | `/vehicle/lookup` | `vehicle:lookup` | Lookup par plaque (`plate` ou `license_plate`) → marque, modèle, CV fiscaux |
| `POST` | `/ik/calculate` | `ik:calculate` | Calcule l'IK pour un trajet (`fiscal_power`, `trip_km`/`annual_km`, `is_electric`) |
| `POST` | `/trips` | `trips:write` | Crée un trajet/tournée pour un user partenaire (provisioning auto si inexistant). Champs : `date`, `start_location`, `end_location`, `distance`, `vehicle_id`, `purpose` (motif), `round_trip`, `tour_stops` (array d'étapes → tournée), `calendar_event_id`. `source` doit commencer par `partner:` |
| `GET` | `/trips?start_date&end_date&vehicle_id&limit` | `trips:read` | **🆕 Liste les trajets de l'utilisateur avec `purpose` (motif), `tour_stops`, `is_tour`, `stops_count`, `distance`, `ik_amount` |
| `PATCH`/`PUT` | `/trips/:id` | `trips:write` | **🆕 Met à jour le motif (`purpose`) d'un trajet ; déclenche le webhook `trip.updated` |
| `GET` | `/stats` | `stats:read` | Stats annuelles de l'utilisateur (km, IK, palier en cours) |
| `GET` | `/dashboard?months=12` | `stats:read` | **🆕 Compteurs annuels + breakdown mensuel (1-24 mois) — alimente directement un BarChart** |
| `GET` | `/reports/:id/pdf` | `reports` / `trips:read` | Rendu PDF binaire (Browserless) d'un rapport partagé |
| `POST` | `/reports/generate` | `reports` / `trips:read` | Crée un `report_share` (HTML + URL publique 7j) |
| `POST` | `/reports/send-email` | `reports` | Envoi du rapport par email (Resend) |
| `POST` | `/sso/magic-link` | `sso` | Génère un magic link signé (JWT partenaire requis dans `Authorization`) |
| `POST` | `/sso/dev` | `sso` | **Dev only** — génère un magic link sans JWT, à partir de `external_user_id` + `external_email` |
| `GET` | `/preferences` | `preferences:read` / `read` | Retourne `calendar_import_mode`, `ik_rate_override`, `ik_rate_override_options`, `default_vehicle_id`, `has_home_address` pour l'utilisateur lié |
| `PUT` \| `PATCH` | `/preferences` | `preferences:write` / `write` | Met à jour `calendar_import_mode`, `ik_rate_override` et/ou `default_vehicle_id`. Déclenche le webhook `preferences.updated` |
| `GET` | `/vehicles` | `read` | Liste les véhicules de l'utilisateur lié |
| `PATCH` \| `PUT` | `/vehicles/:id` | `vehicles:write` / `write` | Met à jour un véhicule (`fiscal_power`, `is_electric`, `make`, `model`, `year`, `license_plate`) et, si `update_past_trips: true`, recalcule immédiatement les IK de tous les trajets passés liés. Déclenche le webhook `vehicle.updated` |

### Endpoint `/preferences` — détail

Exposé pour permettre aux partenaires (ex. Dictadevi) d'offrir à leurs utilisateurs le pilotage des deux réglages clés du calcul IK sans quitter leur plateforme :
- **`calendar_import_mode`** : `individual` (un trajet par événement) ou `tour` (regroupe les événements d'un même jour et d'un même calendrier en tournée). `tour` exige une adresse `Maison` dans `locations`.
- **`ik_rate_override`** : `auto` (barème officiel tiered), `tier1` (≤ 5 000 km/an), `tier2` (5 001–20 000 km/an) ou `tier3` (> 20 000 km/an). Fige le taux appliqué à chaque km — utile pour les indépendants qui se remboursent mensuellement et veulent un taux stable toute l'année.
- **`default_vehicle_id`** : véhicule présélectionné à l'ouverture d'un nouveau trajet (prime sur le dernier véhicule utilisé). Doit être un véhicule appartenant à l'utilisateur, ou `null` pour effacer le réglage.

**Résolution utilisateur** : header `x-external-user-id` obligatoire → mapping `partner_users` → `iktracker_user_id`. Renvoie `404` si l'utilisateur n'est pas encore provisionné (appeler `/sso/magic-link` au préalable pour créer le mapping).

**`GET /preferences`** — réponse :
```json
{
  "calendar_import_mode": "individual",
  "ik_rate_override": "auto",
  "ik_rate_override_options": ["auto", "tier1", "tier2", "tier3"],
  "default_vehicle_id": "a1b2c3d4-…",
  "has_home_address": true,
  "note": null
}
```
`has_home_address` reflète l'existence d'une entrée `locations` avec `label = 'Maison'` (case-insensitive). `note = "home_address_missing"` est renvoyé si le mode courant est `tour` sans Maison définie : dans ce cas `sync-calendar-trips` retombe silencieusement en trajets individuels.

**`PUT /preferences`** (ou `PATCH`) — body accepte un ou plusieurs champs :
```json
{ "calendar_import_mode": "tour", "ik_rate_override": "tier2", "default_vehicle_id": "a1b2c3d4-…" }
```
Upsert sur `user_preferences (user_id, calendar_import_mode, ik_rate_override, default_vehicle_id)`. `default_vehicle_id` est validé : le véhicule doit appartenir à l'utilisateur lié (`null` accepté pour effacer). Codes :
- `200` : préférences enregistrées, renvoie `{ success, calendar_import_mode, ik_rate_override, default_vehicle_id }`.
- `400` : valeur invalide, `default_vehicle_id` n'appartenant pas à l'utilisateur, ou aucun champ fourni.
- `403` : scope manquant (`preferences:write` ou fallback `write`).
- `404` : utilisateur externe non provisionné.
- `409` : `{ "error": "home_address_required" }` si activation `tour` sans Maison (bloquant : les préférences ne sont pas modifiées).

**Webhook** `preferences.updated` (si l'endpoint partenaire y est abonné) — émis à chaque update via l'API, signé `X-IKTracker-Signature: sha256=…` (HMAC-SHA256 du body avec `partner_webhooks.hmac_secret`) :
```json
{
  "event": "preferences.updated",
  "timestamp": "2026-07-27T09:12:00Z",
  "payload": {
    "external_user_id": "user-12345",
    "iktracker_user_id": "…",
    "calendar_import_mode": "tour",
    "ik_rate_override": "tier2",
    "default_vehicle_id": "a1b2c3d4-…",
    "changed": ["calendar_import_mode", "ik_rate_override"]
  }
}
```

`changed[]` liste les champs modifiés dans la requête — permet au partenaire de ne rafraîchir que ce qui a bougé.

> **Note synchro inverse** : les changements de préférences faits directement depuis l'app IKtracker ne déclenchent pas encore automatiquement le webhook (endpoint interne `/internal/preferences-changed` prêt mais fan-out DB non branché — limitation Cloud sur le stockage sécurisé du token interne). Tant que les writes passent par l'API partenaire, la synchro est temps réel. Sinon, prévoir un polling léger côté partenaire.

### Endpoint `/vehicles/:id` — détail

Permet à un partenaire (ex. Dictadevi) de mettre à jour un véhicule côté IKtracker sans double-saisie et de contrôler explicitement la rétroactivité du recalcul IK.

**Body (PATCH ou PUT)** — tous les champs sont optionnels sauf au moins un :
```json
{
  "fiscal_power": 6,
  "is_electric": true,
  "make": "Renault",
  "model": "Zoe",
  "year": 2024,
  "license_plate": "AB-123-CD",
  "update_past_trips": true
}
```

- **`update_past_trips`** (booléen, défaut `false`) — sémantique identique à la case à cocher exposée dans l'app IKtracker (« Mettre à jour les trajets passés ») :
  - `true` + changement de `fiscal_power` ou `is_electric` → recalcule immédiatement `ik_amount` sur tous les `trips` non supprimés liés à ce véhicule (barème officiel tiered + bonus 20 % électrique, ordre chronologique, cumul annuel reconstitué).
  - `false` (ou aucun changement de barème) → seuls les trajets créés après la modification bénéficient du nouveau barème ; les trajets passés conservent leur `ik_amount` d'origine.

**Réponse `200`** :
```json
{
  "success": true,
  "vehicle_id": "uuid",
  "changed": ["fiscal_power", "is_electric"],
  "update_past_trips": true,
  "recalculated_trips": 127
}
```

**Codes d'erreur** : `400` (aucun champ fourni), `403` (scope `vehicles:write` manquant), `404` (véhicule inexistant ou n'appartenant pas à l'utilisateur lié).

**Webhook `vehicle.updated`** (si abonné) :
```json
{
  "event": "vehicle.updated",
  "payload": {
    "external_user_id": "user-12345",
    "iktracker_user_id": "…",
    "vehicle_id": "…",
    "changed": ["fiscal_power", "is_electric"],
    "update_past_trips": true,
    "recalculated_trips": 127
  }
}
```






### Provisioning automatique

À chaque appel impliquant un utilisateur (`/trips`, `/stats`, `/sso/*`), la fonction `findOrCreateIktrackerUser(partnerId, external_user_id, external_email, metadata)` :

1. Cherche un mapping existant dans `partner_users` (par `partner_id` + `external_user_id`)
2. Si absent : crée un compte Supabase Auth (email confirmé), insère un mapping
3. Met à jour `last_sso_at` et le `metadata` partenaire
4. Retourne l'`iktracker_user_id` (UUID)

### Quotas & Logs

- Compteur incrémenté via `increment_partner_usage(_partner_id)` à chaque requête
- Reset mensuel automatique (`usage_reset_at`)
- Tous les appels sont loggés dans `partner_request_logs` (path, status, durée, partenaire, user externe)

### Webhooks sortants

Table `partner_webhooks` : URL + secret HMAC + liste d'événements abonnés. Permet de notifier le partenaire (ex: trajet créé, palier IK franchi). Signature `X-IKTracker-Signature: sha256=…`. La clé est lue dans `partner_webhooks.hmac_secret`, avec fallback sur la variable d'environnement `IKTRACKER_WEBHOOK_SECRET`.

### Contrainte trips

La contrainte `trips_source_check` accepte les valeurs `manual`, `google_calendar`, `outlook_calendar`, `tour`, `takeout`, ainsi que toute valeur préfixée par `partner:` (ex: `partner:dictadevi`).

### Scopes disponibles

| Scope | Endpoints couverts |
|-------|--------------------|
| `vehicle:read` / `vehicle:lookup` | Lecture véhicules + lookup plaque |
| `ik:calculate` | Calcul barème IK |
| `trips:write` | `POST /trips` |
| `trips:read` / `read` | Lecture trajets |
| `reports` (ou `trips:read`/`read`) | `POST /reports/generate`, `POST /reports/send-email`, `GET /reports/{id}/pdf` |
| `stats:read` | Stats agrégées partenaire |
| `sso` | Magic links one-shot |

⚠️ Pour qu'un partenaire puisse générer/télécharger les rapports IK PDF, sa clé doit avoir l'un des scopes `reports`, `trips:read` ou `read`. Sinon `partner-api` renvoie `403 "Missing reports / trips:read scope"`.

### Admin UI

Le dashboard `/app/admin/partners` (réservé `admin`) permet de :
- Créer/révoquer des clés partenaires
- Définir les scopes et le quota mensuel
- Visualiser l'usage et les logs récents
- Gérer les webhooks

---

## Annexe — Commandes utiles

```bash
# Valider la synchronisation des redirections blog (SSR ↔ Worker ↔ Edge Function)
node scripts/validate-blog-redirects-sync.cjs

# Vérifier la source du sitemap en production
curl -sI https://www.iktracker.fr/sitemap.xml | grep X-Sitemap-Source

# Tester le meta-renderer
curl -s "https://www.iktracker.fr/" -H "User-Agent: Googlebot" | head -50

# Tester la Partner API (lookup véhicule)
curl -X POST "https://yarjaudctshlxkatqgeb.supabase.co/functions/v1/partner-api/vehicle/lookup" \
  -H "x-api-key: pk_live_xxx" -H "Content-Type: application/json" \
  -d '{"plate":"AB-123-CD"}'

# Générer un magic link de dev
curl -X POST "https://yarjaudctshlxkatqgeb.supabase.co/functions/v1/partner-api/sso/dev" \
  -H "x-api-key: pk_live_xxx" -H "Content-Type: application/json" \
  -d '{"external_user_id":"u_42","external_email":"test@example.com"}'
```

---

## Liste noire de slugs blog (anti-recréation par API)

**Table** : `blog_slug_blacklist`
- `slug_pattern` (text, unique) : slug exact ou motif `LIKE` (`%` = wildcard).
- `is_pattern` (bool) : si vrai, comparaison via `LIKE`, sinon égalité stricte.
- `reason` (text) : note interne admin.
- RLS : admins (lecture/écriture), viewers (lecture seule).

**Fonction** : `public.is_slug_blacklisted(_slug text) returns boolean` (`SECURITY DEFINER`, `search_path=public`). Appelée par l'edge function `blog-api` lors d'un `POST /posts`.

**Comportement API** : si le slug envoyé matche, l'edge function retourne :
- HTTP `409`
- `{ "success": false, "error": "slug_blacklisted", "message": "Non, ce contenu existe déjà…", "slug": "..." }`
- Audit log : action `blocked` sur `resource_type=post`.

**UI admin** : onglet **Liste noire** dans `/admin/blog`.

**Docs agents externes**
- `docs/CRAWLERS_SLUG_PERSISTENCE_PROMPT.md` — spécification côté IKtracker des codes de retour (`409 slug_blacklisted`, `200 _skipped`, `201`) et des règles de persistance attendues (mémoire locale, anti-variations, cooldown 7 jours).
- `docs/LOVABLE_PROMPT_CRAWLERS_SLUG_MEMORY.md` — prompt opérationnel à coller dans le chat Lovable des projets `Crawlers` et `Parménion` pour qu'ils implémentent : table `iktracker_slug_memory`, module `iktracker-slug-memory.ts` (normalisation + Levenshtein ≤ 3 + hash de contenu), garde-fou avant `POST /posts`, page admin `/slug-memory`, tests Vitest.

---

## Contrôle d'indexation SEO du blog (`seo_indexable`)

**Schéma**
- Colonne `public.blog_posts.seo_indexable` (boolean, NOT NULL, défaut `true`).
- Extensions `pg_trgm` et `unaccent` activées dans le schéma `extensions` (comparaison de titres).

**Déduplication initiale**
- Migration one-shot : parcours des articles publiés triés par longueur de contenu décroissante puis date de publication décroissante ; un article dont le titre (minuscule, sans accents) a une `similarity()` > 0,55 avec un titre déjà retenu passe en `seo_indexable = false`.
- Résultat : 99 articles indexables, 33 quasi-doublons neutralisés (familles « sécuriser ses IK… », « calcul des indemnités kilométriques… »).

**Effets**
- `src/routes/sitemap[.]xml.ts` filtre `.eq("seo_indexable", true)` → sitemap passé de 161 à 128 URLs.
- `src/routes/blog/$slug.tsx` rend `robots: noindex, follow` quand `seo_indexable = false` (le lien juice interne continue de circuler, la page reste accessible aux visiteurs).
- Basculer un article : `UPDATE public.blog_posts SET seo_indexable = true WHERE slug = '…';`

**Redirections www → apex**
- Vérifié le 20/08/2026 : `https://www.iktracker.fr/*` et `http://iktracker.fr/*` renvoient bien `301` vers `https://iktracker.fr/*` (règle Cloudflare). Les impressions résiduelles sur `www` en GSC sont historiques et se résorbent au recrawl.

## Corbeille blog (soft-delete des articles)

**Schéma**
- Enum `blog_post_status` étendu avec la valeur `deleted`.
- Colonne `blog_posts.deleted_at` (timestamptz, nullable, indexée).

**Comportement API (`blog-api`)**
- `DELETE /posts/:slug` → soft-delete par défaut : `status='deleted'`, `deleted_at=now()`. Audit log `soft_delete`.
- `DELETE /posts/:slug?hard=true` → purge définitive (admin uniquement). Audit log `purge`.
- `POST /posts` avec un slug actuellement en `deleted` → `409 slug_in_trash` (refus de recréation).
- `GET /posts` (auth) sans paramètre → exclut la corbeille (`status='published'` par défaut).
- `GET /posts?status=deleted` → liste explicite de la corbeille.
- `GET /posts?status=all` ou `?all=true` → inclut la corbeille (admin/viewer).
- `GET /posts` (public, anonyme) → uniquement `published` (inchangé).

**Visibilité publique**
La policy RLS publique reste `status = 'published'`, donc les articles `deleted` ne sont jamais exposés au front public, au sitemap, ni au meta-renderer.

**UI admin**
Onglet **Corbeille** dans `/admin/blog` (compteur, restauration en `draft`, purge définitive avec confirmation). La suppression depuis le listing principal envoie désormais l'article dans la corbeille au lieu de le détruire.

---

## Détection & purge des trajets en doublon

**Problème** : avec deux sources d'import automatique (Google/Outlook Calendar via `sync-calendar-trips` et partenaires comme Dictadevi via `partner-api`), un même trajet réel peut générer plusieurs lignes dans `trips` (event ID différent ou source différente).

**Stratégie de dédup (stricte)**
Clé unique logique : `user_id` + `date` + destination normalisée (`end_location` minuscule, sans diacritiques, espaces compactés). Englobe les trajets archivés (`deleted_at IS NOT NULL`) afin de ne pas re-créer un trajet que l'utilisateur a explicitement supprimé.

**Couches de protection**

1. **`partner-api` `POST /trips`** : avant insertion, appelle `findDuplicateTrip(userId, date, end_location)`. Si match :
   - Retourne `200 { success: false, duplicate: true, reason: "duplicate_active" | "duplicate_archived", existing_trip_id }`.
   - Aucune insertion, aucun webhook `trip.created` envoyé.

2. **`sync-calendar-trips`** : conserve la double garde existante :
   - `tripExistsForEvent` (match exact par `calendar_event_id`).
   - `similarTripExists` (match souple date + destination, archivés inclus).
   - Pour les trajets `pending_location`, la garde compare aussi `date + destination normalisée + intitulé d'événement normalisé`, afin d'éviter les doublons quand un même rendez-vous arrive avec deux variantes d'adresse de départ (`Chemin` / `Chem.`, accents, ponctuation, `France`).

3. **`purge-duplicate-trips`** (nouvelle edge function) :
   - Auth : utilisateur admin via JWT, ou cron interne via header `x-cron-secret` égal au service role key.
   - Body : `{ "dry_run": true|false (def true), "user_id"?: uuid, "days_back"?: int (def 365) }`.
   - Regroupe par clé stricte, conserve le plus ancien trajet actif, soft-delete les autres (`deleted_at = now()`).
   - Mode `dry_run` retourne la liste des groupes sans modifier la base.
   - Log dans `error_logs` (type `maintenance`) lors d'une exécution réelle.

**Tâche planifiée**
Cron `purge-duplicate-trips-daily` (`pg_cron`), tous les jours à **03:15 UTC**, exécute la purge réelle sur les **90 derniers jours**. Le secret cron est lu depuis `vault.decrypted_secrets`.

**Requalification des fausses tournées**
- Fonction SQL `public.demote_invalid_tours()` (SECURITY DEFINER, `search_path = public`, EXECUTE réservé au `service_role`) : tout trajet actif dont `tour_stops` contient **moins de 2 points** n'est pas une vraie tournée (seuil aligné le 14/08/2026 sur la définition front `isTour = stops >= 2` ; auparavant 3, ce qui rétrogradait à tort les tournées à 2 étapes). La fonction récupère au besoin l'adresse / les coordonnées de départ depuis le premier point, puis met `tour_stops = NULL` (retour en trajet simple). Retourne le nombre de trajets requalifiés.
- Cron `demote-invalid-tours-daily` (`pg_cron`) : exécution quotidienne à **03:20 UTC**.
- Premier passage du 30 juillet 2026 : 26 trajets requalifiés.

**Mode Tournée : état serveur autoritatif (20/08/2026)**

L'onglet n'est plus qu'un capteur GPS + une fenêtre de suivi. L'orchestration (distance, arrêts, clôture) appartient au backend.

- Colonnes ajoutées à `tour_sessions` : `finalized_at`, `finalize_reason`, `trip_id` (FK `trips`, `ON DELETE SET NULL`). Index partiel `idx_tour_sessions_active_activity (last_activity) WHERE is_active`.
- `public.tour_haversine_km(lat1,lng1,lat2,lng2)` — IMMUTABLE, distance orthodromique en km.
- `public.tour_points_distance_km(jsonb)` — distance serveur à partir du tableau de points `{lat,lng,timestamp}`, mêmes filtres que le client (segment < 50 m ignoré = bruit GPS, vitesse > 50 m/s ignorée = saut aberrant).
- `public.tour_points_detect_stops(jsonb)` — détection d'arrêts serveur : immobile dans un rayon de 100 m pendant ≥ 7 min.
- `public.tour_session_ingest(_session_id, _points, _stops, _pending_stop, _client_distance_km)` (SECURITY DEFINER, EXECUTE `authenticated`) — le client pousse ses derniers points bruts ; le serveur fusionne et dédoublonne par `timestamp`, plafonne à 5 000 points (le tout premier point est toujours conservé), recalcule la distance et applique `greatest(existante, client, serveur)` — la distance ne régresse jamais sur un payload périmé —, met à jour `last_activity` et retourne l'état autoritatif. Le front réaligne son compteur sur cette valeur.
- `public.tour_session_finalize(_session_id, _reason)` (SECURITY DEFINER, EXECUTE `authenticated`) — clôture idempotente : si la session est déjà inactive, retourne le `trip_id` existant sans rien recréer. Sinon calcule les arrêts (ceux du client, à défaut détection serveur sur les points GPS), crée un trajet `status = 'pending_location'`, `source = 'tour'` (véhicule = premier véhicule de l'utilisateur, `NULL` accepté), puis marque la session `is_active = false` avec `finalized_at`, `finalize_reason` et `trip_id`. Vérifie la propriété via `auth.uid()` (contournée uniquement pour l'appel serveur du watchdog).
- `public.finalize_stale_tour_sessions(_max_idle interval default '3 hours')` (SECURITY DEFINER, EXECUTE réservé au `service_role`) — watchdog : clôture toute session active sans signe de vie depuis 3 h avec `finalize_reason = 'watchdog_timeout'`. Retourne le nombre de sessions traitées.
- Cron `finalize-stale-tour-sessions` (`pg_cron`) : toutes les **15 minutes**. C'est ce job qui garantit qu'une tournée survit à la fermeture de l'onglet, à la mise en veille ou au crash du navigateur — auparavant ces tournées restaient des sessions zombies jamais transformées en trajet.
- Anti-doublon côté client : `GlobalTourRecovery.autoFinalize` **réclame** d'abord la session (`UPDATE ... WHERE is_active = true RETURNING`) ; si aucune ligne n'est retournée, le watchdog l'a déjà finalisée et le client n'insère rien.


**Garde-fou de cohérence des trajets (`trips-guard`)**
- Edge Function `trips-guard` (`verify_jwt = false`), authentifiée par `x-cron-secret` (`CRON_SECRET` ou `SYNC_CRON_TOKEN`), par le `service_role` en Bearer, ou par un utilisateur connecté (un admin scanne tout le parc, un utilisateur non-admin uniquement ses propres trajets).
- Body : `{ "dry_run"?: bool, "since_days"?: int (def 400) }`. Lecture paginée par blocs de 1000 lignes.
- Anomalies détectées et corrigées automatiquement :
  - `invalid_start_coords` / `invalid_end_coords` : coordonnées `0,0`, NaN ou hors bornes → remises à `NULL`.
  - `zero_distance` : distance nulle alors que départ et arrivée diffèrent → recalcul Google Distance Matrix (repli sur l'adresse domicile si le départ est générique type « Maison », « Position »).
  - `same_endpoints_nonzero` : départ et arrivée identiques avec une distance > 5 km → distance remise à 0.
  - `absurd_distance` : plus de 1200 km sur un aller simple → recalcul.
  - `distance_vs_coords_mismatch` : distance incohérente avec les coordonnées (> 2,5× le vol d'oiseau + 20 km, ou < 0,7×) → recalcul.
  - `ik_mismatch` / `ik_missing` : montant IK recalculé uniquement si la distance change ou si l'IK est nul alors que la distance et le véhicule existent, avec le cumul annuel réel lu en base et le bonus électrique de 20 %.
- Exclusions : trajets `pending_location` (trajets à compléter, normalement à 0 km) et tournées en boucle (`tour_stops` non vide).
- Plafond de **120 appels Google Distance Matrix** par exécution (maîtrise du coût), les trajets restants sont comptés en `skipped` et repris au passage suivant.
- Journalisation : table `public.trip_guard_runs` (`scanned`, `fixed`, `skipped`, `failed`, `details` jsonb, `triggered_by`), lecture réservée aux admins via `has_role`, écriture `service_role`.
- Cron `trips-guard-daily` (`pg_cron`) : tous les jours à **03:45 UTC**, `since_days = 400`.
- Premier passage du 30 juillet 2026 : 14 610 trajets scannés, 50 corrigés, 11 reportés, 0 échec.





**Comptes liés**
- `account_links` permet de synchroniser des trajets entre comptes autorisés.
- `trips.trip_group_id` regroupe les copies d'un même trajet réel entre comptes liés.
- Le trigger `sync_linked_trip_ins()` fusionne désormais les groupes existants au lieu de recréer une ligne lorsqu'il retrouve un `pending_location` avec la même date, la même destination et le même intitulé normalisés.
- La fonction `normalize_trip_dedupe_text(text)` centralise cette normalisation côté base (accents, casse, ponctuation, `Chemin`/`Chem.`, `Route`/`Rte`, `Avenue`/`Av`, suffixe `France`).
- Purge rétroactive appliquée : les doublons actifs de `pending_location` sont soft-deleted en conservant le plus ancien par utilisateur, date, destination et intitulé.

**Test manuel admin**
```bash
curl -X POST https://yarjaudctshlxkatqgeb.supabase.co/functions/v1/purge-duplicate-trips \
  -H "Authorization: Bearer <user_jwt_admin>" \
  -H "Content-Type: application/json" \
  -d '{"dry_run": true, "days_back": 365}'
```

## Trajets récurrents (juin 2026)

- **Table** `recurring_trips` : modèle de trajet (vehicle_id, start/end_location JSONB, distance, round_trip, purpose, `days_of_week SMALLINT[]` (0=Dim..6=Sam), `weeks_duration INT?`, `active_months SMALLINT[]?` (1..12), is_active, last_generated_date). RLS scopée `auth.uid() = user_id`.
- **Edge function** `generate-recurring-trips` : insère un trip dans `trips` (source='recurring') pour chaque récurrence active dont `days_of_week` contient le jour courant (UTC), filtrée par `active_months` et la fenêtre `weeks_duration` depuis `created_at`. Calcule `ik_amount` via le barème embarqué + bonus 20% EV. **Auth obligatoire** (15/08/2026) : Bearer = `SUPABASE_SERVICE_ROLE_KEY`, `RECURRING_TRIPS_CRON_TOKEN`, ou tout JWT machine (`role` = `anon`/`service_role`, signature déjà validée par le gateway `verify_jwt`) fourni en `Authorization` ou `apikey` — c'est le pattern pg_cron standard ; sinon header `x-cron-secret` = `CRON_SECRET`/`RECURRING_TRIPS_CRON_TOKEN`. Les JWT utilisateurs sont refusés.
- **Cron** `generate-recurring-trips-daily` (pg_cron) : exécution quotidienne à 05:00 UTC via `net.http_post`, en envoyant le service role key (lu depuis `vault.decrypted_secrets`) en Authorization Bearer.
- Source `'recurring'` ajoutée à la contrainte `trips_source_check`.
- **RPC** `get_recurring_trips_stats()` (SECURITY DEFINER) : total + créations par jour sur 7 jours. Accès `admin`/`viewer`. Utilisé par la card "Trajets récurrents" dans Admin → Statistiques.

## Durcissement sécurité (juin 2026)

Correctifs appliqués suite au scan sécurité :

- **Auth gates sur edge functions sensibles** : `convert-blog-images` exige un JWT admin (vérifie `has_role(_, 'admin')`). `generate-recurring-trips`, `sync-calendar-trips`, `recalculate-distances` n'acceptent plus que le service role key (Bearer), un token cron dédié (`RECURRING_TRIPS_CRON_TOKEN`) ou un `x-cron-secret` valide.
- **Ownership check** sur `recalculate-distances` : un utilisateur authentifié ne peut déclencher le recalcul que pour ses propres trajets. Le mode batch (sans `tripId`) est autorisé pour un utilisateur connecté mais filtré sur `user_id = auth.uid()` et `deleted_at is null` ; seul le cron/service role traite l'ensemble des utilisateurs.
- **HMAC-signed OAuth state** : `google-calendar-auth` et `outlook-calendar-auth` signent maintenant `state` (HMAC-SHA256 sur `user_id|nonce|exp` avec `SUPABASE_SERVICE_ROLE_KEY` comme clé) et vérifient signature + expiration au callback. Empêche la forgery de `user_id` dans le flux OAuth.
- **XSS reports** : helper `esc()` dans `src/lib/print-utils.ts`. Toutes les données utilisateur interpolées dans le HTML/JS du rapport sont échappées (titres, adresses, motifs, plaques).
- **Storage `feedback-images`** : policy INSERT scopée au préfixe `<auth.uid()>/...` — un user ne peut uploader que dans son propre dossier.
- **Audit `report_shares`** : policy SELECT admin ajoutée pour permettre l'audit des liens partagés sans casser l'accès public via service role.
- **Dépendances** : `html2pdf.js` et `vitest` mis à jour pour corriger les vulnérabilités critiques remontées par le scan.

Secrets associés (Supabase Vault / env edge) : `CRON_SECRET`, `RECURRING_TRIPS_CRON_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`.


## Partenaires sortants (juin 2026)

Système d'affiliation **sortante** (IKtracker → partenaires type Qonto, Indy), distinct des codes affiliés entrants (`affiliate_codes`).

- **Table** `outbound_partners` : catalogue (slug, name, logo_url, tagline, description, `category` enum, `target_url`, `commission_amount`, `commission_model` enum cpa/cps/cpc, is_active, priority, `target_personas` text[], `target_pages` text[]). RLS : `SELECT` public sur `is_active = true`, `ALL` réservé admin.
- **Table** `partner_clicks` : tracking serveur des clics (partner_id, user_id?, session_id, page, placement, persona, referrer, user_agent, ip_address). INSERT public autorisé, SELECT réservé admin/viewer.
- **Edge function** `partner-redirect` (publique, no JWT) : `GET /functions/v1/partner-redirect?slug=qonto&page=/&placement=inline_card&sid=...` → enregistre un clic puis 302 redirect vers `target_url` avec UTM auto-injectés (`utm_source=iktracker`, `utm_medium=partner_card`, `utm_content=<placement>`, `utm_campaign=<page>`).
- **RPC** `get_partner_stats(days_back)` : total_clicks, unique_sessions, estimated_revenue (clics × commission × 4% conversion), top_page, last_click_at — filtre admins/IPs exclues. Accès admin/viewer.
- **RPC** `get_partner_clicks_by_day(_partner_id?, days_back)` : courbe clics/jour pour graphiques admin.
- **Frontend** : composants `<PartnerCard />` (bloc inline, max 1/page) et `<PartnerStrip />` (bandeau footer multi-logos). Hook `usePartners({ page, persona, limit })` avec ciblage `target_pages` + `target_personas`. Liens toujours `rel="sponsored nofollow noopener"`. Onglet Admin → Coûts → Partenaires pour CRUD.
- **config.toml** : `[functions.partner-redirect] verify_jwt = false` (endpoint public — l'auth utilisateur est résolue best-effort via bearer optionnel).
- **Seeds** : Qonto + Indy insérés en `is_active = false` avec URLs placeholder. Aucun affichage public tant que l'admin n'a pas activé et renseigné les vraies URLs d'affiliation.



## Emails — Envoi via Resend (novembre 2026)

Bascule du système d'envoi d'emails de l'infra Lovable Emails vers **Resend** (via connector gateway Lovable) pour supporter les **pièces jointes PDF**.

- **Lovable Emails désactivés** : `email_domain--toggle_project_emails(enabled=false)`. Le sous-domaine `notify.iktracker.fr` reste délégué (NS `ns3/ns4.lovable.cloud`) tant que l'utilisateur n'a pas retiré les enregistrements chez son registrar.
- **Connector Resend** lié au projet — secrets injectés : `RESEND_API_KEY` (managed), utilisé via gateway `https://connector-gateway.lovable.dev/resend` avec `Authorization: Bearer $LOVABLE_API_KEY` + `X-Connection-Api-Key: $RESEND_API_KEY`.
- **Domaine expéditeur** : `iktracker.fr` (racine) — `FROM_EMAIL = "IKtracker <releves@iktracker.fr>"`, `reply_to = contact@iktracker.fr`. Nécessite validation SPF/DKIM/DMARC de `iktracker.fr` côté Resend (indépendant du sous-domaine `notify` délégué à Lovable).
- **Edge function** `send-accountant-report` réécrite :
  - Génère le HTML des relevés (période + cumul annuel).
  - Rend chaque relevé en **PDF** via **Browserless** (`POST https://production-sfo.browserless.io/pdf`, A4 avec `printBackground: true` et marges 18/14mm).
  - Envoie l'email via Resend avec les **2 PDF en pièces jointes** (base64) + liens sécurisés `https://iktracker.fr/temporaryreport/:id` (TTL 7j) en secours.
  - Header `Idempotency-Key: accountant-<user_id>-<period_start>` pour éviter les doublons.
- **Dépendances supprimées** : plus d'appel à `send-transactional-email`, plus de queue pgmq pour ce flux.
- **Cron** inchangé : `send-accountant-report-daily` (7h UTC).

## Relevé mensuel automatique à l'utilisateur (juillet 2026)

Envoi automatique du relevé kilométrique **à l'utilisateur lui-même** (distinct de l'envoi comptable).

- **Nouvelles colonnes `user_preferences`** :
  - `user_monthly_report_enabled boolean NOT NULL DEFAULT true` — opt-out par utilisateur.
  - `user_monthly_report_last_sent_at timestamptz` — anti-doublon (25 j min entre deux envois).
- **Edge function** `send-user-monthly-report` :
  - Récupère les users avec `user_monthly_report_enabled = true`.
  - Génère 2 relevés HTML → PDF (Browserless) : **mois précédent** + **cumul année civile en cours**.
  - Injecte un bloc **Profil véhicule** en tête de PDF (immatriculation, marque/modèle, motorisation, puissance fiscale, barème appliqué — bonus 20 % pour 100 % électrique).
  - Envoie via Resend (`releves@iktracker.fr`) avec 2 PDF en pièces jointes + 2 liens publics `https://iktracker.fr/temporaryreport/:id` appuyés par `report_shares` (TTL 7 j).
  - Idempotency key : `user-monthly-<user_id>-<year>-<month>`.
  - Endpoint POST accepte `{ user_id, dry_run?, override_email? }` pour test on-demand (bypass des filtres date/anti-doublon).
- **Cron** `send-user-monthly-report` : `0 7 15 * *` (**15 du mois, 07:00 UTC**), token lu depuis `vault.decrypted_secrets.email_queue_service_role_key`.
- **UI** : toggle « Relevé mensuel automatique » dans Préférences (activé par défaut).
- **Archivage durable** : après génération, le PDF mensuel est uploadé dans le bucket privé `report-archives` et indexé dans `report_archives` (helper partagé `supabase/functions/_shared/report-pdf.ts` → `archiveReportPdf`).

## Archive des relevés (`/app/archive`, juillet 2026)

- **Bucket privé** `report-archives` — chemin `{user_id}/{kind}/{period_start}-{slug}.pdf`. Aucune policy `storage.objects` : l'accès passe exclusivement par des URL signées (5 min) générées côté serveur avec la clé service role.
- **Table** `public.report_archives` : `user_id`, `kind` (`monthly` | `annual`), `period_label`, `period_start`, `period_end`, `storage_path`, `trip_count`, `total_km`, `total_ik`, `file_size`, unique sur `(user_id, kind, period_start, period_end)`. RLS : lecture et suppression réservées au propriétaire ; écriture réservée au service role.
- **Edge function** `report-archive` (JWT requis, tout scopé sur `auth.uid()`) :
  - `POST { action: 'signed_url', id }` → URL signée 5 min du PDF archivé.
  - `POST { action: 'generate_annual', period_start, period_end, label? }` → génère le relevé d'exercice (Browserless) et l'archive. Erreur 400 si aucun trajet sur la période.
- **Module partagé** `supabase/functions/_shared/report-pdf.ts` : `buildReportBody`, `wrapForPdf`, `renderPdf`, `archiveReportPdf` (mutualisé avec `send-user-monthly-report`), `send-accountant-report` et `report-archive`).

### Robustesse des relevés (Lot 3)

- **`supabase/functions/_shared/config.ts`** : source unique pour `FRONTEND_URL`, `BROWSERLESS_BASE`, `RESEND_GATEWAY`, `FROM_EMAIL`, `REPLY_TO`, `SHARE_TTL_DAYS`, `MAX_PDF_BYTES` (8 Mo), `MAX_PDF_TRIP_ROWS` (3000), `DB_PAGE_SIZE` (1000).
- **`fetchTripsForPeriod(admin, userId, start, end)`** (dans `report-pdf.ts`) : lecture paginée des trajets par pages de 1000 (`range`), utilisée par `report-archive`, `send-user-monthly-report` et `send-accountant-report`. Supprime la troncature silencieuse à 1000 lignes sur les relevés annuels.
- **Garde de taille PDF** : `renderPdf` échoue explicitement au-delà de `MAX_PDF_BYTES` ; au-delà de `MAX_PDF_TRIP_ROWS` le tableau est tronqué et une mention indique le nombre de trajets non détaillés (les totaux restent complets).
- **`partner-api`** : la résolution d'un utilisateur par e-mail utilise désormais une pagination réelle (`listUsers` par pages de 200, arrêt anticipé) au lieu d'un unique `perPage: 1000`.
- **Validation d'entrée** : `vehicle-lookup` et `test-bot-rendering` renvoient `400 {"error":"Invalid JSON body"}` sur corps vide ou JSON invalide (au lieu d'une 500).
- **`supabase/config.toml`** : `verify_jwt` déclaré explicitement pour toutes les fonctions (publiques : `meta-renderer`, `track-event`, en plus des existantes ; protégées : `report-archive`, `send-user-monthly-report`, `wavespeed`, `google-maps-key`, `gsc-analytics`, `marina-analyze`, `calendar-debug`, `generate-recurring-trips`, `purge-duplicate-trips`, `linkedin-weekly-post`, `linkedin-post-audit`, `test-bot-rendering`).
- **Frontend** : page desktop-only `/app/archive` (`src/pages/Archive.tsx`), entrée « Archive relevés » dans `DesktopSidebar`. Liste groupée par année, aperçu PDF en modale iframe, téléchargement, bouton « Générer le relevé annuel » sur le dernier exercice clos (dates dérivées de `fiscalYearStartMonth`/`fiscalYearStartDay`).
- **Rétroactif** : non — l'archive se remplit à partir des envois du 15 suivants.



## Extension utilisateurs API partenaire (juillet 2026)

Les utilisateurs provisionnés via `partner-api` (`findOrCreateIktrackerUser`) bénéficient désormais du relevé mensuel automatique :

- **Provisioning** : après création du mapping `partner_users`, `partner-api` fait un `upsert` sur `user_preferences (user_id)` — les défauts (`user_monthly_report_enabled = true`) s'appliquent. Backfill effectué pour les utilisateurs existants.
- **Nouveau webhook `monthly_report.sent`** émis par `send-user-monthly-report` après chaque envoi réussi. Payload :
  ```json
  {
    "event": "monthly_report.sent",
    "payload": {
      "iktracker_user_id": "...",
      "external_user_id": "...",
      "period_label": "octobre 2026",
      "ytd_label": "cumul 2026",
      "month_url": "https://iktracker.fr/temporaryreport/...",
      "ytd_url":   "https://iktracker.fr/temporaryreport/...",
      "month_trip_count": 12, "month_total_km": 340.5, "month_total_ik": 178.2,
      "ytd_trip_count": 128,  "ytd_total_km": 3820.1, "ytd_total_ik": 1994.4,
      "expires_at": "2026-11-22T07:00:00Z"
    },
    "timestamp": "2026-11-15T07:00:12Z"
  }
  ```
  Signé HMAC-SHA256 (`X-IKtracker-Signature: sha256=<hex>`). La clé est lue dans l'ordre suivant : `partner_webhooks.hmac_secret`, puis la variable d'environnement `IKTRACKER_WEBHOOK_SECRET` comme fallback. Fired uniquement pour les partenaires ayant `monthly_report.sent` dans leur array `events`. Dictadevi (et autres partenaires) doivent l'ajouter côté enregistrement du webhook pour être notifiés — c'est un pull côté partenaire vers `month_url`/`ytd_url` (liens sécurisés 7 j) plutôt qu'un push de données binaires.

## Filtres calendrier "événements personnels" (juillet 2026 — Niveau 1)

Pour éviter que des événements personnels (anniversaires, rappels, tâches, événements récurrents sans lieu) génèrent des trajets parasites, `sync-calendar-trips` applique une fonction déterministe `shouldSkipEvent(event)` avant `createTripFromEvent`. Basée sur des signaux **RFC 5545 / Google Calendar API / Microsoft Graph** explicites — aucun ML, aucun matching de mots-clés :

| Signal | Source | Comportement |
|---|---|---|
| `transparency = TRANSPARENT` (Google/ICS) ou `showAs = free` (Outlook) | RFC 5545 `TRANSP` | Skip — l'utilisateur est marqué "disponible", ce n'est pas un déplacement pro |
| `eventType = birthday` / `fromGmail` / `outOfOffice` / `focusTime` / `workingLocation` | Google Calendar API `eventType` | Skip — types explicitement non-professionnels |
| `categories` contient `Birthday` / `Anniversaire` / `Holiday` | ICS `CATEGORIES` | Skip |
| Événement all-day (`DTSTART;VALUE=DATE`) sans `LOCATION` | RFC 5545 | Skip — anniversaire, fête, jour férié |
| Récurrent all-day (`RRULE` + all-day) | RFC 5545 | Skip — patterns anniversaires annuels |

Les événements horaires **sans lieu** sont conservés (créés en `pending_location`) car ils peuvent correspondre à un vrai rendez-vous à compléter manuellement. Extension possible en Niveau 2 (opt-out par calendrier utilisateur) documentée dans la mémoire projet.

## Intégrations d'agents (MCP — juillet 2026)

Serveur MCP OAuth 2.1 exposant les données IKtracker à ChatGPT / Claude / Cursor via le protocole Model Context Protocol.

- **Entrée** : `src/lib/mcp/index.ts` (`defineMcp` + `auth.oauth.issuer`, issuer construit depuis `VITE_SUPABASE_PROJECT_ID`, audience `authenticated`).
- **Outils** (`src/lib/mcp/tools/`) :
  - `list_vehicles` — véhicules de l'utilisateur (immat, marque/modèle, motorisation, CV).
  - `list_trips` — trajets filtrables (date, statut, véhicule).
  - `get_ytd_summary` — cumul année en cours (km, IK, nombre de trajets).
  - `create_trip` — création d'un trajet (`needsApproval = true`).
  - `update_trip` / `delete_trip` — modification et suppression douce d'un trajet.
  - `list_blog_posts` / `get_blog_post` / `create_blog_post` / `update_blog_post` — blog, écriture admin.
  - `list_support_messages` / `get_support_thread` / `reply_support_message` / `mark_message_status` — messages support, admin uniquement.
- **Edge Function** : `supabase/functions/mcp/index.ts` — auto-générée par `@lovable.dev/mcp-js/stacks/supabase/vite` à chaque build Vite. **Ne pas éditer à la main**. Déployée avec `verify_jwt = false` (la vérification OAuth est faite par mcp-js contre l'issuer Supabase direct).
- **OAuth 2.1** : Supabase Auth agit comme Authorization Server (DCR activé via `supabase--configure_oauth_server`). Chaque connexion se fait au nom de l'utilisateur — RLS s'applique.
- **Page de consentement** : `/.lovable/oauth/consent` (`src/pages/OAuthConsent.tsx`) — affiche le nom du client, boutons Approuver/Refuser, redirige vers l'auth si non connecté (préserve `next=`).
- **URL publique du serveur MCP** : `https://<project-ref>.supabase.co/functions/v1/mcp` — à coller dans ChatGPT/Claude "Add MCP server".
- **Manifest** : `.lovable/mcp/manifest.json` — régénéré à chaque modification via `app_mcp_server--extract_mcp_manifest`.

## Changelog

- vehicle-lookup : suppression du repli « données simulées » (renvoie notFound, saisie manuelle).


- **4.6.7** (29 août 2026) — Worker `iktracker-bot-router` redéployé en production (user-agents IA complétés : `perplexity-user`, `mistralai-user`, etc.) ; e-mail automatique `admin-reply` à l'utilisateur sur réponse depuis /admin.

- **4.5** (23 août 2026) — GEO : qualité des réponses non-200 et politique robots explicite :
  1. **Vrai 404 bots** — le fallback de `meta-renderer` servait une page générique en **HTTP 200** pour tout chemin inconnu (soft 404 massif pour Googlebot/GPTBot/PerplexityBot). Il renvoie désormais un **HTTP 404** + `noindex, nofollow` (`PageMeta.noindex`), propagé tel quel par le Worker `iktracker-bot-router`. Côté SSR applicatif, `/blog/$slug` lève `notFound()` (404) au lieu d'un 200 « article introuvable ». Fonction redéployée.
  2. **robots.txt restructuré** — conformité RFC 9309 : un agent matchant un bloc nominatif ignore le bloc `User-agent: *`, donc GPTBot & co. échappaient aux `Disallow` des routes privées. Les Disallow sont désormais répétés dans chaque bloc. Bloc IA élargi : ClaudeBot, OAI-SearchBot, Claude-User, Claude-SearchBot, Perplexity-User, Applebot-Extended, Meta-ExternalAgent, Meta-ExternalFetcher, MistralAI-User.
  3. **Nœud d'identité complet** — schéma `Organization` centralisé dans `src/lib/seo-schemas.ts` : `legalName: Voluntas Novare`, `email`, `postalAddress` (13210 Saint-Rémy-de-Provence), `contactPoint` avec email, `sameAs` (LinkedIn fondateur, page auteur, GitHub). Consommé par `src/routes/__root.tsx` (plus de JSON-LD inline dupliqué) et par le `publisher` de `SoftwareApplication`.

- **4.2** (20 août 2026) — Optimisations critiques de scalabilité (audit perf) :
  1. **N+1 `sync-calendar-trips`** : cache mémoire par utilisateur (`UserSyncCache`) — les vérifications d'existence/similarité de trajets passent de ~3 requêtes SQL par événement calendrier (≈ 550 000 requêtes, 250 s de temps DB cumulé) à 3 requêtes paginées pré-chargées par utilisateur et par run. Les INSERT sont rejoués dans le cache pour préserver la sémantique de déduplication intra-run. Cf. section `sync-calendar-trips` > Performance.
  2. **RLS initplan** : réécriture mécanique des **136 policies** référençant `auth.uid()` brut en `(select auth.uid())` (migration dynamique parcourant `pg_policies`, DROP/CREATE à l'identique sinon). Permissions strictement inchangées (156 policies avant/après), `auth.uid()` passé d'une évaluation par ligne à un initplan par requête. Cf. section RLS Pattern.

- **4.1** (4 août 2026) — Audit post-consolidation, 4 correctifs :
  1. **Soft 404 bots supprimés** — `meta-renderer` importe désormais
     `supabase/functions/_shared/blog-redirects.ts` et renvoie un vrai **301** pour les
     22 slugs de blog consolidés (auparavant : page générique en 200 pour Googlebot et les
     crawlers IA). Le Worker `iktracker-bot-router` interroge le meta-renderer en
     `redirect: 'manual'` et **propage** ce 301.
  2. **Source de vérité unique des redirections** — `supabase/functions/_shared/blog-redirects.ts`,
     miroirs vérifiés par `node scripts/validate-blog-redirects-sync.cjs`
     (compare `src/lib/blog-redirects.ts` et `LEGACY_REDIRECTS` du Worker ; exit 1 si dérive).
  3. **Sitemap unifié** — l'Edge Function `sitemap` devient un simple proxy de la route SSR
     (99 URLs, plus aucun article archivé listé).
  4. **Nettoyage éditorial** — liens internes des articles publiés pointant vers des slugs
     archivés réécrits vers l'article pilier (9 occurrences sur 4 articles) ;
     couverture manquante générée pour `controle-urssaf-liste-des-pieces-a-fournir` ;
     `robots.txt` remis à jour (pages clés) ; alias `/admin` passé en 301.

- **4.0** (3 août 2026) — Désambiguïsation du blog (consolidation, pruning, réorientation). **19 articles redondants** passés en `status = 'archived'` (retirés des listes et du sitemap, toujours accessibles en URL directe) sur les clusters « frais réels vs forfait », « URSSAF / anti-redressement », « calcul / étapes » et « barème 2026 ». **3 articles réorientés** (nouveau slug, nouveau titre, contenu réécrit sur une intention distincte) : `seuil-rentabilite-frais-reels-kilometrage-annuel`, `controle-urssaf-liste-des-pieces-a-fournir`, `declaration-2042-ou-reporter-ses-indemnites-kilometriques`. **23 redirections 301** ajoutées dans `LEGACY_REDIRECTS` du Worker `iktracker-bot-router` (redéployé) **et** dupliquées côté application dans `src/lib/blog-redirects.ts`, consommées par `beforeLoad` de `src/routes/blog/$slug.tsx` — les 301 sont donc effectives en SSR même tant que le Worker est court-circuité par l'Orange-to-Orange (cf. 3.8). Note : le déploiement Worker signale toujours l'échec des routes de la zone `iktracker.com`, absente du compte Cloudflare.

- **3.9** (3 août 2026) — Correctif blog public : la table `public.blog_posts` n'avait **aucun GRANT** (Data API inaccessible) et la policy admin, non restreinte à `authenticated`, faisait échouer `has_role` pour le rôle `anon` (`42501 permission denied for function has_role`) — résultat : blog vide pour tous les visiteurs malgré 75 articles publiés. Ajout de `GRANT SELECT` (anon) / CRUD (authenticated) / `ALL` (service_role) sur `blog_posts`, GRANTs sur `blog_slug_blacklist` (authenticated + service_role) et `blog_api_keys` (service_role seul). Policies `Admins can manage all posts` et `Anyone can read published posts` recréées avec clause `TO` explicite.


- **3.8** (3 août 2026) — Diagnostic **Orange-to-Orange** : l'origine Lovable étant elle-même derrière Cloudflare, les Workers de la zone cliente sont court-circuités et `iktracker-bot-router` n'est jamais invoqué sur `iktracker.fr` (pré-rendu bots mort en production, 0 invocation). Worker préparé pour la bascule en **Custom Domain** : constante `ORIGIN_HOST = iktracker.lovable.app`, helper `fetchOrigin()` sur les 4 passthroughs (assets, routes privées, fallback sitemap, utilisateurs) et garde-fou anti-boucle renvoyant une 503 explicite si l'origine redirige vers l'apex. Worker redéployé et validé sur `…workers.dev` (titre `/artisans` correct pour GPTBot). Bascule DNS en attente du retrait de `iktracker.fr` des domaines personnalisés côté hébergeur.

- **3.7** (3 août 2026) — Audit SEO/GEO Semrush sur `/artisans` (0 mot-clé positionné en base FR) et correction : ciblage repositionné sur le champ « frais kilométriques » (1 900 rech./mois, KD 30) côté React **et** côté `meta-renderer` (titre, H1, description, tableau barème brut, 2 questions FAQ à volume réel, JSON-LD `HowTo` + dates). Maillage interne ajouté vers `/artisans` depuis `/bareme-ik-2026`, `/frais-reels`, `/fonctionnalites` et `/expert-comptable`. Fonction `meta-renderer` redéployée. **Point ouvert** : le pré-rendu bots n'est plus servi en production (toutes les pages renvoient le HTML SPA par défaut pour Googlebot/GPTBot/PerplexityBot) — la fonction `meta-renderer` répond pourtant correctement en appel direct, la régression se situe donc au niveau du Worker Cloudflare `iktracker-bot-router`.

- **3.6** (3 août 2026) — Désambiguïsation IA généralisée : `DISAMBIGUATION_HTML` + `DISAMBIGUATION_JSONLD` injectés dans **toutes** les pages pré-rendues par `meta-renderer`, sources de vérité alignées (`public/llms.txt`, `public/knowledge.json`, `src/lib/seo-schemas.ts`). Trois nouvelles landings statiques pré-rendues et ajoutées au sitemap : `/fonctionnalites` (0.9, weekly), `/artisans` + alias `/devis-chantier` (partenaire DictaDevi, dofollow), `/independants` + alias `/acquisition-de-clients` et `/indépendants` (partenaire Crawlers.fr, dofollow). LinkedIn : bloc GEO **exactement 1** question/réponse imposé côté génération et côté audit (`geoBlockOk` bloquant), scope éditorial élargi à 6 familles de contenu sur un cycle de 10 mois avec anti-redondance sur les 12 derniers posts.



- **3.5** (30 juillet 2026) — Audit LinkedIn ancré sur la doc technique : `linkedin-post-audit` embarque désormais sa propre copie de `docs-context.ts` (le générateur écrit dans les deux fonctions) et injecte jusqu'à 5 sections pertinentes comme source de vérité. Nouveau `factual_score` /10 avec liste `unverified_claims`, intégré au score composite (contenu 5 pts + vérifiabilité 5 pts) et bloquant pour la validation (`factual_score ≥ 8`) ; un échec factuel force une itération même en plateau.
- **3.4** (30 juillet 2026) — Boucle d'amélioration itérative LinkedIn : score composite /100 calculé côté serveur (40 pts déterministes + 60 pts éditoriaux pondérés hook ×3 / impressions ×2 / contenu ×1). Chaque correction relance un cycle d'audit jusqu'à `score ≥ 85` et `hook_score ≥ 8`. Garde-fous : 3 itérations max, détection de plateau (< 3 pts de gain), rejet d'un texte réécrit non conforme. Nouveaux statuts `max_attempts`, `plateau`, `fix_invalid`.
- **3.3** (30 juillet 2026) — Boucle qualité LinkedIn : nouvelle Edge Function `linkedin-post-audit` (cron `*/5 * * * *`) qui relit chaque post publié ~5 min après, l'audite (hook, potentiel d'impressions, contrôles déterministes de forme) et déclenche automatiquement une republication corrigée via `?mode=repost` en conservant le média. Nouvelles colonnes d'audit sur `linkedin_post_log`.
- **3.2** (27 juillet 2026) — Recalcul IK opt-in : la modif d'un véhicule (CV fiscaux, statut électrique) ne recalcule plus systématiquement les trajets passés. Nouvelle case « Mettre à jour les trajets passés » dans `VehicleForm` (côté app) et paramètre `update_past_trips` dans `PATCH /vehicles/:id` de l'API partenaire. Par défaut, seuls les trajets à venir utilisent le nouveau barème. Nouveau endpoint `GET /vehicles` (liste), webhook `vehicle.updated` enrichi (`changed[]`, `update_past_trips`, `recalculated_trips`).
- **3.1** (27 juillet 2026) — Renforcement anti-doublons des trajets à compléter : normalisation partagée en base (`normalize_trip_dedupe_text`), purge rétroactive par `date + destination + intitulé`, et trigger comptes liés (`sync_linked_trip_ins`) qui fusionne les variantes d'adresse au lieu de recréer un doublon. `sync-calendar-trips` applique la même garde avant insertion.
- **3.1** (29 septembre 2026) — `user_preferences.default_vehicle_id` (FK `vehicles`, ON DELETE SET NULL) : véhicule par défaut persisté en base (synchro `usePreferences`), présélectionné à l'ouverture d'un nouveau trajet. Exposé dans l'API partenaire : `GET /preferences` le retourne, `PUT|PATCH /preferences` l'accepte (validation d'appartenance, `null` pour effacer), webhook `preferences.updated` enrichi.
- **3.0** (27 juillet 2026) — API partenaire : endpoint `/preferences` étendu en lecture + écriture pour `calendar_import_mode` **et** `ik_rate_override` (`auto`|`tier1`|`tier2`|`tier3`). `PATCH` accepté en plus de `PUT`. Webhook `preferences.updated` enrichi (`ik_rate_override` + tableau `changed[]`). Filtrage rétroactif des doublons dans les trajets à compléter (`pending_location`) pour tous les utilisateurs.

- **2.9** (27 juillet 2026) — Consolidation domaine sur l'apex `iktracker.fr` (www + .com → 301 apex). Ajout du déploiement Wrangler du Worker Cloudflare (`cloudflare-worker/wrangler.toml` + README) et de la map `LEGACY_REDIRECTS` (8 slugs legacy → slugs modernes). Audit sitemap : `/marina` retiré, `/signup` dépriorisé à 0.5, `/meilleure-application-...` remonté à 1.0, `/bareme-ik-2026` passé en `monthly`. `robots.txt` : `/admin` et `/admin/` bloqués explicitement.

- **2.81** (24 juillet 2026) — Sitemap Edge Function : suppression des `lastmod` statiques non-page-specific conformément à la politique sitemap. `robots.txt` enrichi de `Disallow` explicites pour `/app/`, `/auth`, `/unsubscribe`, `/temporaryreport/`, `/sso`, `/offline`, `/debug/`, `/.lovable/oauth/consent`.
- **2.8** (24 juillet 2026) — Ajout Niveau 1 filtres calendrier (`shouldSkipEvent`) + section Intégrations d'agents (MCP OAuth). Documentation du fallback `IKTRACKER_WEBHOOK_SECRET` pour la signature HMAC des webhooks partenaires.
- **2.7** (24 juillet 2026) — Relevé mensuel automatique utilisateur (15 du mois) + webhook `monthly_report.sent` + auto-provisioning des `user_preferences` pour les users partenaires.

## Backfill couvertures blog (Wavespeed)

- Edge function `backfill-blog-covers` (verify_jwt=false) : génère une couverture photoréaliste (flux-dev, 1216x640) pour les articles publiés sans visuel ou pointant vers un stockage externe, upload dans le bucket `blog-images`, met à jour `featured_image_url`.
- Garde-fou : table `public.maintenance_flags` (cle `backfill_blog_covers`) — la fonction ne s' exécute que si `enabled = true` (sinon service_role ou JWT admin requis). Flag remis à `false` après le backfill.
- Résultat août 2026 : 79 articles publiés, 0 sans image (49 couvertures générées).

## A/B testing (hero H1)

- Colonne `marketing_analytics.variant` (`text`, nullable) + index partiel `idx_marketing_analytics_variant`.
- Attribution 50/50 côté client (`src/lib/ab-test.ts`, clé localStorage `ab_hero_h1_v1`), envoyée dans chaque évènement via `track-event`.
- RPC `get_ab_test_results(days_back int)` (SECURITY DEFINER, EXECUTE réservé à `authenticated`) : renvoie par variante le nombre de sessions distinctes pour visiteurs, clics CTA, vues signup, démarrages et inscriptions.
- Restitution : la carte « Test A/B » a été retirée de /admin > Stats (`src/components/admin/ABTestCard.tsx` supprimée, section sortie de `DEFAULT_SECTION_ORDER`). La RPC `get_ab_test_results` reste en base et permet de relancer la requête à la demande pour l'historique du test.
- SSR : la variante de contrôle (A) est toujours rendue côté serveur pour Googlebot ; le swap n'a lieu qu'après hydratation.

## Correction éditoriale GEO (19/08/2026)

Migration de contenu (pas de changement de schéma) sur `blog_posts` (`status = 'published'`) :

- **Autorité citée** : une occurrence sur deux de « URSSAF » apparaissant dans un contexte de barème kilométrique (`barème[^.]{0,40}URSSAF`) a été remplacée par « DGFiP (BOFiP) ». L'alternance est volontaire : l'URSSAF reste pertinente pour l'exonération de cotisations, la DGFiP/BOFiP est l'autorité correcte pour le barème kilométrique. 30 articles concernés → 22 conservent encore la formulation URSSAF.
- **Superlatifs non sourcés** purgés : `100 % conforme` → `conforme`, `sans risque` → `en limitant fortement le risque`, `reconnu par l'administration` → `conçu pour répondre aux exigences de l'administration`. Les énumérations de type « erreur n°1 » n'ont pas été touchées (faux positif de l'audit).

Côté front, mêmes corrections ciblées sur `BaremeIK2026.tsx`, `NoteDeFraisKilometrique.tsx`, `FraisReels.tsx`, `routes/bareme-ik-2026.tsx` et `EnhancedMarketingFooter.tsx` (lien source du barème repointé vers `impots.gouv.fr`).

### Sauvegarde du contenu blog (19/08/2026)

- Table `public.blog_posts_content_backup` (`post_id`, `content`, `reason`, `created_at`), index `(post_id, created_at DESC)`.
- Lecture réservée aux admins (`has_role(auth.uid(), 'admin')`), `service_role` en écriture.
- Snapshot `baseline_2026_08_19` inséré une seule fois par article (INSERT ... WHERE NOT EXISTS → migration rejouable).
- Règle : toute future purge/réécriture en masse de `blog_posts.content` doit d'abord insérer une ligne de sauvegarde avec un `reason` dédié, puis rester idempotente (garde `WHERE content ~* ...` sur le motif ciblé).
- Limite connue : la purge des superlatifs du 19/08/2026 a été appliquée avant la mise en place de cette table ; son état d'origine n'est pas restaurable, le baseline capture le contenu post-purge.

### RPC `get_ab_test_results` — nettoyage

- Suppression du `ORDER BY variant` dans le sous-select agrégé en `jsonb` (sans effet sur `jsonb_agg`, le tri est fait côté UI).
- Depuis le 19/08/2026 : contrôle d'accès `has_admin_or_viewer_role(auth.uid())` en tête de fonction (sinon `Access denied`), `EXECUTE` révoqué de `PUBLIC`/`anon`. Les sessions admin/viewer et les IP de `excluded_ips` sont exclues **au niveau session** (toute la session est écartée dès qu'un évènement interne est détecté), pour ne pas polluer le dénominateur visiteurs.

## Jobs backend (P2 — scalabilité, 20/08/2026)

Norme : tout traitement long, coûteux ou asynchrone appartient au backend ; l'onglet n'est qu'une fenêtre de suivi.

### Table `public.background_jobs`

- Colonnes : `id`, `kind`, `user_id`, `status` (`queued|running|succeeded|failed`), `phase`, `progress`, `processed`, `total`, `params`, `result`, `error`, `created_at`, `started_at`, `finished_at`.
- RLS : lecture par le propriétaire (`auth.uid() = user_id`) et les admins ; écriture réservée à `service_role`.
- Watchdog `cleanup-background-jobs` (pg_cron) : passe en `failed` les jobs bloqués > 30 min, purge les jobs > 30 jours.

### Helper `supabase/functions/_shared/jobs.ts`

- `createJob(supabase, kind, userId, params)` → `JobHandle` (`setPhase`, `setProgress`, `succeed`, `fail`).
- `runDetached(fn)` → `EdgeRuntime.waitUntil`, le traitement survit à la réponse HTTP.
- `jobAcceptedResponse(job, corsHeaders)` → `202 { job_id }`.

### Fonctions migrées

- `recalculate-distances` (mode batch) : appel utilisateur → `202 { job_id }` + boucle Distance Matrix en tâche de fond, progression tous les 5 trajets. L'appel cron/service garde le contrat synchrone.
- `sync-calendar-trips` : appel utilisateur → `202 { job_id }`, la synchronisation (refresh tokens, Google/Outlook/ICS, Distance Matrix, écriture des trajets) tourne en tâche de fond. Cron/service inchangé.

### Front

- `src/hooks/useBackgroundJob.ts` : polling (2,5 s) du dernier job d'un `kind`, ré-attachement automatique au montage si un job est encore `running`/`queued`. Utilisé par `MesTrajets.tsx` (recalcul) et `CalendarConnections.tsx` (synchronisation). Fermer l'onglet ou recharger n'interrompt plus le traitement.

## Indexation automatique (Indexing API + IndexNow — 20/08/2026)

Route serveur TanStack `POST /api/public/submit-indexing` (`src/routes/api/public/submit-indexing.ts`).

**Authentification** : en-tête `x-cron-secret` (valeur `CRON_SECRET`) pour le cron, ou `Authorization: Bearer <jwt>` d'un utilisateur avec le rôle `admin`.

**Corps accepté**
- `dryRun: true` — liste les URLs sans rien envoyer.
- `urls: string[]` — soumission ciblée (chemins relatifs acceptés).
- `sinceHours: number` (défaut 26, max 720) — fenêtre de collecte automatique.

**Collecte automatique** : `blog_posts` avec `status = 'published'`, `seo_indexable = true`, et `updated_at` ou `published_at` dans la fenêtre. Limite 200 URLs par exécution, 190 max envoyées à Google (quota 200/jour).

**Fournisseurs**
- **IndexNow** (Bing, Yandex, Naver) : opérationnel. Clé `2441b032331572cd67fa3ff3e40d9c17`, fichier de vérification `public/2441b032331572cd67fa3ff3e40d9c17.txt`. Envoi **par lots de 20 URLs**, espacés de 3 s, avec **backoff exponentiel** (2 s / 4 s / 8 s, 3 tentatives) sur `429` et `5xx`. Un lot en échec transitoire (`429`/`5xx`) est journalisé avec le statut **`retry`** (une seule ligne agrégée) : la déduplication ne portant que sur les `success`, ces URLs sont automatiquement rejouées au run suivant. Une panne de configuration Google (service account absent/invalide) insère désormais une ligne `google` en `error`, remontée en admin par le bandeau `IndexingHealthBanner` (onglet Fraîcheur).
- **Google Indexing API** : nécessite un **compte de service JSON** (scope `https://www.googleapis.com/auth/indexing`), lu depuis `GOOGLE_INDEXING_SERVICE_ACCOUNT` (ou `GOOGLE_API_KEY` s'il contient le JSON). Signature JWT RS256 via WebCrypto puis échange OAuth2. Une clé API simple ne fonctionne pas.

**Table `public.indexing_submissions`** : `url`, `provider` (`google` | `indexnow`), `status`, `http_status`, `response`, `content_updated_at`, `submitted_at`. Lecture réservée aux rôles `admin`/`viewer`, écriture par `service_role`. Déduplication : **seules les soumissions en `success`** bloquent un renvoi (fenêtre glissante de 30 jours) — un échec (429, 5xx) est donc automatiquement **rejoué au run suivant**. Journalisation : une ligne par URL en cas de succès, **une seule ligne agrégée par lot en échec** (évite de gonfler la table).


**Cron** : `submit-indexing-daily`, tous les jours à `5 6 * * *` (UTC), appelle la route avec `{"sinceHours":26}`.

## Audit de fraîcheur du contenu (20/08/2026)

Route serveur TanStack `POST /api/public/content-freshness-audit` (`src/routes/api/public/content-freshness-audit.ts`).

**Principe** : l'audit ne modifie **jamais** un article. Il produit une file de travail éditoriale pour éviter les « faux refresh » (bump de `updated_at` sans révision réelle), qui pollueraient `lastmod`, `/feed.xml` et les soumissions IndexNow/Indexing API.

**Authentification** : en-tête `x-cron-secret` (valeurs acceptées : `CRON_SECRET` ou `SYNC_CRON_TOKEN`) pour le cron, ou `Authorization: Bearer <jwt>` d'un utilisateur `admin`.

**Corps accepté** : `checkLinks: boolean` (défaut `true`) — active le contrôle HTTP des liens. Les liens **internes** (relatifs, `iktracker.fr`, `www.iktracker.fr`, `iktracker.lovable.app`) sont normalisés sur l'apex et testés (15 max/article) ; les liens **sortants** sont testés séparément (10 max/article). HEAD puis repli GET sur 403/405/501, timeout 6 s, statuts mémoïsés sur la durée de l'audit pour ne tester chaque URL qu'une fois. Seuls les 404/410 sont retenus (pas de faux positif sur timeout ou anti-bot).

**Périmètre** : `blog_posts` avec `status = 'published'`, `seo_indexable = true`, `deleted_at IS NULL`.

**Signaux et pondérations**

| Code | Détection | Poids |
|---|---|---|
| `stale_12m` | `updated_at` > 12 mois | 40 |
| `stale_6m` | `updated_at` > 6 mois | 20 |
| `outdated_year` | cite N-1/N-2/N-3 sans citer l'année courante | 35 |
| `broken_internal_link` | lien interne (page IKtracker) en 404/410 | 40 |
| `broken_link` | lien sortant en 404/410 | 30 |
| `thin_content` | texte < 1200 caractères | 20 |
| `missing_meta` | `meta_description` absente ou < 70 caractères | 15 |
| `no_internal_link` | aucun lien relatif ni vers `iktracker.fr` | 15 |

Le score de priorité est la somme des poids, plafonnée à 100.

**Table `public.content_freshness_findings`** : `post_id` (unique), `slug`, `title`, `reasons` (jsonb), `score`, `status` (`pending` | `in_progress` | `dismissed` | `resolved`), `last_content_update`, `detected_at`, `resolved_at`, `dismissed_reason`. Lecture réservée aux rôles `admin`/`viewer`, écriture réservée à `admin` (+ `service_role`).

**Préservation de l'état éditorial** : l'audit quotidien ne réécrit jamais le `status`. Les signalements en `in_progress` ou `dismissed` sont *verrouillés* — seules les colonnes de détection (`slug`, `title`, `reasons`, `score`, `last_content_update`, `detected_at`) sont rafraîchies. Seuls les signalements nouveaux, `pending` ou `resolved` sont (ré)ouverts en `pending`. Les articles redevenus sains voient leurs signalements `pending` passés en `resolved`, par lots de 100 `post_id` (évite le dépassement de longueur d'URL PostgREST) et avec contrôle d'erreur.

**Cron** : `content-freshness-audit-daily`, tous les jours à `0 6 * * *` (UTC), corps `{"checkLinks": true}` (remplace l'ancien `content-freshness-audit-weekly`). Durée observée ~50 s pour 100 articles. Les articles sont analysés **par lots parallèles de 5**, et les statuts de liens sont mis en cache dans la table `public.link_status_cache` (`url` PK, `status`, `checked_at`), validité **7 jours**, partagée entre deux runs.

**Réponse** : `{ ok, scanned, flagged, checked_links, broken_internal_pages, broken_external_pages }`.

**Front** : onglet « Fraîcheur » de `/admin` (`src/components/admin/AdminContentFreshness.tsx`) — filtrage par statut, bouton « Lancer un audit », actions En cours / Révisé / Ignorer.

## Forum — notifications de réponses (2026-08-28)

- Table `public.forum_notifications` : `user_id`, `actor_id`, `discussion_id`, `reply_id`, `kind`, `title`, `slug`, `excerpt`, `read_at`. RLS : lecture / mise à jour / suppression limitées au propriétaire (`auth.uid() = user_id`). GRANT `SELECT, UPDATE, DELETE` à `authenticated`, `ALL` à `service_role`.
- Trigger `trg_forum_notify_on_reply` (fonction `public.forum_notify_on_reply`, SECURITY DEFINER, EXECUTE révoqué pour anon/authenticated) : à chaque insertion dans `forum_replies`, crée une notification pour l'auteur de la discussion et, le cas échéant, pour l'auteur de la réponse parente (jamais pour soi-même).
- Email : le server function `createReply` (`src/lib/forum.functions.ts`) lit les notifications créées et invoque l'edge function `send-transactional-email` avec le template `forum-reply` (`supabase/functions/_shared/transactional-email-templates/forum-reply.tsx`).
- UI : badge « Forum » dans la sidebar desktop, cloche `ForumNotificationsBell` dans le header de `/app` (mobile + desktop) et dans `MarketingNav` (donc sur `/forum` et toutes les pages publiques). Le composant ne rend rien pour un visiteur non connecté.
- Correctifs 29/08/2026 : triggers `trg_forum_notify_on_discussion` et `trg_forum_notify_on_reply` passés en `AFTER INSERT OR UPDATE OF status` (une publication différée depuis un brouillon / la modération notifie désormais), garde anti-doublon sur `reply_id`, et détection des mentions en Unicode (`@([\w\-\.]{2,40})`) pour les pseudos accentués.
- Temps réel : `public.forum_notifications` ajoutée à la publication `supabase_realtime` (`REPLICA IDENTITY FULL`). Le hook `useForumNotifications` s'abonne aux INSERT filtrés par `user_id` et calcule le nombre de non-lues via un `count: 'exact'` serveur (plus de plafond à 20).

### Animation communautaire du forum (membres synthétiques)

- Table `public.forum_bot_profiles` : personnalité stable de chaque compte d'animation (`user_id`, `disc_color`, `age_band`, `register`, `typo_rate`, `verbosity`, `active_hours`, `active_days`, `activity_weight`, `lifecycle`, `memory`, `last_discussion_at`, `last_reply_at`, `is_active`). Lecture réservée aux admins, écriture `service_role`.
- Table `public.forum_bot_runs` : journal de chaque passage (`kind` = discussion/reply, `status` = ok/skipped/rejected/error, `reason`, `model`, `output`, `target_id`). Sert aussi de compteur du quota hebdomadaire (2 discussions/semaine).
- Colonnes `is_bot` sur `forum_discussions` et `forum_replies`.
- Route SSR `src/routes/api/public/forum-bot-tick.ts` : orchestrateur, authentifié par `x-cron-secret` (`CRON_SECRET`) ou bearer admin. Choisit un membre pondéré (cycle de vie, heures d'activité, affinité de persona), génère le texte, applique les garde-fous puis insère la discussion ou la réponse avec un horodatage décalé aléatoirement.
- Cron `forum-bot-tick-hourly` (`17 * * * *`) → `/api/public/forum-bot-tick`. Deux créneaux de publication par semaine tirés de façon déterministe à partir de la clé ISO de la semaine.
- Génération de texte : `src/lib/forum/bot-generation.server.ts` appelle Mistral via le proxy Wavespeed (`WAVESPEED_API_KEY`) et bascule sur OpenRouter (`OPENROUTER_API_KEY`, modèle `google/gemini-2.5-flash`) si le modèle est indisponible.
- Garde-fous SEO (`src/lib/forum/bot-personality.ts`, testés par `bot-personality.test.ts`) : aucun contenu sur les indemnités kilométriques, barèmes ou fiscalité chiffrée, détection de doublons de titres (Jaccard ≥ 0,5), `seo_indexable = false` à la création.
- `public.forum_notify_on_reply` ignore désormais les destinataires absents de `auth.users` : les comptes d'animation ne déclenchent ni notification ni e-mail.

### Publication programmée des discussions (août 2026)

- Colonne `forum_discussions.publish_at` (timestamptz, nullable) + index partiel `forum_discussions_publish_at_idx` sur les lignes `status = 'pending'`.
- Fonction `public.forum_publish_due_discussions()` (SECURITY DEFINER, `EXECUTE` réservé à `service_role`) : passe en `published` toute discussion `pending` dont `publish_at <= now()`, en recalant `created_at` et `last_activity_at` sur la date programmée.
- Appelée à chaque passage de `/api/public/forum-bot-tick` (cron horaire) avant la génération de contenu.
- Rétention analytics : `public.purge_old_marketing_analytics()` conserve désormais 730 jours (au lieu de 90).


### Notification e-mail des réponses admin (août 2026)

- Nouveau template transactionnel `admin-reply` (`supabase/functions/_shared/transactional-email-templates/admin-reply.tsx`), enregistré dans `registry.ts` et déployé avec `send-transactional-email`.
- Déclenchement : `src/pages/Admin.tsx` (`respondMutation`) invoque `send-transactional-email` avec `recipientEmail` = e-mail du feedback, `templateData = { firstName, excerpt, conversationUrl }`. Échec e-mail non bloquant pour la mise à jour de `feedback.response`.
- Côté utilisateur : bannière desktop `src/components/AdminReplyBanner.tsx` (affichée dans `/app`, masquable via `localStorage.ik_admin_reply_banner_dismissed`) et page de discussion `/app/messages` (`src/pages/Messages.tsx`) qui marque les réponses comme lues et permet de répondre via un nouvel enregistrement `feedback`.

### Changelog 3.2 — Scan carte grise
- Bucket privé `vehicle-documents` (10 Mo, RLS : dossier = auth.uid()) — créé mais non utilisé : la photo de la carte grise n'est jamais enregistrée (document sensible).
- Table `public.vehicle_registration_scans` (user_id, license_plate, extracted jsonb [A, B, C3, D1, D3, I, P3, P6], image_path toujours NULL, scanned_at) — RLS propriétaire, justificatif horodaté en cas de contrôle fiscal ; seules les données extraites et l'horodatage sont conservés.
- Server fn `scanRegistration` (src/lib/registration-scan.functions.ts) : OCR via Lovable AI (gemini-2.5-flash), sans stockage de la photo : extraction IA puis insertion des seules données.

### Changelog — anti-doublon & RDV personnels (2026-09-30)
- Trigger `a0_trips_block_own_pending_duplicate` (BEFORE INSERT sur `trips`) : ignore un trajet « à compléter » si le même utilisateur en a déjà un le même jour avec destination + objet normalisés identiques (import multi-agendas / comptes liés).
- `sync-calendar-trips` : nouveau filtre `personal_event` (visibilité privée/confidentielle ou mots-clés santé/famille/loisirs).

### Changelog — nettoyage des adresses agenda (2026-10-01)
- `sync-calendar-trips` : nouvelle fonction `cleanLocationText` appliquée aux adresses importées — supprime les balises HTML (`<br>` → virgule, autres balises → espace) et les entités (`&amp;`, `&nbsp;`).
- Nettoyage rétroactif des `trips.start_location` / `end_location` contenant des `<br>`.

## MCP blog (2026-10-06)
Serveur MCP `mcp` (OAuth) : outils list_blog_posts, get_blog_post, create_blog_post, update_blog_post sur public.blog_posts ; écriture limitée par RLS au rôle admin. API REST alternative : edge function blog-api (header x-api-key, table blog_api_keys).

## MCP support (2027-01-01)
Outils admin uniquement (`has_role(..., 'admin')`, refus explicite sinon) sur `public.feedback`, la table lue par l'onglet Avis de `/admin` :
- `list_support_messages` — filtres statut, dates, utilisateur, recherche texte ; limite 50 / max 200.
- `get_support_thread` — fil complet de l'utilisateur (même regroupement `user_id` que le dashboard), identité via `search_users`, réponses déjà envoyées.
- `reply_support_message` — même mécanisme que `respondMutation` dans `src/pages/Admin.tsx` : signature (`formule, Adrien.`), écriture de `feedback.response` / `responded_at` / `read_by_user=false`, e-mail `admin-reply` via `send-transactional-email` (échec e-mail non bloquant). L'utilisateur voit la réponse dans `/app/messages` et la bannière `AdminReplyBanner`. Par défaut `dryRun=true` : aperçu exact + `confirmation_token` (~10 min, lié au message et au contenu). Envoi réel seulement avec `dryRun=false` et le jeton.
- `mark_message_status` — `lu` / `traité` / `archivé`. Aucune colonne de statut n'existait (seulement `response`, `responded_at`, `read_by_user`). Migration additive `supabase/migrations/20270101143000_f3a8c1d4-6b27-4e90-9c15-8d4e2a7b1f60.sql` à appliquer à la main ; non appliquée ici.
Le compositeur actuel du dashboard peut aussi insérer une ligne `is_admin_message=true` ; le MCP de réponse réutilise le chemin `response` + e-mail, qui est celui affiché comme « Adrien » côté utilisateur. Redéployer l'Edge Function `mcp` après merge.

## Emails d'authentification en français (2026-10-09)
- Routes serveur TanStack `src/routes/lovable/email/auth/webhook.ts` (hook auth signé, file `auth_emails` via `enqueue_email`) et `preview.ts` ; déployées avec l'app, pas d'edge function.
- 6 modèles React Email dans `src/lib/email-templates/` (signup, invite, magic-link, recovery, email-change, reauthentication), tous rédigés en français (`lang="fr"`, objets FR dans `EMAIL_SUBJECTS`). Expéditeur : `IKtracker <noreply@iktracker.fr>`, domaine d'envoi vérifié `notify.iktracker.fr`.
- `vite.config.ts` : `loadEnv` sans préfixe pour exposer les variables serveur (SUPABASE_SERVICE_ROLE_KEY) aux routes, alias `entities` v4.5.0 pour le SSR.
- `src/start.ts` : les chemins `/lovable/*` contournent les middlewares applicatifs (authentification propre aux webhooks).

## Réinitialisation de mot de passe maison — liens 48 h (2026-10-09)
Le lien de réinitialisation natif du service d'authentification est plafonné à 1 h (otp_expiry max 3600 s). Nouveau flux maison valable 48 h :
- Table `public.password_reset_tokens` (migration `drizzle/migrations/0002_custom_password_reset_tokens_28h.sql`) : `id`, `user_id` (uuid, référence `auth.users`), `token_hash` unique (SHA-256 du jeton brut, jamais stocké en clair), `expires_at`, `used_at`, `created_at`. RLS activé, accès service_role uniquement ; index sur `user_id` et `expires_at`.
- Fonction security definer `public.get_auth_user_id_by_email(text)` : résolution user_id par email, exécution réservée à `service_role` (revoked de public/anon/authenticated).
- Route publique `POST /api/public/auth/request-reset` : validation email, anti-abus (3 demandes / 10 min / compte), génération du jeton (32 octets aléatoires, hashé SHA-256), purge des jetons précédents du compte et des jetons expirés > 7 jours, envoi du template `password-reset` (FR, lien `/reset-mot-de-passe?token=…`, idempotence sur token_hash). Réponse identique que le compte existe ou non (pas d'énumération d'emails).
- Route publique `POST /api/public/auth/confirm-reset` : validation du jeton (non utilisé, non expiré), mise à jour du mot de passe via l'API admin du service d'authentification, consommation du jeton et suppression des autres jetons du compte.
- Page `/reset-mot-de-passe` (noindex) : mot de passe + confirmation identique, redirection vers l'accueil après succès.
- `src/components/AuthForm.tsx` : mode « mot de passe oublié » basculé sur la route maison. L'ancien flux natif reste en repli (`/auth?type=recovery`) pour les liens déjà envoyés.
- `/email/unsubscribe` (API GET/POST) + page publique `/unsubscribe` (noindex) créées conformément au scaffold email.
