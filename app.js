import {
  OPERATORS, SEARCH_RADIUS, parseCoordinates, perimeterForCounts,
  buildMapUrl, searchOperators, fetchDatasetDate,
} from './core.mjs';

const ui = Object.fromEntries([
  'mapForm', 'coordinates', 'address', 'infoButton', 'infoSection',
  'updateDateButton', 'lastUpdateDate', 'openGoogleMapsButton', 'geolocateButton',
  'antennasTable', 'errorSection', 'errorMessage', 'corsHelp',
  'perimeterRecommendation', 'perimeterText', 'searchStatus', 'coordinateError',
].map(id => [id, document.getElementById(id)]));
const tableBody = ui.antennasTable.querySelector('tbody');
let activeSearch;
let activeDate;
let locationRequest = 0;

function clearError() {
  ui.errorSection.hidden = true;
  ui.corsHelp.hidden = true;
}

function displayError(error) {
  ui.errorMessage.textContent = error instanceof TypeError
    ? 'Impossible de joindre l’API ANFR. Vérifiez votre connexion et l’accès à l’API depuis votre navigateur.'
    : error.message || 'Une erreur est survenue. Veuillez réessayer.';
  ui.corsHelp.hidden = !(error instanceof TypeError);
  ui.errorSection.hidden = false;
}

function renderResults(results, coordinates) {
  const fragment = document.createDocumentFragment();
  for (const { operator, count } of results) {
    const row = document.createElement('tr');
    const nameCell = row.insertCell();
    nameCell.dataset.label = 'Opérateur';
    const logo = document.createElement('img');
    logo.src = operator.logo;
    logo.alt = '';
    logo.className = 'operator-logo';
    nameCell.append(logo, document.createTextNode(operator.label));
    const countCell = row.insertCell();
    countCell.dataset.label = 'Nombre de supports';
    countCell.textContent = count.toLocaleString('fr-FR');
    const mapCell = row.insertCell();
    mapCell.dataset.label = 'Carte';
    const link = document.createElement('a');
    link.className = 'map-link';
    link.href = buildMapUrl(operator, coordinates);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Afficher';
    link.setAttribute('aria-label', `Afficher la carte ${operator.label} (nouvel onglet)`);
    mapCell.append(link);
    fragment.append(row);
  }
  tableBody.replaceChildren(fragment);
  ui.antennasTable.hidden = false;
  const perimeter = perimeterForCounts(results.map(result => result.count));
  ui.perimeterText.textContent = `Pour ce lieu d’intérêt, effectuer un périmètre de ${perimeter} mètres.`;
  ui.perimeterRecommendation.hidden = false;
}

ui.mapForm.addEventListener('submit', async event => {
  event.preventDefault();
  const coordinates = parseCoordinates(ui.coordinates.value);
  ui.coordinates.setAttribute('aria-invalid', String(!coordinates));
  ui.coordinateError.hidden = Boolean(coordinates);
  if (!coordinates) {
    ui.coordinates.focus();
    return;
  }
  // Invalidate pending geolocation so it cannot replace a submitted location.
  locationRequest++;
  ui.geolocateButton.disabled = false;
  activeSearch?.abort();
  const controller = new AbortController();
  activeSearch = controller;
  const region = ui.mapForm.elements.region.value;
  clearError();
  tableBody.replaceChildren();
  ui.antennasTable.hidden = true;
  ui.perimeterRecommendation.hidden = true;
  ui.antennasTable.setAttribute('aria-busy', 'true');
  ui.searchStatus.textContent = `Recherche des supports dans un rayon de ${SEARCH_RADIUS.toLocaleString('fr-FR')} mètres…`;
  try {
    const results = await searchOperators(OPERATORS[region], coordinates, { signal: controller.signal });
    if (activeSearch !== controller || controller.signal.aborted) return;
    renderResults(results, coordinates);
    ui.searchStatus.textContent = 'Recherche terminée pour les quatre opérateurs.';
  } catch (error) {
    if (activeSearch !== controller) return;
    controller.abort(); // Stop the other worker after a failure.
    displayError(error);
    ui.searchStatus.textContent = 'Recherche interrompue. Aucun périmètre n’a été calculé.';
  } finally {
    if (activeSearch === controller) {
      ui.antennasTable.setAttribute('aria-busy', 'false');
      activeSearch = undefined;
    }
  }
});

ui.coordinates.addEventListener('input', () => {
  locationRequest++;
  ui.geolocateButton.disabled = false;
  ui.coordinates.removeAttribute('aria-invalid');
  ui.coordinateError.hidden = true;
});

ui.infoButton.addEventListener('click', () => {
  ui.infoSection.hidden = !ui.infoSection.hidden;
  ui.infoButton.setAttribute('aria-expanded', String(!ui.infoSection.hidden));
});

ui.updateDateButton.addEventListener('click', async () => {
  activeDate?.abort();
  const controller = new AbortController();
  activeDate = controller;
  ui.updateDateButton.disabled = true;
  ui.lastUpdateDate.textContent = 'Recherche de la date de mise à jour…';
  try {
    const date = await fetchDatasetDate({ signal: controller.signal });
    if (activeDate !== controller) return;
    ui.lastUpdateDate.textContent = date
      ? `Dernière mise à jour : ${new Intl.DateTimeFormat('fr-FR', {
        timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short',
      }).format(date)}`
      : 'Date non disponible';
  } catch (error) {
    if (activeDate === controller) ui.lastUpdateDate.textContent = `Date indisponible : ${error.message}`;
  } finally {
    if (activeDate === controller) {
      activeDate = undefined;
      ui.updateDateButton.disabled = false;
    }
  }
});

ui.openGoogleMapsButton.addEventListener('click', () => {
  const address = ui.address.value.trim();
  const url = address
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
    : 'https://www.google.com/maps';
  window.open(url, '_blank', 'noopener,noreferrer');
});

ui.geolocateButton.addEventListener('click', () => {
  if (!navigator.geolocation) {
    displayError(new Error('La géolocalisation n’est pas prise en charge par ce navigateur.'));
    return;
  }
  const request = ++locationRequest;
  clearError();
  ui.geolocateButton.disabled = true;
  navigator.geolocation.getCurrentPosition(position => {
    if (request !== locationRequest) return;
    ui.geolocateButton.disabled = false;
    ui.coordinates.value = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
    ui.coordinates.removeAttribute('aria-invalid');
    ui.coordinateError.hidden = true;
  }, error => {
    if (request !== locationRequest) return;
    ui.geolocateButton.disabled = false;
    const messages = {
      1: 'L’accès à votre position a été refusé. Vous pouvez saisir les coordonnées manuellement.',
      2: 'Votre position est indisponible. Vous pouvez saisir les coordonnées manuellement.',
      3: 'La recherche de votre position a expiré. Veuillez réessayer ou saisir les coordonnées.',
    };
    displayError(new Error(messages[error.code] || 'Impossible de déterminer votre position.'));
  }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
});

window.addEventListener('pagehide', () => {
  activeSearch?.abort();
  activeDate?.abort();
  locationRequest++;
});
