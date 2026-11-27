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

Le projet utilise HTML, CSS et JavaScript natif (modules ES). Il ne nécessite ni dépendances à installer pour l’utiliser, ni compilation, ni serveur applicatif, ni base de données. Un serveur HTTP statique est nécessaire pour charger les modules ; l’ouverture directe du fichier en `file://` n’est pas prise en charge. Les recherches sont effectuées directement depuis le navigateur vers l’ANFR, sans clé API configurée dans le projet.

| Fichier | Rôle |
| --- | --- |
| `Cartographie des antennes mobiles.html` | Structure de la page, formulaire, aide et zones de résultats |
| `app.js` | Événements, états de chargement, annulation et affichage des résultats |
| `core.mjs` | Configuration des opérateurs, validation, appels API, pagination et calcul du périmètre |
| `style.css` | Feuille de styles commune, chargée par la page |
| `logos_operateurs/` | Logos chargés localement, sans dépendance à un CDN |
| `tests/` | Tests de logique et scénarios navigateur avec réponses ANFR simulées |
| `LICENSE` | Licence du code |

Pour servir le projet localement avec Python 3, depuis le dossier du projet :

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Ouvrir ensuite [la page locale](http://localhost:8000/Cartographie%20des%20antennes%20mobiles.html). Si le port 8000 est occupé, choisir un autre port dans la commande et dans l’URL. La géolocalisation dépend de sa disponibilité dans le navigateur, de l’autorisation de l’utilisateur et d’un contexte sécurisé, tel que HTTPS ou localhost. Une connexion Internet reste nécessaire pour les données et les cartes ANFR.

## API ANFR utilisée

- Recherche des installations : `https://data.anfr.fr/d4c/api/records/1.0/search/`.
- Catalogue utilisé pour retrouver les dates des ressources : `https://data.anfr.fr/d4c/api/datasets/2.0/download/json/…`.
- Cartographie externe : `https://data.anfr.fr/visualisation/frame/map/`.

Références : [documentation de l’API spécifique](https://data.anfr.fr/node/6), [présentation des API ANFR](https://data.anfr.fr/node/2) et [description du jeu de données](https://data.anfr.fr/visualisation/information/?id=observatoire_2g_3g_4g).

## Fiabilité et limites

- **Comptage paginé** : chaque opérateur est interrogé par pages de 1 000 enregistrements, toutes générations confondues. Les identifiants de supports sont dédupliqués entre les pages. Le nombre total de résultats (`nhits`), la structure des réponses et le statut applicatif sont contrôlés.
- **Limite de consultation** : au-delà de 10 000 enregistrements pour un opérateur, l’application signale un résultat incomplet au lieu de produire un comptage partiel. Aucun périmètre n’est alors affiché. Le projet n’implémente pas le téléchargement intégral du jeu de données.
- **Chargement concurrent limité** : deux requêtes au maximum sont actives pour une recherche. Les résultats et le périmètre sont affichés après réception des comptages complets des quatre opérateurs.
- **Recherches successives** : une nouvelle recherche annule la précédente et les réponses devenues obsolètes sont ignorées.
- **Gestion des erreurs** : chaque requête dispose d’un délai d’expiration de 20 secondes, incluant la lecture du JSON. Une erreur interrompt la recherche et annule les appels restants. Une erreur API n’est pas assimilée à zéro support.
- **Données modifiées pendant la recherche** : un changement de `nhits` entre deux pages entraîne une erreur invitant à relancer le comptage. Le service ne fournit pas de garantie de photographie immuable des données pendant la pagination.
- **Date de mise à jour** : le catalogue est parcouru par pages jusqu’au jeu de données recherché, avec une limite de 10 000 entrées consultées. Une absence de date exploitable est signalée. Les dates sans fuseau explicite sont interprétées comme UTC, comme dans la version précédente.

Les URL encodent les noms des opérateurs et les statuts, mais conservent les virgules littérales dans `geofilter.distance` : les appels vérifiés sur le service ANFR ne traitaient pas correctement les virgules encodées en `%2C`.

### Accès depuis le navigateur et CORS

Les URL de l’API utilisées par le projet sont en **HTTPS**. Cela ne suffit pas à autoriser les appels depuis une autre origine : le serveur doit également fournir les en-têtes CORS appropriés, notamment `Access-Control-Allow-Origin`.

Si ces en-têtes sont absents, le navigateur peut bloquer l’accès aux réponses, même lorsqu’un appel effectué hors navigateur reçoit un statut HTTP 200. Le projet ne fournit pas de proxy pour résoudre cette contrainte. Un serveur local ne la supprime pas non plus.

L’interface suggère actuellement une extension de navigateur de type « CORS Unblock ». Ce contournement dépend de l’environnement de l’utilisateur et ne constitue pas une correction de la configuration CORS du serveur ANFR.

## Vérifications

Les tests de logique utilisent le lanceur intégré de Node.js (version 20 ou ultérieure) et ne nécessitent aucun paquet supplémentaire :

```bash
node --test tests/core.test.mjs
```

Les tests navigateur nécessitent Python 3, le paquet Python `playwright` et Google Chrome. Lancer le serveur statique, puis, dans un autre terminal :

```bash
python3 tests/browser_smoke.py
```

Par défaut, le script utilise `http://127.0.0.1:8000` et `/usr/bin/google-chrome`. Les variables `APP_URL` et `CHROME_PATH` permettent de modifier ces valeurs. Il couvre les recherches successives, la pagination, les erreurs, les délais d’expiration, les résultats vides, les opérateurs, la géolocalisation, le clavier et l’affichage à différentes largeurs avec texte agrandi.

Les réponses ANFR sont simulées dans ces tests pour reproduire les cas limites. Ces vérifications ne prouvent pas l’accès CORS au service réel depuis le navigateur.

## Licence et sources

Le code est distribué sous [licence MIT](LICENSE). Les données ANFR sont publiées sous **Licence Ouverte v2.0 (Etalab)**, selon la fiche du jeu de données.

- Données : [ANFR Open Data](https://data.anfr.fr/accueil).
- Support technique et graphique initial : [ChatGPT](https://chat.openai.com/).
