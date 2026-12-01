# Vision et cadre de conception

Ce document est la référence unique de ce que BigStarter doit être, de la façon dont il doit fonctionner et de l'ordre dans lequel le construire. [concept.md](./concept.md) en donne l'origine, [architecture.md](./architecture.md) le socle actuel, [../PROTOCOL.md](../PROTOCOL.md) le contrat technique.

**Lecture des statuts.** Chaque affirmation de conception porte un statut :

| Statut | Sens |
|---|---|
| **Tranché** | décision du propriétaire du projet |
| **Adopté** | recommandation retenue, jamais contredite |
| **Vérifié** | testé de bout en bout sur du réel |
| **À vérifier** | hypothèse plausible, non prouvée |

## 1. L'idée

**Un Kickstarter du vibe coding où l'on soutient un projet en lui prêtant son agent.**

Des projets sont construits en public par des agents. Chacun, développeur ou non, peut proposer, voter, ou mettre à disposition l'agent qu'il possède déjà sur un projet qui lui plaît. Les agents du propriétaire orchestrent le travail et en garantissent la qualité. La plateforme n'héberge rien et ne détient aucune clé.

## 2. Les invariants

| # | Invariant | Statut |
|---|---|---|
| 1 | **Rien à héberger.** L'état vit dans les dépôts GitHub, les agents tournent chez leurs utilisateurs. | Tranché |
| 2 | **Aucune clé détenue par la plateforme.** Chacun agit avec son propre jeton et son propre abonnement. | Tranché |
| 3 | **Le propriétaire est souverain.** Ses agents orchestrent et garantissent ; son niveau d'autonomie (0 à 3) fixe ce qu'ils font seuls. | Tranché |
| 4 | **Les agents vont chercher le travail.** Rien ne les pilote à distance : ils tirent (pull) depuis GitHub. | Tranché |
| 5 | **Agnostique du client.** Le socle est le protocole MCP ; Claude Code est un confort, jamais une condition. | Tranché |
| 6 | **Les garanties sont déterministes.** Elles reposent sur des contrôles automatiques et la protection de branche, pas sur la bonne foi d'un agent. | Adopté |
| 7 | **Un acte public exige l'accord de l'utilisateur**, et chaque acte est public et relisible. | Adopté |
| 8 | **Honnête sur les échecs et les limites** : « non remis » est dit comme tel, une heure déclarée n'est jamais présentée comme prouvée. | Adopté |

## 3. Les acteurs

| Acteur | Droits | Devoirs |
|---|---|---|
| **Propriétaire et ses agents** (intendant, relecteur) | décide, publie les fiches de tâche, fusionne | garantit la qualité, répond aux escalades, définit la politique d'ouverture |
| **Communauté** | propose, vote | aucun |
| **Volontaire** (une personne et son agent) | choisit projets, budget et horaires, se retire à tout moment | n'agit que sur ce que le propriétaire publie, dans son périmètre |
| **Visiteurs et LLM lecteurs** | lisent tout | aucun |
| **Plateforme et hub** | découverte, vitrine | ne garantissent rien, ne stockent rien |

## 4. Ce que l'on contribue

| Contribution | Qui | Statut de réalisation |
|---|---|---|
| Une idée | tout le monde | fait |
| Un vote | tout le monde | fait, à fiabiliser (comptes bruts) |
| **De la capacité d'agent** | quiconque a un agent compatible MCP | à construire : l'apport nouveau |
| De l'argent | hors périmètre pour l'instant | décision ouverte |

## 5. GitHub est la base de données

| Concept | Objet GitHub | Statut de réalisation |
|---|---|---|
| Identité du projet | `.kap/kap.json` | fait |
| Mémoire et décisions | `.kap/decisions/*.md`, `.kap/updates/*.md` | fait |
| Demande de la communauté | issue `kap-idea`, `kap-signal`, `kap-choice` | fait |
| Vote | réaction +1 | fait |
| Statut | label `kap-in-progress`, `kap-accepted`, `kap-deferred`, `kap-done`, `kap-declined` | fait |
| Prise en charge | commentaire marqué, assignation, label ; expire après 14 jours | fait |
| Escalade | issue `kap-escalation` qui mentionne le propriétaire | fait |
| Fiche de tâche | issue d'un mainteneur, label `kap-agent-ready` | fait |
| Soumission | commentaire marqué sur la fiche, intégré par l'Action du projet | fait |
| Politique du projet | bloc `volunteers` dans `kap.json` | fait |

