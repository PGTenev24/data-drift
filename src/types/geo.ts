/**
 * Geo types — минимален локален GeoJSON (RFC 7946), без външни зависимости.
 * ВАЖНО: GeoJSON координатите са [lng, lat] (дължина, ширина). Картата (MapLibre) и чертането (terra-draw) ползват същия формат; помощниците са в src/lib/map-geometry.ts.
 */

/** [lng, lat] — в градуси, WGS84. */
export type Position = [lng: number, lat: number];

/** Затворен пръстен: ≥ 4 позиции, първата === последната. Външният пръстен е обратно на часовника (не се изисква строго). */
export type LinearRing = Position[];

export interface GeoJsonPolygon {
  type: 'Polygon';
  /** [0] = външен контур, [1..] = дупки (не се ползват в MVP, но се приемат). */
  coordinates: LinearRing[];
}

export interface GeoJsonMultiPolygon {
  type: 'MultiPolygon';
  coordinates: LinearRing[][];
}

/** Геометрията на зона. В базата се пази като JSON низ (виж scripts/prisma-schema.mjs). */
export type ZoneGeometry = GeoJsonPolygon | GeoJsonMultiPolygon;

/** Точка във формата на Geolocation API ({ lat, lng }). */
export interface LatLng {
  lat: number;
  lng: number;
}

/** Ограничаващ правоъгълник за бърз предварителен филтър. */
export interface BBox {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
}

/** Откъде е дошла позицията на потребителя. */
export type LocationSource = 'GPS' | 'DEMO' | 'MANUAL';
