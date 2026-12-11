# Audit d’accessibilité du Baromètre territorial Urssaf

**11 décembre 2026 · RGAA 4.1.2 · Publication locale `dist/`**

La revue porte sur les six pages livrées et les trois variantes d’« En bref ». Les obstacles prioritaires touchent la sélection des départements au clavier, la lecture de leurs historiques et le rapport personnalisé. La structure et la langue des PDF testés sont absentes du catalogue. Des contrastes insuffisants subsistent sur les indicateurs, les champs de recherche et les repères de focus des nouvelles interfaces.

## Résultat quantifié

Le périmètre de publication confirmé est le paquet local `dist/`. Le taux observé sur les critères applicables tranchés est de **40,3 % (25 sur 62)**. La consolidation des 106 critères compte **25 conformes**, **37 non conformes**, **34 non applicables** et **10 à confirmer**. Avec les statuts actuels, la fourchette du taux final est de **34,7 % à 48,6 %** selon le résultat des critères restants. La grille détaille les statuts et leur justification pour chaque page. [Grille des 106 critères](GRILLE-RGAA-4.1.2.md) · [Calcul du taux selon la DINUM](https://accessibilite.numerique.gouv.fr/obligations/evaluation-conformite/#taux-de-conformite-a-la-norme)

Le taux observé est provisoire. Le bureau Windows est resté verrouillé pendant la tentative de vérification avec NVDA 2026.3.2 et Firefox 153.8.0, et pendant l’ouverture de PAC 2024 version 24.4.4.0. Les deux exports du Studio, de 4 et 12 pages, ont été vérifiés avec pypdf. Leur texte est extractible et tous deux sont dépourvus de langue déclarée et de balisage structurel. [Résultats PDF](.cache/rgaa-20261211/pac-evidence.json) · [Base de référence du RGAA](https://accessibilite.numerique.gouv.fr/methode/environnement-de-test/)

## Périmètre et méthode

Version source `f8b9711`. Le SHA-256 de `dist/site_manifest.json` est `8d1aa6e3ee5dc3f0bee5a39cb513443b80538ed45e8f302594055776dd25517a`. La commande `python scripts/verify_publication.py` a confirmé la correspondance avec les rendus du générateur.

Essais dans Microsoft Edge 158.0.4370.45 sous Windows, sur une boucle HTTP locale. La revue combine inspection des mises en page à 1 440 et 320 pixels CSS, 50 scans page/état/largeur avec axe-core 4.10.3, tests au clavier et au pointeur, consultation de l’arbre d’accessibilité Chromium et contrôle du PDF effectivement téléchargé. Les polices distantes étaient chargées pour les captures et neutralisées pour le scan automatisé. Des essais ciblés couvrent le zoom à 200 %, les espacements de texte, les couleurs forcées et la lecture vidéo avec et sans mouvement réduit.

La campagne complémentaire a testé les changements de territoire dans 57 combinaisons d’« En bref », les messages d’état des quatre historiques départementaux, l’orientation et la validation HTML avec Nu Html Checker. La restitution avec un lecteur d’écran, le passage dans PAC et les critères marqués « À confirmer » restent à compléter. Le portrait et le paysage ont été simulés dans Edge. [Critères et tests DINUM](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/) · [Méthode d’évaluation](https://accessibilite.numerique.gouv.fr/obligations/evaluation-conformite/) · [Environnement de test](https://accessibilite.numerique.gouv.fr/methode/environnement-de-test/)

| Page | Éléments revus dans la publication actuelle | Résultat principal |
| --- | --- | --- |
| [Accueil](dist/index.html) | Bandeau et titre, cartes illustrées et textes, accès « En bref » et « En détail », Studio PDF, pied de page et accès rapide. | Les rubriques passent en colonne à 320 px et le lien d’accès rapide place le focus sur les rubriques. Aucun écart relevé sur les textes sur fonds unis contrôlés. Les fonds complexes restent à vérifier. |
| [En bref](dist/barometre_bref.html) | Chiffres du mois, Santé des entreprises et Conjoncture de l’emploi, sélecteur, cartes d’indicateurs, courbes, tableau déplié, carrousel Entreprises et états sans série. | Le curseur et le tableau testés fonctionnent au clavier. L’infobulle se ferme au survol de sa zone et un bouton de carrousel perd le focus. |
| [Chiffres du mois](dist/barometre_chiffres.html) | Carte, sélecteur, France entière, Île-de-France, Mayotte, panneau d’indicateurs, masse salariale, recouvrement, historique départemental et DPAE. | Le détail départemental demeure inaccessible sous forme de valeurs historiques. Le tableau principal est présent, avec des défauts de sémantique et d’ordre de tabulation. |
| [Santé des entreprises](dist/barometre_entreprises.html) | Carte et mêmes états territoriaux, procédures collectives, DPAE, délais de paiement, recouvrement et classements. | Contraste faible de badges, historique départemental incomplet pour les aides techniques et libellés sectoriels tronqués sur petits écrans. |
| [Conjoncture de l’emploi](dist/barometre_emploi.html) | Carte et mêmes états territoriaux, effectifs, masse salariale, composition sectorielle, indépendants, vues départementales et pause vidéo. | Perte de focus dans le graphique de composition sectorielle, aperçu comparatif réservé au pointeur et valeurs départementales non restituées. |
| [Studio PDF](dist/barometre_rapport.html) | Configuration, préréglages et filtres, édition des sélections, aperçu, pagination et génération du rapport. | L’export est sans balisage structurel et des interactions perdent le focus. Le contour des champs de recherche est trop peu contrasté. |

## Écarts confirmés et corrections

### A1 — Le rapport personnalisé est exporté sans structure accessible

**Priorité haute · Studio PDF · 1.1.5, 1.6.5 et 13.3.1**

Dans le Studio, conserver « France entière » et « Tous secteurs », choisir « Chiffres du mois » puis télécharger. Le PDF de quatre pages contient du texte extractible. Le catalogue ne définit ni `/StructTreeRoot`, ni `/MarkInfo`, ni `/Lang`. Le rapport par défaut de douze pages présente les mêmes absences. Dans l’aperçu, les planches SVG, dont la comparaison des régions, n’ont ni rôle d’image explicite, ni titre associé, ni description détaillée. Chromium peut restituer le texte concaténé de la planche, sans la structure de titres, tableaux et séries. Aucun téléchargement accessible ni équivalent HTML complet n’a été trouvé pour la sélection personnalisée.

**Correction et retest.** Fournir la même sélection dans un rapport HTML structuré accessible ou produire un PDF balisé, avec une langue, un ordre de lecture, des titres, des en-têtes de tableaux et des alternatives aux graphiques. Associer à chaque planche d’aperçu un nom et une description détaillée. Vérifier la restitution d’un export simple et d’un rapport multirégions et multisecteurs dans PAC et avec un lecteur d’écran. [Export du Studio](dist/assets/js/report.js#L5569) · [Aperçu SVG](dist/assets/js/report.js#L5854) · [Test 13.3.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#13.3.1)

### A2 — Les valeurs des courbes départementales sont absentes de la restitution accessible

**Priorité haute · Chiffres, Entreprises, Emploi · 1.6.5 et 7.1.1**

Choisir Île-de-France, puis atteindre au clavier l’historique départemental du recouvrement, des effectifs ou des indépendants. Les flèches déplacent visuellement la période, mais les quatre curseurs contrôlés n’exposent jamais la valeur sélectionnée avec `aria-valuenow` ou `aria-valuetext`. La capsule affichant la date, la valeur et son évolution est masquée aux aides techniques. Par exemple, la capsule des effectifs affiche « T2 2023 : 1,63 M (+3,2 %/an) ». Aucun tableau d’historique équivalent n’est proposé à côté de ces courbes.

**Correction et retest.** Synchroniser la valeur et le libellé du curseur dès le rendu, puis à chaque déplacement. Ajouter le tableau des périodes, séries et écarts, y compris les références régionales ou nationales. Vérifier avec le lecteur d’écran le département, la période, la valeur, l’unité et la variation. [Script du graphique départemental dans Chiffres](dist/assets/js/chiffres.js#L3671) · [Script dans Emploi](dist/assets/js/emploi.js#L5093) · [Critère 1.6](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#1.6) · [Critère 7.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#7.1)

### A3 — Des interactions retirent le focus

**Priorité haute · Trois détails, En bref Entreprises, Studio PDF · 7.3.1, 7.3.2 et 12.8.2**

| Parcours au clavier | Résultat observé |
| --- | --- |
| Trois détails, France entière, carte départementale, puis Flèche droite depuis Ariège (09) | Aude (11) devient la tuile active dans le code. Le focus revient à `BODY` et Entrée ne sélectionne aucun département. Reproduit sur les quatre cartes nationales, dont les deux d’Emploi. |
| Emploi, France entière, « Composition sectorielle », puis Tab depuis le cadre du graphique | La prise de focus d’une tuile déclenche son déplacement dans le SVG. Le focus revient à `BODY`, notamment sur Commerce, Construction et Transports. |
| En bref Entreprises, « Afficher les indicateurs 4 à 6 », puis Entrée sur grand écran | La rangée défile, le bouton d’origine disparaît et le focus revient à `BODY`. |
| Studio PDF, onglet 02 « Chiffres du mois », puis Entrée | La planche passe de 1 à 2 sur 12 et le focus revient à `BODY`. La Flèche droite reproduit la perte depuis un onglet. |
| Studio PDF, suppression de la puce Bretagne ou activation de « Télécharger le PDF » avec Entrée | La suppression et la génération font perdre le focus. Après téléchargement, il reste sur `BODY`. |

**Correction et retest.** Conserver les nœuds interactifs pendant le rendu. Dans les SVG, porter la mise en avant visuelle sur une couche distincte. Lorsqu’une commande disparaît, placer le focus sur une commande ou une destination pertinente. Associer les onglets à leur panneau et limiter leurs raccourcis au composant. Retester la sélection des départements avec les flèches et Entrée, ainsi que la reprise de Tab et Maj+Tab. [Cartes départementales](dist/assets/js/emploi.js#L2777) · [Composition sectorielle](dist/assets/js/emploi.js#L4295) · [Carrousel](dist/assets/js/brief.js#L819) · [Onglets](dist/assets/js/report.js#L5837) · [Téléchargement](dist/assets/js/report.js#L5906) · [Critère 7.3](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#7.3)

### A4 — L’aperçu de comparaison sectorielle est réservé au pointeur

**Priorité haute · Emploi, composant partagé par les trois détails · 7.3.1**

Dans Emploi, France entière, survoler « Commerce » dans « 5 principaux secteurs (effectifs) ». Une seconde série apparaît en gardant la série principale. Quand le même bouton reçoit le focus, aucune comparaison n’apparaît. Entrée change la série principale. Les écouteurs d’aperçu du classement partagé utilisent `pointerenter` et `pointerleave`.

**Correction et retest.** Ajouter une commande de comparaison explicite, disponible au clavier et au toucher. Vérifier qu’elle laisse la série principale en place et que les deux séries restent identifiables dans le tableau et les annonces. [Classement sectoriel](dist/assets/js/emploi.js#L2516) · [Test 7.3.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#7.3.1)

### A5 — Les tableaux de valeurs détaillés perdent leur titre et leurs repères de ligne

**Priorité haute · Chiffres, Entreprises, Emploi · 5.4.1, 5.6.2 et 12.8.2**

Après sélection de l’Île-de-France, activer « Consulter les valeurs du graphique ». Les tableaux de masse salariale mensuelle, de procédures collectives et d’effectifs ont un titre visuel « Valeurs du graphique » sans association au tableau. Chaque période qui identifie une ligne est une cellule `td`. Le volet est placé avant sa commande dans le DOM. Tab passe au lien « Données Open Data » et Maj+Tab permet de revenir vers le volet. Les en-têtes de colonnes des tableaux testés sont bien déclarés.

**Correction et retest.** Associer un `caption` qui identifie l’indicateur et le territoire, utiliser un `th scope="row"` pour les périodes et placer le volet après sa commande ou déplacer le focus dans le volet à l’ouverture. Vérifier au clavier l’accès aux actions de copie, à la fermeture et aux lignes, puis écouter le rappel des en-têtes. [Construction du tableau](dist/assets/js/chiffres.js#L2231) · [Insertion du volet](dist/assets/js/chiffres.js#L2431) · [Critère 5.4](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#5.4) · [Critère 5.6](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#5.6)

### A6 — Plusieurs textes et champs manquent de contraste

**Priorité haute · Chiffres, Entreprises, Emploi et Studio PDF · 3.2, 3.3.1 et 3.3.2**

| Élément vérifié | Premier plan / fond contigu | Mesure | Minimum |
| --- | --- | ---: | ---: |
| Emploi, badge « Effectifs privés CVS » | Blanc / `#2DA8FF` | 2,58:1 | 4,5:1 |
| Emploi, badge « Masse salariale trimestrielle CVS » | Blanc / `#E62B8A` | 4,14:1 | 4,5:1 |
| Entreprises, badge « Procédures collectives » | Blanc / `#F43F5E` | 3,67:1 | 4,5:1 |
| Entreprises, badge « Emplois menacés ou détruits » | Blanc / `#A78BFA` | 2,72:1 | 4,5:1 |
| Chiffres, source « Urssaf · Masse salariale mensuelle brute » | `#6B7B92` / blanc | 4,31:1 | 4,5:1 |
| Studio, « Tout / Aucun » dans Conjoncture emploi | `#C95416` / `#F8FAFD` | 4,22:1 | 4,5:1 |
| Studio, contour des champs « Filtrer une région » et « Filtrer un secteur » | `#D5DFEE` / `#F8FAFD` | 1,29:1 | 3:1 |
| Détails, fond de l’option « Auvergne-Rhône-Alpes » au focus, contour désactivé | `rgba(15,23,42,.03)` / blanc | ≈ 1,06:1 | 3:1 |
| Studio, courbe « Brut » de l’aperçu « Saisonnalité » pour Conjoncture emploi | `#94A3B8` / blanc | 2,56:1 | 3:1 |

**Correction et retest.** Ajuster les couleurs des composants partagés, puis mesurer leurs états normal, survol, focus et sélection. Les contours doivent permettre de repérer la zone de saisie au repos et l’option géographique active au clavier. Vérifier aussi les données tracées, les textes sur fonds complexes et les fonds de l’aperçu. [Badges des détails](dist/assets/css/details.css#L386) · [Focus géographique](dist/assets/css/details.css#L3367) · [Champs du Studio](dist/assets/css/report.css#L419) · [Courbe de saisonnalité](dist/assets/js/report.js#L1692) · [Critère 3.2](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#3.2) · [Critère 3.3](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#3.3)

### A7 — Des libellés se coupent à 320 pixels ou avec un espacement accru

**Priorité moyenne · Détails · 10.11.1 et 10.12.1**

À 320 pixels CSS après sélection de Provence-Alpes-Côte d’Azur, les bandes chronologiques coupent « Gliss. annuel » dans Chiffres (75 pixels de texte pour 65 disponibles) et « Procédures coll. » dans Entreprises (95 pour 82). Le document lui-même reste dans la largeur de l’écran. Dans le classement d’Emploi à 1 280 pixels, le libellé complet « Commerce, réparation d’automobiles et de motocycles » tient initialement sur deux lignes. Après application des espacements RGAA, il occupe trois lignes et la troisième est masquée. Le nom complet reste disponible au survol et dans le nom accessible.

**Correction et retest.** Autoriser le retour à la ligne complet des identifiants de secteurs et des libellés des bandes. Vérifier les contenus à 320 pixels CSS avec le clavier et au toucher, puis avec les espacements normalisés, dont l’interligne à 1,5 et l’espacement des lettres à 0,12 em. [Libellés des bandes](dist/assets/css/details.css#L5756) · [Noms de secteur](dist/assets/css/details.css#L6605) · [Critère 10.11](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#10.11) · [Critère 10.12](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#10.12)

### A8 — Le repère principal des détails est masqué à l’arrivée

**Priorité moyenne · Chiffres, Entreprises, Emploi · 9.2.1 et 9.1.3**

Le seul `main` est `#story`. Il est masqué dans l’état d’arrivée, alors que la carte et les indicateurs principaux sont visibles dans `#stageShell`. Le lien d’accès rapide place effectivement le focus sur cette section. Dans les panneaux détaillés, des titres visuels tels que « Masse salariale mensuelle du secteur privé » et « Déclarations préalables à l’embauche » figurent uniquement dans une balise `strong`.

**Correction et retest.** Fournir un repère principal stable qui englobe le contenu d’entrée et les données, puis y faire aboutir l’accès rapide. Baliser les titres visuels en suivant la hiérarchie. Vérifier les titres et repères avant et après le choix d’un territoire. [Structure du détail Chiffres](dist/barometre_chiffres.html#L63) · [Critère 9.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#9.1) · [Critère 9.2](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#9.2)

### A9 — Le sélecteur géographique mélange liste d’options et commande de retour

**Priorité moyenne · Chiffres, Entreprises, Emploi · 7.1.1**

Entrée ouvre le sélecteur et Flèche bas laisse le focus sur le bouton d’ouverture. Tab permet d’atteindre une option. Après validation, le focus est restauré sur le sélecteur. Dans la vue territoriale, le composant `listbox` contient des listes ordinaires et un bouton « Retour à la carte » en dehors de ses options. Axe relève des relations de rôles invalides dans l’état ouvert.

**Correction et retest.** Utiliser un `select` avec des groupes d’options et une commande de retour distincte, ou implémenter intégralement le motif ARIA retenu. Vérifier les flèches, Tab, Entrée, Échap et la restitution de l’option sélectionnée. [Construction du sélecteur](dist/assets/js/chiffres.js#L250) · [Test 7.1.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#7.1.1)

### A10 — Les messages du Studio manquent de rôle adapté

**Priorité moyenne · Studio PDF · 7.5.1 et 7.5.2**

Le préréglage « Chiffres du mois » fait passer le résultat de 12 à 4 pages sans région de statut pour ce résultat. Puis « Tout / Aucun » sur la rubrique vide la sélection et affiche « Sélectionnez au moins un territoire, un secteur et un indicateur. » dans une région `role="status"` de priorité polie.

**Correction et retest.** Annoncer le nombre de pages à la mise à jour et donner aux erreurs ou suggestions la sémantique appropriée. Vérifier l’annonce avec le focus maintenu sur le contrôle et lors de la fin de génération. [Mise à jour de l’aperçu](dist/assets/js/report.js#L5820) · [Gestion des messages](dist/assets/js/report.js#L5889) · [Critère 7.5](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#7.5)

### A11 — L’infobulle d’un graphique « En bref » disparaît quand on tente de la survoler

**Priorité moyenne · En bref · 10.13.2**

Sur la première courbe des Chiffres du mois, survoler le point de janvier 2018 puis déplacer le pointeur jusqu’au bord supérieur de l’infobulle. Elle disparaît. Son CSS ignore les événements du pointeur et le script la ferme à la sortie du graphique interactif.

**Correction et retest.** Garder l’infobulle ouverte quand le pointeur passe du point à l’infobulle. Vérifier sa fermeture au clavier et au pointeur, y compris lorsqu’elle masque une partie du tracé. [Gestion du survol](dist/assets/js/brief.js#L508) · [Styles d’infobulle](dist/assets/css/shared.css#L493) · [Test 10.13.2](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#10.13.2)

### A12 — Des liens Open Data de destinations différentes portent le même nom

**Priorité moyenne · Entreprises et Chiffres · 6.1**

Dans Entreprises, Île-de-France, les liens « Données Open Data » ouvrent des recherches distinctes pour les procédures collectives, les DPAE et les délais de paiement. Le libellé et le contexte sémantique ne nomment pas la série correspondante. Le lien des DPAE dans Chiffres présente le même problème.

**Correction et retest.** Inclure l’indicateur dans le nom de chaque lien et conserver l’intitulé visible dans le nom accessible. Parcourir la liste des liens et vérifier chaque destination. [Rendu des liens](dist/assets/js/chiffres.js#L2409) · [Critère 6.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#6.1)

### A13 — La configuration du Studio ne restitue pas tous les regroupements de choix

**Priorité moyenne · Studio PDF · 11.5.1**

Les cases à cocher des indicateurs et options sont individuellement nommées. Les catégories d’indicateurs et le bloc « Options du rapport » reposent sur des conteneurs visuels ordinaires. L’information de regroupement qui distingue ces ensembles de cases n’est pas déclarée, alors que les sélections de territoires et de secteurs utilisent déjà des groupes identifiés.

**Correction et retest.** Regrouper les choix dans des `fieldset` avec `legend` ou des groupes ARIA nommés. Vérifier la restitution de la rubrique au passage entre les ensembles de cases. [Configuration du Studio](dist/barometre_rapport.html#L107) · [Test 11.5.1](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/#11.5.1)

## Vérifications transversales

| Thème | Contrôles effectués et couverture résiduelle |
| --- | --- |
| 1. Images | Photos de l’accueil, noms des cartes et graphiques principaux examinés sur les états testés. Les descriptions détaillées des quatre historiques départementaux sont insuffisantes. Compléter l’examen des séries et de l’aperçu SVG du Studio. |
| 2. Cadres | Aucun cadre détecté dans le paquet. Vérifier le mode d’intégration de la version publique. |
| 3. Couleurs | Mesures sur fonds unis et état de sélection. Les évolutions inspectées affichent un signe et/ou une flèche. Étendre la vérification des cartes, couleurs de séries, motifs, contours et fonds complexes. |
| 4. Multimédia | En Île-de-France, lecture muette en boucle de 7,2 s. Entrée met la vidéo en pause et Espace reprend la lecture. La préférence de mouvement réduit laisse le média en pause sur une affiche. Confirmer le caractère décoratif des clips régionaux sur l’ensemble de la publication. |
| 5. Tableaux | Tableau natif avec légende et en-têtes dans « En bref ». Défauts détaillés en A5. Vérifier aussi les autres tableaux de classement et la consultation des zones défilantes. |
| 6. Liens | Navigation interne et accès aux rubriques actuelles contrôlés. Les noms de certains liens Open Data restent à préciser. Les destinations externes demandent une vérification sur le service publié. |
| 7. Scripts | Tests ciblés sur les commandes, les sélecteurs, les courbes et le Studio. Compléter la restitution des noms, valeurs, états et messages avec une technologie d’assistance. |
| 8. Éléments obligatoires | Les six pages ont des titres distincts, un doctype HTML et une langue `fr`. Compléter les tests de langue des passages et la validation complète du balisage. |
| 9. Structuration | Titres visibles et repères principaux contrôlés. Défauts des pages détaillées en A8. |
| 10. Présentation | À 200 % dans Edge, les commandes contrôlées restent disponibles. Le territoire peut être tronqué dans certaines cartes « En bref », mais reste lisible en entier dans le sélecteur. En couleurs forcées, les cinq pastilles de légende départementale deviennent blanches sur blanc sur les détails, alors que le SVG conserve ses couleurs. Compléter les essais sans CSS et la visibilité du focus sur tous les états. |
| 11. Formulaires | Sélecteur natif « En bref », champs de recherche et cases du Studio vérifiés. Compléter la validation des libellés visibles persistants et des instructions sur les cas d’erreur. |
| 12. Navigation | Liens d’accès rapide présents sur les six pages. Les détails ciblent la zone de carte. L’ordre après certaines interactions reste à corriger. L’applicabilité de 12.1 dépend du périmètre du service publié. |
| 13. Consultation | Pause vidéo testée et absence de balisage confirmée sur l’export étudié. Compléter l’orientation, les alternatives aux gestes de zoom et l’audit des autres configurations de rapport. |

Les courbes principales retestées proposent maintenant un curseur clavier et un tableau des périodes. L’exemple de novembre « Effectifs, Île-de-France, T1 2020 » est lisible dans le tableau avec **4 783 717** et **−0,6 %**. Les trois pages détaillées disposent désormais d’un lien d’accès rapide, d’une restauration du focus après sélection géographique et d’une commande de pause.

## Publication et preuves de test

Le paquet contient six pages et aucune n’affiche de mention d’accessibilité ou de lien vers une déclaration. Pour un service autonome soumis à l’obligation, vérifier la mention d’état sur l’accueil et la présence d’une page Accessibilité accessible depuis toutes les pages. En cas d’intégration à un site Urssaf, vérifier que le périmètre de la déclaration couvre le Baromètre et que le chemin pour y accéder est disponible. [Mentions et pages obligatoires](https://accessibilite.numerique.gouv.fr/obligations/mentions-et-pages-obligatoires/)

Les preuves locales comprennent les [résultats du scan et des essais](.cache/rgaa-20261211/evidence.json), les planches visuelles [à 1 440 px](.cache/rgaa-20261211/visuels-1440.png) et [à 320 px](.cache/rgaa-20261211/visuels-320.png), et le [PDF généré pour l’essai](.cache/rgaa-20261211/Barometre-Urssaf-chiffres-FR-TousSecteurs.pdf). Exécuter `python .cache/rgaa-20261211/probe.py` pour reproduire le scan et `python .cache/rgaa-20261211/visuals.py` pour reprendre les captures. Les données de preuve et les scripts sont dans le cache local.

Les relevés complémentaires documentent [les mesures visuelles](.cache/rgaa-20261211/rgaa_visual_audit.jsonl), [les libellés tronqués](.cache/rgaa-20261211/rgaa_visual_clip.txt), [les couleurs forcées](.cache/rgaa-20261211/rgaa_visual_force.txt), [le zoom à 200 %](.cache/rgaa-20261211/rgaa_visual_zoom_real.txt) et [les variantes « En bref »](.cache/rgaa-20261211/rgaa_visual_variants.txt).