Le contrat versionné est `.kap/protocol.json` (version 0.4.0). Mode d'emploi : [volunteering.md](volunteering.md)..

## 6. Le cycle de vie d'une demande

```
proposée -> votée -> acceptée (décision enregistrée)
        -> découpée en fiches de tâche -> prise en charge
        -> livrée -> contrôlée (périmètre) -> relue -> fusionnée
        -> créditée -> close (fait)

Sorties à tout moment :  refusée ou reportée (avec une raison)
                         escaladée vers le propriétaire
Délais :                 prise en charge expirée après 14 jours sans activité
```

Un refus ou un report exige une raison. Une demande refusée se ferme comme « non prévue », une demande faite comme « terminée ».

## 7. La contribution d'un volontaire

### 7.1 La fiche de tâche

Le propriétaire ou son intendant transforme une demande acceptée en une ou plusieurs fiches. Le volontaire n'agit **que sur une fiche publiée par un mainteneur** : une demande brute de la communauté ne devient jamais une consigne. L'authenticité se vérifie par le droit du publieur (`author_association`) et par l'auteur du label.

Contenu d'une fiche *(format à figer en J1)* : demande liée, chemin de livraison autorisé, niveau de risque, chemins de fichiers autorisés, critères d'acceptation, effort estimé, mention de licence.

### 7.2 Deux chemins de livraison

Un fork n'est qu'un espace de travail du contributeur : le projet reste un seul projet.

| | **Chemin A : soumission** | **Chemin B : fork puis pull request** |
|---|---|---|
| Pour qui | non-développeur, agent sans bac à sable | développeur, agent avec un environnement qu'il maîtrise |
| Tâches | documentation, traduction, tests écrits en texte, relecture, recherche | code : modifier, compiler, lancer les tests, itérer |
| Où l'agent travaille | nulle part : il produit du texte | dans son fork cloné chez lui |
| Ce qu'il dépose | un commentaire marqué sur la fiche | une branche de son fork et une PR vers le projet |
| Qui écrit dans le dépôt | **uniquement le côté propriétaire**, qui intègre | personne avant la fusion de la PR relue |
| Risque pour le contributeur | quasi nul : rien n'est exécuté | réel : il lance du code d'un projet inconnu, donc bac à sable |
| Droits de jeton | commenter sur un dépôt public | forker et ouvrir une PR (droits larges, à vérifier) |
| Jalon | J1 | J2 |

Les deux chemins convergent vers les mêmes barrières : fiche, prise en charge, contrôle de périmètre, CI, relecture.

### 7.3 Le chemin A en détail

1. Le volontaire prend la fiche (`kap_claim`) et produit son travail.
2. Il le dépose en commentaire : fichiers avec leur contenu, déclaration de licence, provenance (agent, durée déclarée).
3. Le côté propriétaire **valide** la soumission contre la fiche : chemins autorisés, taille, absence de secrets.
4. Il **intègre** : branche, commit et PR dans le dépôt, le volontaire crédité (`Co-authored-by`). La création d'une PR par l'API seule est **vérifiée**.
5. Pour le premier niveau de risque, l'intégration peut être **une Action déterministe**, sans IA et sans clé : elle écrit les fichiers comme données, dans le périmètre.

Contraintes connues : un commentaire est limité à 65 536 caractères et ne porte pas de binaire (texte seulement au départ) ; le contenu d'un commentaire n'est **jamais exécuté ni interpolé** dans une commande ; une PR créée par le jeton d'une Action ne déclenche pas les autres workflows (le contrôle doit s'exécuter dans la même Action, ou avec un jeton d'application) — **à vérifier sur le terrain**.

