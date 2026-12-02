import type { StyleSpecification } from 'maplibre-gl';

export const kazanMapStyle: StyleSpecification = {
  version: 8,
  sources: {
    city: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
  },
  layers: [
    { id: 'ground', type: 'background', paint: { 'background-color': '#f4f3ef' } },
    { id: 'parks', type: 'fill', source: 'city', 'source-layer': 'park', paint: { 'fill-color': '#e5ebdf' } },
    { id: 'woods', type: 'fill', source: 'city', 'source-layer': 'landcover',
      filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#e2eadb' } },
    { id: 'water', type: 'fill', source: 'city', 'source-layer': 'water', paint: { 'fill-color': '#d5e7ee' } },
    { id: 'streams', type: 'line', source: 'city', 'source-layer': 'waterway',
      paint: { 'line-color': '#cbdfe8', 'line-width': 1 } },
    { id: 'buildings', type: 'fill', source: 'city', 'source-layer': 'building', minzoom: 13,
      paint: { 'fill-color': '#e6e2da', 'fill-outline-color': '#dfdbd1' } },
    { id: 'paths', type: 'line', source: 'city', 'source-layer': 'transportation', minzoom: 13,
      filter: ['==', ['get', 'class'], 'path'], paint: { 'line-color': '#fff', 'line-width': 1.1 } },
    { id: 'street-edges', type: 'line', source: 'city', 'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#e5dfd4', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.6, 15, 4.5, 19, 13] } },
    { id: 'streets', type: 'line', source: 'city', 'source-layer': 'transportation',
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#fff', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 1.2, 15, 3.5, 19, 11] } },
  ],
};
