/** Osh first: it is the launch focus. Names are in messages under `city.*`. */
export const cities = [
  { id: "osh", lat: 40.5283, lng: 72.7985 },
  { id: "bishkek", lat: 42.8746, lng: 74.5698 },
  { id: "jalal-abad", lat: 40.9333, lng: 73.0 },
  { id: "karakol", lat: 42.4907, lng: 78.3936 },
  { id: "tokmok", lat: 42.8419, lng: 75.3015 },
  { id: "uzgen", lat: 40.7699, lng: 73.3007 },
  { id: "kara-balta", lat: 42.8142, lng: 73.8481 },
  { id: "balykchy", lat: 42.4602, lng: 76.1871 },
  { id: "naryn", lat: 41.4287, lng: 75.9911 },
  { id: "talas", lat: 42.5228, lng: 72.2427 },
  { id: "batken", lat: 40.0626, lng: 70.8194 },
  { id: "kyzyl-kiya", lat: 40.2568, lng: 72.1279 },
] as const;
export const cityById = (id: string) => cities.find((c) => c.id === id) ?? cities[0];

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
/** 2GIS route link: points are lng,lat; an empty first point means "from my location". */
export const routeUrl = (v: { lat: number; lng: number }) => `https://2gis.kg/directions/points/%7C${v.lng}%2C${v.lat}`;
