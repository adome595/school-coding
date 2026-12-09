import { AIRPORTS } from "./arptinfo.js";

// City-wide IATA codes are not individual airports. For map display only,
// use the main airport for each city when an exact airport code is unavailable.
const CITY_AIRPORT_FALLBACKS = {
  LON: "LHR", // London Heathrow
  PAR: "CDG", // Paris Charles de Gaulle
  ROM: "FCO", // Rome Fiumicino
  MIL: "MXP"  // Milan Malpensa
};

function getMapAirport(code) {
  const exactAirport = AIRPORTS.find(airport => airport[0] === code);
  if (exactAirport) return exactAirport;

  const fallbackCode = CITY_AIRPORT_FALLBACKS[code];
  return fallbackCode
    ? AIRPORTS.find(airport => airport[0] === fallbackCode)
    : null;
}

function greatCirclePoints(start, end, steps = 80) {
  const rad = Math.PI / 180;
  const toVector = ([lat, lon]) => {
    lat *= rad;
    lon *= rad;
    return [
      Math.cos(lat) * Math.cos(lon),
      Math.cos(lat) * Math.sin(lon),
      Math.sin(lat)
    ];
  };

  const a = toVector(start);
  const b = toVector(end);
  const dot = Math.max(-1, Math.min(1,
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  ));
  const omega = Math.acos(dot);
  const points = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let v;

    if (omega < 0.000001) {
      v = a;
    } else {
      const sinOmega = Math.sin(omega);
      const x = Math.sin((1 - t) * omega) / sinOmega;
      const y = Math.sin(t * omega) / sinOmega;
      v = [
        x * a[0] + y * b[0],
        x * a[1] + y * b[1],
        x * a[2] + y * b[2]
      ];
    }

    points.push([
      Math.atan2(v[2], Math.hypot(v[0], v[1])) / rad,
      Math.atan2(v[1], v[0]) / rad
    ]);
  }

  return points;
}

function showMapMessage(container, message) {
  let notice = container.querySelector(".route-map-message");

  if (!notice) {
    notice = document.createElement("div");
    notice.className = "route-map-message";
    notice.setAttribute("role", "status");
    container.appendChild(notice);
  }

  notice.textContent = message;
  notice.hidden = false;
}

export function renderAirportRoute(originCode, destinationCode, container) {
  const origin = getMapAirport(originCode);
  const destination = getMapAirport(destinationCode);

  if (!origin || !destination) {
    showMapMessage(container, "Airport coordinates unavailable.");
    return;
  }

  const leaflet = globalThis.L;

  if (!leaflet) {
    showMapMessage(
      container,
      "The map library did not load. Check your internet connection and reload the page."
    );
    return;
  }

  let map;

  try {
    // Wait until the results panel has been added and the map has a real size.
    requestAnimationFrame(() => {
      try {
        map = leaflet.map(container, {
          scrollWheelZoom: false
        });

        const tileLayer = leaflet.tileLayer(
          "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          }
        ).addTo(map);

        let tileErrors = 0;
        tileLayer.on("tileerror", () => {
          tileErrors += 1;
          if (tileErrors >= 2) {
            showMapMessage(
              container,
              "The route is shown, but map tiles could not load. Check your connection or content blocker."
            );
          }
        });

        tileLayer.on("load", () => {
          if (tileErrors === 0) {
            const notice = container.querySelector(".route-map-message");
            if (notice) notice.hidden = true;
          }
        });

        const route = leaflet.polyline(
          greatCirclePoints(
            [origin[2], origin[3]],
            [destination[2], destination[3]]
          ),
          {
            color: "#0047AB",
            weight: 4,
            opacity: 0.9
          }
        ).addTo(map);

        [origin, destination].forEach(airport => {
          leaflet.circleMarker([airport[2], airport[3]], {
            radius: 8,
            color: "#0047AB",
            weight: 2,
            fillColor: "#D7FF00",
            fillOpacity: 1
          })
            .bindTooltip(`${airport[0]} · ${airport[1]}`)
            .addTo(map);
        });

        map.fitBounds(route.getBounds(), {
          padding: [35, 35]
        });

        // Leaflet needs a size refresh after the results panel is rendered.
        requestAnimationFrame(() => map.invalidateSize());
      } catch (error) {
        if (map) map.remove();
        showMapMessage(
          container,
          "The map could not be initialized. Please reload the page or check your connection."
        );
        console.error("Airport route map initialization failed:", error);
      }
    });
  } catch (error) {
    showMapMessage(
      container,
      "The map could not be initialized. Please reload the page or check your connection."
    );
    console.error("Airport route map setup failed:", error);
  }
}
