"use client";
import L from "leaflet";
import { useEffect, useRef } from "react";

export type Pin = { id: string; lat: number; lng: number; text: string; off?: boolean };
type Point = { lat: number; lng: number };

/** Leaflet over OpenStreetMap. `onPick` turns taps on the map into a location. */
export default function LeafletMap({ center, zoom = 14, pins, active, me, onPin, onPick, className, label }: { center: Point; zoom?: number; pins: Pin[]; active?: string | null; me?: Point | null; onPin?: (id: string) => void; onPick?: (p: Point) => void; className?: string; label: string }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  const layer = useRef<L.LayerGroup>(null);
  const cb = useRef({ onPin, onPick });
  useEffect(() => {
    cb.current = { onPin, onPick };
  });

  useEffect(() => {
    const m = L.map(el.current!, { zoomControl: false }).setView([center.lat, center.lng], zoom);
    m.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    m.on("click", (e) => cb.current.onPick?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current!);
    return () => {
      ro.disconnect();
      m.remove();
    };
    // The map is created once; the effects below move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map.current?.setView([center.lat, center.lng], zoom);
  }, [center.lat, center.lng, zoom]);

  useEffect(() => {
    const g = layer.current;
    if (!g) return;
    g.clearLayers();
    for (const p of pins) {
      const tag = document.createElement("span");
      tag.className = `pin ${p.id === active ? "on" : p.off ? "off" : ""}`;
      tag.textContent = p.text;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ html: tag, className: "", iconSize: [0, 0] }), zIndexOffset: p.id === active ? 1000 : 0, title: p.text, alt: p.text })
        .on("click", () => cb.current.onPin?.(p.id))
        .addTo(g);
    }
    if (me) L.circleMarker([me.lat, me.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }).addTo(g);
  }, [pins, active, me]);

  return <div ref={el} role="region" aria-label={label} className={`isolate ${className}`} />;
}
