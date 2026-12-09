import { AIRPORTS } from "./arptinfo.js";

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

export function renderAirportRoute(originCode, destinationCode, container) {
  const origin = AIRPORTS.find(a => a[0] === originCode);
  const destination = AIRPORTS.find(a => a[0] === destinationCode);

  if (!origin || !destination) {
    container.textContent = "Airport coordinates unavailable.";
    return;
  }

  if (typeof L === "undefined") {
    container.textContent = "The map could not be loaded. Please check your internet connection.";
    return;
  }

  const map = L.map(container, {
    scrollWheelZoom: false
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);

  const route = L.polyline(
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
    L.circleMarker([airport[2], airport[3]], {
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

  requestAnimationFrame(() => map.invalidateSize());
}
