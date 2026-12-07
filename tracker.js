import { fetchDB } from "./config.js";

const map = L.map("map").setView([25.0777, 121.2328], 6);
L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
  attribution: "&copy; OpenStreetMap &copy; CARTO"
}).addTo(map);

L.circleMarker([25.0777, 121.2328], { radius: 6, color: "#22c55e" })
  .addTo(map)
  .bindPopup("<strong>RCTP</strong> — Air Utopia Main Hub");

const markers = {};
let radarTimer = null;

document.getElementById("radar-login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("radar-email").value.trim().toLowerCase();
  const password = document.getElementById("radar-password").value;
  const errBox = document.getElementById("radar-error");

  const dbState = await fetchDB();
  const profile = dbState.users.find(u => u.email === email && u.password === password);

  if (!profile || profile.status !== "active" || (profile.role !== "admin" && profile.role !== "dispatcher")) {
    errBox.textContent = "Access Denied: Invalid credentials or insufficient role (Admin/Dispatcher only).";
    return;
  }

  document.getElementById("access-denied").classList.add("hidden");
  document.getElementById("radar-user-info").textContent = `${profile.name} [${profile.role.toUpperCase()}]`;

  updateRadar(dbState);
  if (radarTimer) clearInterval(radarTimer);
  radarTimer = setInterval(async () => {
    const latest = await fetchDB();
    updateRadar(latest);
  }, 5000);
});

function updateRadar(dbState) {
  const activeContainer = document.getElementById("active-flights-sidebar");
  const archiveContainer = document.getElementById("archive-flights-sidebar");
  activeContainer.innerHTML = "";
  archiveContainer.innerHTML = "";

  const activeIds = new Set();

  dbState.flights.forEach((f) => {
    if (f.status === "verified" || f.status === "in_flight") {
      activeIds.add(f.id);
      const t = f.telemetry || { lat: 25.0777, lon: 121.2328, alt: 0, spd: 0, hdg: 0 };

      activeContainer.innerHTML += `
        <div class="flight-card" onclick="focusAircraft(${t.lat}, ${t.lon})">
          <strong>${f.callsign} (${f.registration})</strong> • ${f.dep} → ${f.arr}
          <small>Pilot: ${f.pilotName}</small>
          <small>ALT: ${t.alt} ft | SPD: ${t.spd} kt | HDG: ${t.hdg}°</small>
          <small>Route: ${f.route}</small>
        </div>`;

      const popupHtml = `
        <strong>${f.callsign} (${f.registration})</strong><br/>
        Pilot: ${f.pilotName}<br/>
        ${f.dep} → ${f.arr}<br/>
        ALT: ${t.alt} ft | GS: ${t.spd} kt<br/>
        Route: ${f.route}`;

      if (markers[f.id]) {
        markers[f.id].setLatLng([t.lat, t.lon]).setPopupContent(popupHtml);
      } else {
        markers[f.id] = L.circleMarker([t.lat, t.lon], {
          radius: 7, color: "#38bdf8", fillColor: "#38bdf8", fillOpacity: 0.9
        }).addTo(map).bindPopup(popupHtml);
      }
    } else if (f.status === "completed") {
      archiveContainer.innerHTML += `
        <div class="flight-card archived">
          <strong>${f.callsign} (${f.registration})</strong> • ${f.dep} → ${f.arr}
          <small>Pilot: ${f.pilotName} | Time: ${f.flightTimeMinutes || 0} min</small>
          <small>Route: ${f.route}</small>
        </div>`;
    }
  });

  Object.keys(markers).forEach((id) => {
    if (!activeIds.has(id)) {
      map.removeLayer(markers[id]);
      delete markers[id];
    }
  });
}

window.focusAircraft = (lat, lon) => map.setView([lat, lon], 9);
