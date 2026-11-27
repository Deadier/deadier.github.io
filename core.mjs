export const SEARCH_RADIUS = 2500;
export const DATASET = 'observatoire_2g_3g_4g';
const API_ROOT = 'https://data.anfr.fr/d4c/api/';
const PAGE_SIZE = 1000;
const SEARCH_LIMIT = 10000;

const operator = (apiName, label, logo) => Object.freeze({ apiName, label, logo: `logos_operateurs/${logo}.svg` });
export const OPERATORS = Object.freeze({
  metropole: Object.freeze([
    operator('ORANGE', 'ORANGE', 'Orange'),
    operator('BOUYGUES TELECOM', 'BOUYGUES TELECOM', 'Bouygues_Telecom'),
    operator('SFR', 'SFR', 'SFR'),
    operator('FREE MOBILE', 'FREE MOBILE', 'Free_mobile'),
  ]),
  antilles: Object.freeze([
    operator('ORANGE', 'ORANGE CARAIBES', 'Orange_Caraibe'),
    operator('FREE CARAIBES', 'FREE CARAIBES', 'Free_caraibe'),
    operator('DIGICEL', 'DIGICEL', 'Digicel'),
    operator('OUTREMER TELECOM', 'SFR CARAIBES', 'SFR_caraibe'),
  ]),
});

export function parseCoordinates(value) {
  const decimal = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)';
  const match = new RegExp(`^\\s*(${decimal})\\s*,\\s*(${decimal})\\s*$`).exec(value);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

export function perimeterForCounts(counts) {
  if (!counts.length || counts.some(n => !Number.isSafeInteger(n) || n < 0)) {
    throw new Error('Les résultats sont incomplets ou invalides.');
  }
  const minimum = Math.min(...counts);
  return minimum <= 5 ? 300 : minimum <= 25 ? 150 : 80;
}

// This API currently requires literal commas in geofilter.distance. Keep them
// unescaped; encodeURIComponent still escapes every dynamic parameter value.
function queryParameters(operator, coordinates, radius) {
  const { latitude, longitude } = coordinates;
  return `refine.adm_lb_nom=${encodeURIComponent(operator.apiName)}` +
    '&refine.statut=En%20service&refine.statut=Techniquement%20op%C3%A9rationnel' +
    `&geofilter.distance=${latitude},${longitude},${radius}`;
}

export function buildMapUrl(operator, coordinates, radius = SEARCH_RADIUS) {
  const bounds = [35, 70, 140, 270, 550, 1100, 2200, 4400, 8800];
  const index = bounds.findIndex(bound => radius <= bound);
  const zoom = index < 0 ? 11 : 20 - index;
  return 'https://data.anfr.fr/visualisation/frame/map/' +
    `?id=${DATASET}&${queryParameters(operator, coordinates, radius)}` +
    `&location=${zoom},${coordinates.latitude},${coordinates.longitude}` +
    '&datasetcard=true&scrollWheelZoom=true';
}

export async function fetchJson(url, { signal, timeoutMs = 20000, fetchImpl = globalThis.fetch } = {}) {
  signal?.throwIfAborted();
  const controller = new AbortController();
  const abort = () => controller.abort(signal.reason);
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(
    new DOMException('L’API ANFR met trop de temps à répondre. Veuillez réessayer.', 'TimeoutError'),
  ), timeoutMs);
  try {
    const response = await fetchImpl(url, { mode: 'cors', signal: controller.signal });
    if (!response.ok) throw new Error(`Erreur HTTP ${response.status}. Veuillez réessayer plus tard.`);
    const data = await response.json();
    controller.signal.throwIfAborted();
    return data;
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    if (error instanceof SyntaxError) throw new Error('L’API ANFR a renvoyé une réponse JSON invalide.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function countSupports(operator, coordinates, options = {}) {
  const uniqueSupports = new Set();
  let start = 0;
  let total;
  do {
    options.signal?.throwIfAborted();
    const url = `${API_ROOT}records/1.0/search/?dataset=${DATASET}&rows=${PAGE_SIZE}` +
      `&start=${start}&sort=id&${queryParameters(operator, coordinates, SEARCH_RADIUS)}`;
    const data = await fetchJson(url, options);
    if (data?.status !== 'success' || !Array.isArray(data.records) ||
        !Number.isSafeInteger(data.nhits) || data.nhits < 0) {
      throw new Error('L’API ANFR a renvoyé une erreur ou un résultat invalide. Aucun comptage fiable n’est disponible.');
    }
    if (data.nhits > SEARCH_LIMIT) {
      throw new Error(`Résultat incomplet : ${operator.label} dépasse la limite de ${SEARCH_LIMIT.toLocaleString('fr-FR')} enregistrements consultables. Aucun périmètre ne peut être calculé.`);
    }
    if (total !== undefined && total !== data.nhits) {
      throw new Error('Les données ANFR ont changé pendant la recherche. Veuillez relancer le comptage.');
    }
    total = data.nhits;
    if (data.records.length > Math.min(PAGE_SIZE, total - start) ||
        (start < total && data.records.length === 0)) {
      throw new Error('Résultat incomplet : la pagination ANFR ne permet pas de terminer le comptage.');
    }
    for (const record of data.records) {
      const id = record?.fields?.sup_id;
      if (!((typeof id === 'number' && Number.isSafeInteger(id) && id >= 0) ||
            (typeof id === 'string' && /^\d+$/.test(id)))) {
        throw new Error('Résultat invalide : un identifiant de support est absent ou incorrect.');
      }
      uniqueSupports.add(String(id).replace(/^0+(?=\d)/, ''));
    }
    start += data.records.length;
  } while (start < total);
  return uniqueSupports.size;
}

export async function searchOperators(operators, coordinates, options = {}) {
  const results = new Array(operators.length);
  let next = 0;
  let failed = false;
  async function worker() {
    while (!failed && next < operators.length) {
      options.signal?.throwIfAborted();
      const index = next++;
      try {
        const count = await countSupports(operators[index], coordinates, options);
        options.signal?.throwIfAborted();
        results[index] = { operator: operators[index], count };
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, operators.length) }, worker));
  return results;
}

export async function fetchDatasetDate(options = {}) {
  // The catalogue download endpoint returns a plain array. Paginate instead
  // of assuming the requested dataset remains in its first page.
  const size = 100;
  for (let start = 0; start < SEARCH_LIMIT; start += size) {
    const url = `${API_ROOT}datasets/2.0/download/json/` +
      `facet.field=%5B%22organization%22,%22tags%22,%22themes%22,%22features%22%5D` +
      `&rows=${size}&start=${start}&fq=-dataset_not_visible:(1)`;
    const data = await fetchJson(url, options);
    if (!Array.isArray(data)) throw new Error('Le catalogue ANFR a renvoyé un format inattendu.');
    const dataset = data.find(item => item?.name === DATASET);
    if (dataset) {
      const dates = (Array.isArray(dataset.resources) ? dataset.resources : [])
        .map(resource => resource?.last_modified)
        .filter(value => typeof value === 'string' && value.trim())
        .map(value => new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`))
        .filter(date => !Number.isNaN(date.getTime()));
      return dates.length ? new Date(Math.max(...dates.map(date => date.getTime()))) : null;
    }
    if (data.length < size) return null;
  }
  throw new Error('Le jeu de données n’a pas pu être retrouvé dans le catalogue ANFR.');
}
