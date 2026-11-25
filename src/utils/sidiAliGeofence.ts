/**
 * Polygone administratif officiel de la Commune de Sidi Ali (Wilaya de Mostaganem, Algérie).
 * Coordonnées [longitude, latitude] issues de la limite communale OpenStreetMap.
 */
export const SIDI_ALI_POLYGON: ReadonlyArray<readonly [number, number]> = [
  [0.35025, 36.05924],
  [0.36729, 36.05293],
  [0.38142, 36.05288],
  [0.38028, 36.03478],
  [0.37414, 36.02664],
  [0.39563, 36.01278],
  [0.42786, 36.02446],
  [0.44984, 36.01461],
  [0.45672, 36.00613],
  [0.45317, 35.99416],
  [0.45713, 35.98762],
  [0.45578, 35.97827],
  [0.46442, 35.99112],
  [0.47086, 35.98109],
  [0.47118, 35.98768],
  [0.47443, 35.98985],
  [0.48164, 35.98338],
  [0.49509, 35.98098],
  [0.49425, 35.97473],
  [0.49702, 35.97255],
  [0.51394, 35.98069],
  [0.51833, 35.98642],
  [0.52195, 35.97857],
  [0.51365, 35.97296],
  [0.52231, 35.96889],
  [0.53642, 35.97863],
  [0.53558, 35.98464],
  [0.54387, 35.98533],
  [0.54843, 35.99255],
  [0.55409, 35.98894],
  [0.55608, 35.99399],
  [0.55274, 36.00281],
  [0.5405, 36.01512],
  [0.54473, 36.02653],
  [0.54687, 36.05998],
  [0.55126, 36.06165],
  [0.5445, 36.075],
  [0.53367, 36.0782],
  [0.53156, 36.0959],
  [0.52149, 36.09608],
  [0.51896, 36.09092],
  [0.50362, 36.08938],
  [0.48538, 36.09975],
  [0.47658, 36.11355],
  [0.47801, 36.11774],
  [0.47137, 36.11928],
  [0.46456, 36.11665],
  [0.46144, 36.12112],
  [0.44732, 36.11968],
  [0.43852, 36.12306],
  [0.42634, 36.12175],
  [0.42171, 36.12719],
  [0.42062, 36.1398],
  [0.40588, 36.15211],
  [0.39924, 36.1457],
  [0.36709, 36.14128],
  [0.36486, 36.12576],
  [0.37176, 36.11309],
  [0.38216, 36.10874],
  [0.38458, 36.09287],
  [0.37468, 36.08783],
  [0.37375, 36.08342],
  [0.36864, 36.08388],
  [0.36715, 36.07562],
  [0.35772, 36.07007],
  [0.35025, 36.05924],
];

export const SIDI_ALI_BBOX = {
  minLat: 35.96888,
  maxLat: 36.15229,
  minLon: 0.35025,
  maxLon: 0.55608,
} as const;

/**
 * Vérifie si une coordonnée GPS (latitude, longitude) se situe à l'intérieur
 * de la commune de Sidi Ali (Wilaya de Mostaganem).
 */
export function isInsideSidiAli(latitude: number, longitude: number): boolean {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  if (
    latitude < SIDI_ALI_BBOX.minLat ||
    latitude > SIDI_ALI_BBOX.maxLat ||
    longitude < SIDI_ALI_BBOX.minLon ||
    longitude > SIDI_ALI_BBOX.maxLon
  ) {
    return false;
  }

  let inside = false;
  for (let i = 0, j = SIDI_ALI_POLYGON.length - 1; i < SIDI_ALI_POLYGON.length; j = i++) {
    const xi = SIDI_ALI_POLYGON[i][0];
    const yi = SIDI_ALI_POLYGON[i][1];
    const xj = SIDI_ALI_POLYGON[j][0];
    const yj = SIDI_ALI_POLYGON[j][1];

    const intersect =
      yi > latitude !== yj > latitude &&
      longitude < ((xj - xi) * (latitude - yi)) / (yj - yi) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}