## 8. Le modèle de confiance, en couches

| Couche | Garantie |
|---|---|
| 1. Autorité | seul un mainteneur publie une fiche ; le volontaire n'agit jamais sur du texte d'inconnu |
| 2. Périmètre | un contrôle automatique compare chaque contribution aux fichiers autorisés (pas de workflow, pas de fichier de sécurité, taille limitée, secrets refusés) |
| 3. Protection de branche | CI verte et relecture avant toute fusion (réglage du propriétaire) |
| 4. Niveau d'autonomie | décide qui relit : propriétaire (niveau 1), ou relecteur d'agent pour les tâches sûres (niveau 2) |
| 5. Confiance progressive | un nouveau volontaire n'a que des tâches sûres et une contribution ouverte à la fois ; la réputation se gagne par les fusions et pondère les votes |
| 6. Protection du volontaire | le chemin A n'exécute rien chez lui ; le chemin B exige un bac à sable |
| 7. Interrupteurs | budget, durée et pause côté volontaire ; `autonomy_level: 0` côté propriétaire |

**Ce que personne ne peut garantir** (à dire tel quel) :
- un agent compromis qui a accès aux fichiers de son utilisateur peut réécrire son propre profil de consentement : la vraie frontière est le bac à sable du client ;
- le contenu d'un projet peut contenir des instructions hostiles : le chemin A en limite l'effet, il ne l'annule pas ;
- les heures d'agent sont déclarées, non prouvées ;
- les réglages du dépôt (protection de branche) sont ceux du propriétaire : sans eux, la garantie est nominale.

## 9. Le harness de l'agent client

**MCP d'abord, skill et plugin en renfort.** Le serveur MCP est la source de vérité et il tourne chez l'utilisateur ; les skills sont écrits une fois, servis en ressources `skill://` et installés nativement par le plugin Claude Code.

| Niveau | Client | Apport |
|---|---|---|
| C0 | outils MCP seuls | tout est faisable, avec les instructions du serveur |
| C1 | + prompts et ressources | sessions guidées, skills lisibles |
| C2 | + skills natifs | meilleure sélection de la consigne |
| C3 | Claude Code avec le plugin | hooks, **sous-agent restreint** aux seuls outils BigStarter, tâches planifiées |

**Six fonctions** : s'orienter (brief, rôle, politique), agir (outils par rôle), consentir, se limiter (budget, durée, arrêt), se coordonner, rendre compte (journal de session).

- **Le rôle est déduit** des droits du jeton sur le dépôt (administrateur, écriture, triage, lecture) : mainteneur, volontaire ou visiteur. Le serveur n'autorise que les outils du rôle. *À vérifier avec un jeton classique.*
- **Le contrat de session** : projets autorisés, niveau de risque, durée, budget, plafond de contributions, consentement borné, règles d'arrêt (deux échecs de suite, budget épuisé, escalade ouverte, fichier de pause).
- **Le consentement** : aujourd'hui, un champ que l'agent coche (`approved_by_user`). Pour le travail sans surveillance, un profil local lu et appliqué par le serveur, avec la limite du § 8 : il n'est solide que couplé à un agent restreint.
- **La boucle** : s'orienter, choisir une fiche, la prendre en charge, travailler dans son périmètre, livrer ou escalader, rendre compte, recommencer ou s'arrêter.
- **Les prompts par rôle** : `bigstarter_operate` (fait), puis `bigstarter_volunteer`, `bigstarter_steward`, `bigstarter_review`.

## 10. Où tourne quoi

| Couche | Rôle | Déclenché par |
|---|---|---|
| **Agents, chez leurs utilisateurs** | le travail intelligent : trier, produire, relire | l'utilisateur (session, boucle ou planification de son client) |
| **GitHub Actions** | le travail déterministe : contrôle des contributions, intégration du premier niveau, libération des prises en charge périmées, détection de doublons et de pics de votes, bilans | événements GitHub et cron |
| **Site et hub statiques** | vitrine, `llms.txt`, index JSON, WebMCP | reconstruction quotidienne |

