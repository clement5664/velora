# Velora — banque de simulation

Application bancaire **entièrement fictive** (React + TypeScript + Tailwind CSS v4 + Framer Motion + Lucide + Recharts).
Aucun argent réel, aucun compte réel : IBAN, BIC et numéros de carte sont volontairement invalides
(clé IBAN « 00 », code banque non numérique, BIC avec pays « XX », numéros « DEMO 0000 0000 xxxx », aucun cryptogramme).

## Lancer

```bash
npm install
npm run dev        # développement
npm run build      # build de production dans dist/
npx vitest run     # tests du moteur bancaire
```

## Architecture

```
src/
  domain/        logique métier pure, sans React
    types.ts       modèle (montants en centimes entiers)
    engine.ts      opérations atomiques : dépôt, retrait, virement, paiement carte,
                   annulation, comptes, cartes, bénéficiaires, demandes, budget, objectifs
    analytics.ts   séries de solde, statistiques mensuelles (calculées depuis le grand livre)
    seed.ts        données de démonstration (4 850,75 €, 12 mois d’historique déterministe)
    money.ts       formatage, saisie, devises d’affichage (taux fictifs fixes)
  store/         état persistant (zustand + localStorage) et état d’interface
  components/    design system (primitives, modales/sheets, cartes, graphiques, layout)
  flows/         parcours : dépôt/retrait, virement en 6 étapes, demande, coordonnées, détail
  pages/         Accueil, Comptes, Cartes, Virements, Historique, Statistiques, Profil
```

Règles clés :

- Le solde de chaque compte est **dérivé des transactions** (jamais stocké à part) : il ne peut pas diverger de l’historique.
- Chaque opération calcule un nouvel état complet puis le store le valide en une seule affectation : tout ou rien.
- Pas de solde négatif, sauf si le découvert simulé est activé dans Profil → Règles de simulation.
- L’historique de démonstration est verrouillé ; les opérations créées par l’utilisateur peuvent être annulées
  (si le compte crédité a encore les fonds), puis supprimées une fois annulées.

## Application mobile (PWA)

Velora est une Progressive Web App : une fois en ligne en HTTPS, elle s'installe sur l'écran d'accueil
(iPhone : Safari → Partager → « Sur l'écran d'accueil » ; Android : Chrome → ⋮ → « Installer l'application »),
s'ouvre en plein écran et fonctionne hors connexion. Le workflow `.github/workflows/deploy.yml` la publie
automatiquement sur GitHub Pages à chaque push sur `main` (Settings → Pages → Source : GitHub Actions).
