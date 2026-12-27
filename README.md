# The Water Parc

Jeu de gestion de parc aquatique. Le dépôt contient pour l'instant le moteur du jeu, sans aucun graphisme, une console de test et un panneau admin.

## Installer (Windows, macOS, Linux)

1. Installer [Node.js](https://nodejs.org/fr/download), version 22.18 ou plus récente.
2. Récupérer le code, puis ouvrir un terminal dans son dossier.
3. Lancer `npm install`.

Si PowerShell refuse d'exécuter `npm`, utiliser « Invite de commandes » à la place.

## Utiliser

| Commande | Effet |
| --- | --- |
| `npm run admin` | Ouvre le panneau admin dans le navigateur |
| `npm run console` | Ouvre la console de test (taper `aide`) |
| `npm test` | Lance les tests |
| `npm run typecheck` | Vérifie les types |
| `npm run build` | Construit le panneau en un seul fichier, `dist/index.html` |

## Organisation

- `src/core` : le moteur. Il ne dépend ni d'une bibliothèque, ni de l'affichage. Tout passe par `GameSession` (`session.ts`).
- `src/catalog` : les chiffres d'équilibrage.
- `src/text` : les textes français.
- `src/admin` : le panneau admin. `src/cli` : la console.

Les commandes du joueur passent par `dispatch`, celles réservées aux tests par `admin`.

## Avancement

- [x] 1. Socle : état, horloge, sauvegarde, console, panneau admin
- [x] 2. Achats, améliorations et ventes (sans plan du parc : grille et allées reportées)
- [x] 3. Visiteurs : arrivées, temps de marche, files, besoins, notes (sans plan du parc)
- [x] 4. Gestion : personnel, propreté, pannes
- [x] Actions du joueur : animations, pourboires, coup de main
- [ ] 5. Partie complète
- [ ] 6. Équilibrage