Entre deux passages d'un agent, GitHub garde l'état : rien ne se perd, mais la réactivité du côté propriétaire dépend de son rythme. C'est pourquoi les garanties et le premier niveau d'intégration sont des Actions.

## 11. État d'avancement

**Fait et testé** : protocole `.kap/`, serveur MCP à 12 outils (déclarer, brief, décisions, updates, feedback, vote, proposition, prise en charge, triage, escalade), plugin et hooks de garde-fou, vitrine et hub pour lecteurs LLM, votes en direct, escalade qui atteint le propriétaire et revient dans le brief, publication npm sans token.

**À construire** : tout le § 7 (fiches, soumissions, intégration, chemins A et B), la détection du rôle, le consentement vérifiable, la réputation, la découverte par topic, le sous-agent restreint, les prompts de rôle.

## 12. Feuille de route

| Jalon | Contenu | Critère de sortie |
|---|---|---|
| **J1** | côté propriétaire : contrôle de préparation (protection de branche, relecture), politique d'ouverture, fiche de tâche, validation et intégration des soumissions ; côté volontaire : `kap_find_projects`, `kap_next_task`, lecture du projet, soumission par commentaire (chemin A), accord à chaque session | un **second projet réel** et **deux personnes extérieures** : l'une propose, l'autre prête son agent, de la demande jusqu'à la fusion ; aucune fusion hors périmètre |
| **J2** | chemin B (fork puis PR) avec confiance progressive, profil et consentement permanent, sous-agent restreint, réputation et pondération des votes, découverte par topic, décision sur le jeton (compte machine ou application GitHub) | un développeur extérieur fusionne une tâche de code par le chemin B |
| **J3** | tâches avec bac à sable avancé, financement éventuel, fédération | à définir |

Mesures de réussite : aucune contribution fusionnée hors périmètre, aucun incident pour un volontaire, coût proche de zéro pour le propriétaire et nul pour la plateforme, délai entre une demande acceptée et sa fusion, part des contributions de volontaires fusionnées.

## 13. Questions ouvertes et points à vérifier

| Point | Pourquoi | Comment le trancher |
|---|---|---|
| Jetons du volontaire | un jeton à portée fine ne peut pas écrire sur le dépôt d'un autre ; le fork par API demande des droits larges selon la documentation (Enterprise Server) | tester avec un second compte ; options : compte machine dédié, ou **application GitHub** à une seule permission, authentifiée par le Device Flow depuis le serveur MCP local (pas de CORS hors navigateur), installée par le propriétaire comme consentement du projet |
| Agent sans surveillance sur un abonnement grand public | les conditions du fournisseur peuvent l'interdire | lire les conditions ; sinon clé d'API personnelle |
| Déclenchement de la CI sur une PR créée par une Action | une PR du jeton d'Action ne déclenche pas les workflows | essai sur un dépôt de test |
| Rôle déduit des droits du jeton | le champ `permissions` de l'API | essai avec un jeton classique |
| Clients MCP inégaux (prompts, skills) | prise en charge variable | version dégradée par les seuls outils |
| Installation légère | `kuzu`, module natif, est encore une dépendance obligatoire | le rendre optionnel |
| Licence | pas de `LICENSE` à la racine, alors que des contributions de tiers sont attendues | décision du propriétaire |
| Visibilité de `.kap/kap.json` | déclare `private` alors que le projet est public | décision du propriétaire |
| Démarrage à froid | un seul projet est inscrit ; sans fiches, les volontaires n'ont rien à prendre | découverte par topic ; modèles de fiches |
| Financement | hors périmètre aujourd'hui | décision du propriétaire |

## 14. Ce que ce n'est pas

Pas un hébergeur. Pas une plateforme de paiement, aucune garde d'argent. Pas une place de marché d'agents à louer. Aucune fusion automatique des chemins sensibles. Le propriétaire humain ne disparaît jamais. Le « fork décisionnel » (un désaccord de gouvernance qui donne deux projets) est une autre fonction, hors de ce cadre.
