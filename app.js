import { CONFIG, fetchDB, saveDB } from "./config.js";

let currentUser = null;
let dbState = { users: [], flights: [] };
let pollTimer = null;

// --- LOGIN ---
document.getElementById("auth-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("auth-email").value.trim().toLowerCase();
  const password = document.getElementById("auth-password").value;
  const errBox = document.getElementById("auth-error");
  errBox.textContent = "Connecting to Air Utopia cloud...";

  dbState = await fetchDB();
  const user = dbState.users.find(u => u.email === email);

  if (!user) {
    errBox.textContent = "Account not found. Click 'Register' to create a pilot account.";
    return;
  }
  if (user.password !== password) {
    errBox.textContent = "Incorrect password.";
    return;
  }
  if (user.status === "kicked") {
    errBox.textContent = "";
    toggleView("kicked-view");
    return;
  }

  errBox.textContent = "";
  currentUser = user;
  localStorage.setItem("au_session", JSON.stringify({ email, password }));
  setupWorkspace();
});

// --- REGISTER ---
document.getElementById("btn-register").addEventListener("click", async () => {
  const email = document.getElementById("auth-email").value.trim().toLowerCase();
  const name = document.getElementById("auth-name").value.trim();
  const password = document.getElementById("auth-password").value;
  const errBox = document.getElementById("auth-error");

  if (!email || !password || !name) {
    errBox.textContent = "Please fill in Email, Pilot Name/Callsign, and Password to register.";
    return;
  }

  errBox.textContent = "Registering account...";
  dbState = await fetchDB();

  if (dbState.users.some(u => u.email === email)) {
    errBox.textContent = "This email is already registered. Click 'Sign In'.";
    return;
  }

  const newUser = {
    email,
    name,
    password,
    role: email === CONFIG.ADMIN_EMAIL.toLowerCase() ? "admin" : "pilot",
    status: "active"
  };

  dbState.users.push(newUser);
  await saveDB(dbState);

  errBox.textContent = "";
  currentUser = newUser;
  localStorage.setItem("au_session", JSON.stringify({ email, password }));
  setupWorkspace();
});

// --- AUTO-RESTORE SESSION ---
window.addEventListener("DOMContentLoaded", async () => {
  const saved = localStorage.getItem("au_session");
  if (!saved) return;
  const { email, password } = JSON.parse(saved);
  dbState = await fetchDB();
  const user = dbState.users.find(u => u.email === email && u.password === password);
  if (user && user.status === "active") {
    currentUser = user;
    setupWorkspace();
  }
});

document.getElementById("btn-logout").addEventListener("click", () => {
  if (pollTimer) clearInterval(pollTimer);
  localStorage.removeItem("au_session");
  currentUser = null;
  document.getElementById("user-controls").classList.add("hidden");
  toggleView("auth-view");
});

function toggleView(viewId) {
  ["auth-view", "kicked-view", "dashboard-view"].forEach(id => {
    document.getElementById(id).classList.toggle("hidden", id !== viewId);
  });
}

function setupWorkspace() {
  toggleView("dashboard-view");
  document.getElementById("user-controls").classList.remove("hidden");
  document.getElementById("user-name").textContent = currentUser.name;
  document.getElementById("user-badge").textContent = currentUser.role.toUpperCase();

  const isAdmin = currentUser.role === "admin";
  const isDispatcher = currentUser.role === "dispatcher" || isAdmin;

  document.getElementById("nav-admin").classList.toggle("hidden", !isAdmin);
  document.getElementById("nav-dispatch").classList.toggle("hidden", !isDispatcher);
  document.getElementById("link-tracker").classList.toggle("hidden", !isDispatcher);

  initTabs();
  renderAll();

  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(async () => {
    dbState = await fetchDB();
    renderAll();
  }, 5000);
}

function initTabs() {
  document.querySelectorAll(".tab-btn[data-tab]").forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach(c => c.classList.add("hidden"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.remove("hidden");
    };
  });
}

function renderAll() {
  renderFlights();
  if (currentUser.role === "admin" || currentUser.role === "dispatcher") {
    renderUsers();
  }
}

function renderFlights() {
  const pilotList = document.getElementById("pilot-flight-list");
  const dispList = document.getElementById("dispatcher-flight-list");
  const historyList = document.getElementById("pilot-history-list");
  const activeBox = document.getElementById("active-flight-box");

  pilotList.innerHTML = "";
  dispList.innerHTML = "";
  historyList.innerHTML = "";
  let hasActive = false;

  dbState.flights.forEach((f) => {
    const isMine = f.pilotEmail === currentUser.email;

    if (isMine && f.status === "dispatched") {
      pilotList.innerHTML += `
        <div class="flight-item">
          <div>
            <strong>${f.callsign} (${f.registration})</strong> • ${f.dep} → ${f.arr}<br/>
            <small class="muted">ACFT: ${f.aircraft} | RTE: ${f.route}</small>
          </div>
          <button class="btn btn-success" onclick="verifyFlight('${f.id}')">Verify Flight</button>
        </div>`;
    }

    if (isMine && (f.status === "verified" || f.status === "in_flight")) {
      hasActive = true;
      activeBox.innerHTML = `
        <div class="flight-item" style="border-color: var(--primary)">
          <div>
            <span class="role-pill">${f.status.toUpperCase()}</span>
            <strong>${f.callsign}</strong> (${f.registration})<br/>
            <p style="margin:6px 0">${f.dep} → ${f.arr} | Route: <code>${f.route}</code></p>
            <small class="muted">Flight ID for Addon: <code>${f.id}</code></small>
          </div>
          <button class="btn btn-primary" onclick="completeFlight('${f.id}')">Log Arrival</button>
        </div>`;
    }

    if (isMine && f.status === "completed") {
      historyList.innerHTML += `
        <div class="flight-item">
          <div>
            <strong>${f.callsign}</strong> (${f.dep} → ${f.arr})<br/>
            <small class="muted">Reg: ${f.registration} | Time: ${f.flightTimeMinutes || 0} mins</small>
          </div>
          <span class="role-pill">LOGGED</span>
        </div>`;
    }

    dispList.innerHTML += `
      <div class="flight-item">
        <div>
          <strong>${f.callsign}</strong> [${f.registration}] — <em>${f.status.toUpperCase()}</em><br/>
          <small class="muted">${f.dep} → ${f.arr} | Pilot: ${f.pilotName}</small>
        </div>
        ${f.status !== "completed" && f.status !== "cancelled"
          ? `<button class="btn btn-danger" onclick="cancelFlight('${f.id}')">Cancel</button>` : ""}
      </div>`;
  });

  if (!hasActive) {
    activeBox.innerHTML = `<p class="muted">No verified flight active. Select and verify a dispatch on the left.</p>`;
  }
}

