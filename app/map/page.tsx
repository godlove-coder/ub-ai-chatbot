"use client";
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Venue = { id: string; name: string; description: string | null; latitude: number; longitude: number };
type LMap = import("leaflet").Map;
type LMarker = import("leaflet").CircleMarker;

const UB_CENTER: [number, number] = [4.15, 9.293]; // University of Buea, used when no venues exist yet

const km =(a: [number, number], b: [number, number]) => {
  const R = 6371, r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b[0] - a[0]) / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(r(b[1] - a[1]) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export default function MapPage() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Venue | null>(null);
  const [me, setMe] = useState<[number, number] | null>(null);
  const [geoErr, setGeoErr] = useState("");
  const mapRef = useRef<LMap | null>(null);
  const markers = useRef<Record<string, LMarker>>({});
  const meMarker = useRef<LMarker | null>(null);

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    supabaseBrowser().from("venues").select("*").order("name").then(({ data }) => {
      setVenues((data ?? []) as Venue[]);
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    // Leaflet loads asynchronously, so the cleanup can run before the map exists
    // (React strict mode mounts twice in development). The flag stops a stale init.
    let cancelled = false;
    let map: LMap | null = null;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled) return;
      const center: [number, number] = venues.length ? [venues[0].latitude, venues[0].longitude] : UB_CENTER;
      map = L.map("map").setView(center, 16);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map);
      markers.current = {};
      venues.forEach((v) => {
        const m = L.circleMarker([v.latitude, v.longitude], { radius: 9, color: "#167a5b", fillColor: "#1f9d77", fillOpacity: 0.9 })
          .addTo(map!).bindTooltip(v.name, { permanent: false });
        m.on("click", () => setSel(v));
        markers.current[v.id] = m;
      });
      if (venues.length > 1) map.fitBounds(L.latLngBounds(venues.map((v) => [v.latitude, v.longitude] as [number, number])), { padding: [30, 30], animate: false });
      mapRef.current = map;
    })();
    return () => {
      cancelled = true;
      // Stop any running pan/zoom first: removing mid-animation throws "_leaflet_pos" errors.
      map?.stop(); map?.off(); map?.remove();
      mapRef.current = null;
      meMarker.current = null;
    };
  }, [loaded, venues]);

  useEffect(() => {
    if (sel && mapRef.current) { mapRef.current.flyTo([sel.latitude, sel.longitude], 18); markers.current[sel.id]?.openTooltip(); }
  }, [sel]);

  const locate = () => {
    setGeoErr("");
    if (!navigator.geolocation) return setGeoErr("Your browser does not support GPS.");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const p: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setMe(p);
        const L = (await import("leaflet")).default;
        meMarker.current?.remove();
        if (mapRef.current) meMarker.current = L.circleMarker(p, { radius: 8, color: "#2563eb", fillColor: "#3b82f6", fillOpacity: 1 }).addTo(mapRef.current).bindTooltip("You");
      },
      () => setGeoErr("Location permission was denied. You can still pick a venue from the list."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const needle = q.trim().toLowerCase();
  const shown = venues.filter((v) => `${v.name} ${v.description ?? ""}`.toLowerCase().includes(needle));
  const dist = sel && me ? km(me, [sel.latitude, sel.longitude]) : null;
  const directions = sel
    ? `https://www.google.com/maps/dir/?api=1${me ? `&origin=${me[0]},${me[1]}` : ""}&destination=${sel.latitude},${sel.longitude}&travelmode=walking`
    : "#";

  return (
    <div className="page">
      <div className="card">
        <h1>Campus map</h1>
        <p className="sub">Search for a venue, allow location access to see how far it is, and get directions.</p>
        <div className="map-wrap">
          <div>
            <input placeholder="Search venue (e.g. Amphitheatre)" value={q} onChange={(e) => setQ(e.target.value)} />
            <div style={{ marginTop: 10, maxHeight: 330, overflowY: "auto" }}>
              {shown.map((v) => (
                <div key={v.id} className={`venue ${sel?.id === v.id ? "on" : ""}`} onClick={() => setSel(v)}>
                  <strong>{v.name}</strong>
                  {v.description && <div className="src">{v.description}</div>}
                </div>
              ))}
              {!shown.length && <div className="sub">No venue found.</div>}
            </div>
            <button className="btn ghost block" onClick={locate}>Use my location</button>
            {geoErr && <div className="error">{geoErr}</div>}
            {sel && (
              <div style={{ marginTop: 10 }}>
                <div><strong>{sel.name}</strong>{dist !== null && ` · ${dist < 1 ? Math.round(dist * 1000) + " m" : dist.toFixed(1) + " km"} away`}</div>
                <a className="btn block" href={directions} target="_blank" rel="noreferrer">Directions</a>
              </div>
            )}
          </div>
          <div id="map" />
        </div>
      </div>
    </div>
  );
}
