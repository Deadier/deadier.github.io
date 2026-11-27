# Cartographie des antennes mobiles

Application web statique permettant de compter les supports d’antennes mobiles par opérateur autour de coordonnées géographiques, à partir des données ouvertes de l’[ANFR — Agence nationale des fréquences](https://data.anfr.fr/accueil).

La recherche utilise un **rayon fixe de 2 500 mètres**. Les résultats affichent le nombre de supports distincts pour chaque opérateur et permettent d’ouvrir la carte correspondante sur le portail ANFR. L’application propose également un périmètre selon une règle interne décrite ci-dessous.

## Utilisation

1. Ouvrir l’[application en ligne](https://deadier.github.io/Cartographie%20des%20antennes%20mobiles.html).
2. Saisir les coordonnées en degrés décimaux au format `latitude, longitude`, par exemple `45.774593, 4.781499`, ou cliquer sur **Utiliser ma position actuelle** et autoriser la géolocalisation.
3. Choisir **Métropole** ou **Antilles-Guyane**.
4. Cliquer sur **Compter les pylônes**.
5. Consulter les nombres par opérateur et utiliser le bouton **Afficher** pour ouvrir sa carte ANFR dans un nouvel onglet.

Le champ **Adresse** et le bouton **Ouvrir dans Google Maps** servent à rechercher un lieu dans Google Maps. Ils ne remplissent pas automatiquement les coordonnées du formulaire. Le rayon de recherche n’est pas réglable dans l’interface.

Le bouton **Informations** ouvre une aide et donne accès à **Afficher la date de dernière mise à jour du jeu de données de l’ANFR**. La date affichée est calculée à partir des dates `last_modified` des ressources du jeu de données et formatée dans le fuseau `Europe/Paris`.

## Données et méthode de comptage

L’application interroge le jeu de données [Données sur les réseaux mobiles](https://data.anfr.fr/visualisation/information/?id=observatoire_2g_3g_4g), dont l’identifiant est `observatoire_2g_3g_4g`.

Une requête est effectuée pour chaque opérateur, avec les filtres suivants :

- le nom de l’opérateur (`refine.adm_lb_nom`) ;
- les statuts **En service** et **Techniquement opérationnel** (`refine.statut`) ;
- la distance au point recherché (`geofilter.distance=latitude,longitude,2500`).

Selon la description ANFR, le statut « En service » concerne les systèmes 2G/3G/4G et « Techniquement opérationnel » concerne les systèmes 5G. Un enregistrement représente un système radio, associant une technologie et une bande de fréquences ; il ne représente pas nécessairement un support distinct.

Le code déduplique les enregistrements reçus sur le champ **`sup_id`**, puis affiche le nombre d’identifiants distincts pour chaque opérateur. Bien que l’interface utilise le mot « pylônes », il s’agit de **supports physiques** : pylônes, immeubles, châteaux d’eau, etc. Un même support peut accueillir plusieurs systèmes et plusieurs opérateurs. Les résultats ne constituent donc ni un décompte des antennes individuelles, ni un total de supports uniques tous opérateurs confondus.

Le tableau ne détaille pas les résultats par génération de réseau.

### Opérateurs interrogés

| Région | Opérateurs affichés |
| --- | --- |
| Métropole | Orange, Bouygues Telecom, SFR, Free Mobile |
| Antilles-Guyane | Orange Caraïbes, Free Caraïbes, Digicel, SFR Caraïbes |

Pour les Antilles-Guyane, **Orange Caraïbes** correspond au nom `ORANGE` dans les requêtes et **SFR Caraïbes** à `OUTREMER TELECOM`. Le choix de région sélectionne la liste des opérateurs et leurs libellés ; la zone géographique interrogée dépend des coordonnées saisies et du rayon.

### Règle de périmètre

L’application prend le **plus petit nombre de supports parmi les opérateurs**, puis applique les seuils suivants :

| Minimum de supports par opérateur | Périmètre proposé |
| --- | --- |
| 0 à 5 | 300 mètres |
| 6 à 25 | 150 mètres |
| 26 ou plus | 80 mètres |

Cette règle est définie dans le code du projet. Aucune justification métier ou scientifique de ces seuils n’est fournie dans le dépôt. Le périmètre proposé est distinct du rayon de 2 500 mètres utilisé pour rechercher les supports et ne représente pas une mesure de couverture radio.

## Architecture et lancement local

Le projet utilise HTML, CSS et JavaScript natif. Il ne nécessite ni dépendances à installer, ni compilation, ni serveur applicatif, ni base de données. Les recherches sont effectuées directement depuis le navigateur vers l’ANFR, sans clé API configurée dans le projet.

| Fichier | Rôle |
| --- | --- |
| `Cartographie des antennes mobiles.html` | Page principale, formulaire, styles intégrés et logique JavaScript |
| `style.css` | Feuille de styles présente dans le dépôt, mais non référencée par la page actuelle |
| `logos_operateurs/` | Logos locaux ; la page actuelle charge les logos depuis le dépôt GitHub via jsDelivr |
| `LICENSE` | Licence du code |

Pour servir le projet localement avec Python 3, depuis le dossier du projet :

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Ouvrir ensuite [la page locale](http://localhost:8000/Cartographie%20des%20antennes%20mobiles.html). La géolocalisation dépend de sa disponibilité dans le navigateur, de l’autorisation de l’utilisateur et d’un contexte sécurisé, tel que HTTPS ou localhost. Une connexion Internet reste nécessaire pour les données, les cartes et les logos externes.

## API ANFR utilisée

- Recherche des installations : `https://data.anfr.fr/d4c/api/records/1.0/search/`.
- Catalogue utilisé pour retrouver les dates des ressources : `https://data.anfr.fr/d4c/api/datasets/2.0/download/json/…`.
- Cartographie externe : `https://data.anfr.fr/visualisation/frame/map/`.

Références : [documentation de l’API spécifique](https://data.anfr.fr/node/6), [présentation des API ANFR](https://data.anfr.fr/node/2) et [description du jeu de données](https://data.anfr.fr/visualisation/information/?id=observatoire_2g_3g_4g).

## Limites connues

- **Résultats potentiellement incomplets** : le code demande `rows=1000` par opérateur, toutes générations confondues, sans pagination ni vérification du nombre total de résultats (`nhits`). Si la recherche dépasse cette limite, le nombre de supports peut être sous-estimé et modifier le périmètre proposé. Il s’agit d’une limite de la requête actuelle, pas d’un plafond de 1 000 antennes par génération.
- **Chargement progressif** : les opérateurs sont interrogés successivement et le périmètre est recalculé après chaque résultat. Il peut évoluer jusqu’à la fin du chargement.
- **Recherches concurrentes** : une nouvelle soumission n’annule pas les requêtes précédentes. Des résultats de recherches différentes peuvent se mélanger.
- **Gestion des erreurs** : certaines erreurs sont absorbées avant d’atteindre la boucle qui devrait arrêter les appels suivants. Le code ne configure pas de délai d’expiration des requêtes `fetch` et ne contrôle pas le statut applicatif du JSON au-delà du statut HTTP.
- **Date de mise à jour** : la recherche du jeu de données se fait dans une page du catalogue demandant 12 entrées. Une évolution du catalogue ou des métadonnées peut rendre la date indisponible.

### Accès depuis le navigateur et CORS

Les URL de l’API utilisées par le projet sont en **HTTPS**. Cela ne suffit pas à autoriser les appels depuis une autre origine : le serveur doit également fournir les en-têtes CORS appropriés, notamment `Access-Control-Allow-Origin`.

Si ces en-têtes sont absents, le navigateur peut bloquer l’accès aux réponses, même lorsqu’un appel effectué hors navigateur reçoit un statut HTTP 200. Le projet ne fournit pas de proxy pour résoudre cette contrainte. Un serveur local ne la supprime pas non plus.

L’interface suggère actuellement une extension de navigateur de type « CORS Unblock ». Ce contournement dépend de l’environnement de l’utilisateur et ne constitue pas une correction de la configuration CORS du serveur ANFR.

## Licence et sources

Le code est distribué sous [licence MIT](LICENSE). Les données ANFR sont publiées sous **Licence Ouverte v2.0 (Etalab)**, selon la fiche du jeu de données.

- Données : [ANFR Open Data](https://data.anfr.fr/accueil).
- Support technique et graphique initial : [ChatGPT](https://chat.openai.com/).