window.verifyFlight = async (id) => {
  dbState = await fetchDB();
  const flight = dbState.flights.find(f => f.id === id);
  if (flight) {
    flight.status = "verified";
    flight.verifiedAt = Date.now();
    flight.telemetry = { lat: 25.0777, lon: 121.2328, alt: 0, spd: 0, hdg: 50 };
    await saveDB(dbState);
    renderAll();
  }
};

window.completeFlight = async (id) => {
  dbState = await fetchDB();
  const flight = dbState.flights.find(f => f.id === id);
  if (flight) {
    flight.status = "completed";
    flight.flightTimeMinutes = Math.max(1, Math.round((Date.now() - (flight.verifiedAt || Date.now())) / 60000));
    await saveDB(dbState);
    renderAll();
  }
};

document.getElementById("dispatch-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  dbState = await fetchDB();
  const pilotSelect = document.getElementById("disp-pilot");

  dbState.flights.unshift({
    id: "AU-" + Math.floor(100000 + Math.random() * 900000),
    callsign: document.getElementById("disp-callsign").value.toUpperCase(),
    registration: document.getElementById("disp-reg").value.toUpperCase(),
    aircraft: document.getElementById("disp-aircraft").value.toUpperCase(),
    dep: document.getElementById("disp-dep").value.toUpperCase(),
    arr: document.getElementById("disp-arr").value.toUpperCase(),
    route: document.getElementById("disp-route").value.toUpperCase(),
    pilotEmail: pilotSelect.value,
    pilotName: pilotSelect.options[pilotSelect.selectedIndex].dataset.name,
    status: "dispatched"
  });

  await saveDB(dbState);
  e.target.reset();
  document.getElementById("disp-dep").value = "RCTP";
  renderAll();
});

window.cancelFlight = async (id) => {
  dbState = await fetchDB();
  const flight = dbState.flights.find(f => f.id === id);
  if (flight) {
    flight.status = "cancelled";
    await saveDB(dbState);
    renderAll();
  }
};

function renderUsers() {
  const tbody = document.getElementById("admin-user-table");
  const pilotSelect = document.getElementById("disp-pilot");
  tbody.innerHTML = "";
  pilotSelect.innerHTML = "";

  dbState.users.forEach((u) => {
    if (u.status === "active") {
      pilotSelect.innerHTML += `<option value="${u.email}" data-name="${u.name}">${u.name} (${u.email})</option>`;
    }
    tbody.innerHTML += `
      <tr>
        <td>${u.name}</td>
        <td>${u.email}</td>
        <td>
          <select onchange="changeRole('${u.email}', this.value)">
            <option value="pilot" ${u.role === "pilot" ? "selected" : ""}>Pilot</option>
            <option value="dispatcher" ${u.role === "dispatcher" ? "selected" : ""}>Dispatcher</option>
            <option value="admin" ${u.role === "admin" ? "selected" : ""}>Admin</option>
          </select>
        </td>
        <td>${u.status.toUpperCase()}</td>
        <td>
          ${u.status === "active"
            ? `<button class="btn btn-danger" onclick="kickPilot('${u.email}', 'kicked')">Kick</button>`
            : `<button class="btn btn-success" onclick="kickPilot('${u.email}', 'active')">Restore</button>`}
        </td>
      </tr>`;
  });
}

document.getElementById("btn-add-pilot").addEventListener("click", async () => {
  const email = document.getElementById("admin-add-email").value.trim().toLowerCase();
  const name = document.getElementById("admin-add-name").value.trim();
  const password = document.getElementById("admin-add-pass").value.trim() || "au1234";
  if (!email) return;

  dbState = await fetchDB();
  if (!dbState.users.some(u => u.email === email)) {
    dbState.users.push({ email, name: name || email.split("@")[0], password, role: "pilot", status: "active" });
    await saveDB(dbState);
    renderAll();
  }
  document.getElementById("admin-add-email").value = "";
  document.getElementById("admin-add-name").value = "";
  document.getElementById("admin-add-pass").value = "";
});

window.changeRole = async (email, role) => {
  dbState = await fetchDB();
  const user = dbState.users.find(u => u.email === email);
  if (user) { user.role = role; await saveDB(dbState); renderAll(); }
};

window.kickPilot = async (email, status) => {
  dbState = await fetchDB();
  const user = dbState.users.find(u => u.email === email);
  if (user) { user.status = status; await saveDB(dbState); renderAll(); }
};
