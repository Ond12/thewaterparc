# The Water Parc

Jeu de gestion de parc aquatique. Le dépôt contient le moteur du jeu, une première vue du parc, une console de test et un panneau admin.

## Installer (Windows, macOS, Linux)

1. Installer [Node.js](https://nodejs.org/fr/download), version 22.18 ou plus récente.
2. Récupérer le code, puis ouvrir un terminal dans son dossier.
3. Lancer `npm install`.

Si PowerShell refuse d'exécuter `npm`, utiliser « Invite de commandes » à la place.

## Utiliser

| Commande | Effet |
| --- | --- |
| `npm run jeu` | Ouvre le jeu, avec la vue du parc |
| `npm run admin` | Ouvre le panneau admin dans le navigateur |
| `npm run console` | Ouvre la console de test (taper `aide`) |
| `npm test` | Lance les tests |
| `npm run typecheck` | Vérifie les types |
| `npm run build` | Construit le panneau en un seul fichier, `dist/index.html` |
| `npm run build:jeu` | Construit le jeu en un seul fichier, `dist-jeu/index.html` |
| `npm run build:jeu:triche` | Pareil, avec le panneau admin (bouton « Admin », touche `²` ou `F2`) pour tout tester, dans `dist-triche/index.html` |
| `npm run showroom` | Ouvre le showroom : chaque attraction et chaque service, à chaque niveau |
| `npm run build:showroom` | Construit le showroom en un seul fichier, `dist-showroom/index.html` |
| `npm run dessins` | Refabrique toutes les images du jeu (une dizaine de minutes), à relancer après un changement dans `src/game/art`, `layout.ts`, `fun.ts`, `tiers.ts` ou `plan.ts` |
| `npm run apercu -- vue.png snackBar 0,10,20` | Montre vite un ou plusieurs bâtiments à certains niveaux, sans refaire les images du jeu |

## Organisation

- `src/core` : le moteur. Il ne dépend ni d'une bibliothèque, ni de l'affichage. Tout passe par `GameSession` (`session.ts`).
- `src/catalog` : les chiffres d'équilibrage.
- `src/text` : les textes français.
- `src/game` : la vue du parc, avec Phaser. Elle lit l'état du moteur et ne le change que par `dispatch`.
  - `layout.ts` : le plan (emplacements fixes, allées, files). Déplacer une attraction se fait ici.
  - `art/` : les dessins, fabriqués au démarrage par un petit moteur de formes 3D (`baker.ts`). De vrais dessins pourront les remplacer dans `sprites.ts`.
  - `tiers.ts` : les niveaux où un bâtiment change de dessin (11 paliers, du niveau 1 au niveau 20). `fun.ts` donne la forme de ses pistes et de ses bassins à chaque palier, `art/annexes.ts` ce qu'il gagne sur sa pelouse, `art/levels.ts` ses drapeaux et ses guirlandes. `GROWTH`, dans `layout.ts`, réserve la pelouse où il s'étend.
  - `gesture.ts` : le geste d'adresse au retour d'une formation.
  - `panel.ts` : le panneau admin du jeu. Ses raccourcis gratuits sont dans `src/core/systems/testing.ts`. Absent de `npm run build:jeu`.
  - `shop.ts` : la boutique. Un ticket montre le prix d'achat ou de la prochaine amélioration, et les soucis du bâtiment (`stateIcons.ts`).
  - `menu.ts` : les onglets du menu. Les succès, les buffs et le bilan partagent leur code avec le panneau admin.
  - `crowd.ts` : les personnages. Leur nombre suit le moteur, mais ils marchent à leur propre allure.
- `src/showroom` : la page qui montre les dessins des attractions et des services, niveau par niveau. Elle lit les images et les chiffres du jeu, sans partie. Les commentaires (`notes.ts`, `comments.ts`) sont gardés par claude.ai avec la page en ligne : ils ne marchent pas en local.
- `src/admin` : le panneau admin. `src/cli` : la console.

Les commandes du joueur passent par `dispatch`, celles réservées aux tests par `admin`.

## Avancement

- [x] 1. Socle : état, horloge, sauvegarde, console, panneau admin
- [x] 2. Achats, améliorations et ventes (sans plan du parc : grille et allées reportées)
- [x] 3. Visiteurs : arrivées, temps de marche, files, besoins, notes (sans plan du parc)
- [x] 4. Gestion : personnel, propreté, pannes
- [x] Objectifs payés, dont les premiers gestes du jeu (`src/catalog/goals.json`), avec celui en cours affiché en haut à gauche
- [x] Actions du joueur : animations, pourboires (un sur cent est doré et vaut cent fois plus, `src/catalog/tips.json`), coup de main, accueil à l'entrée (clic rapide, chiffres dans `src/catalog/greeting.json`)
- [x] Formations des chefs d'équipe, en temps réel (`src/core/training.ts`, chiffres dans `src/catalog/training.json`)
- [x] Perles et étoiles : une huître fait pousser une perle en temps réel, à garder ou à dépenser en étoiles (`src/core/pearls.ts`, chiffres dans `src/catalog/pearls.json`, effet de chaque étoile dans `attractions.json` et `services.json`, dessin dans `src/game/oyster.ts`)
- [x] Nouvelle saison : on ferme le parc et on en rouvre un avec un bonus permanent et un thème (`src/core/season.ts`, chiffres dans `src/catalog/seasons.json`)
- [ ] 5. Partie complète
- [ ] 6. Équilibrage
