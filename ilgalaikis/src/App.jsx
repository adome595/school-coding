import { useState } from "react";

export default function App() {
  const [destination, setDestination] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [origin, setOrigin] = useState("");

  function handleSubmit(event) {
    event.preventDefault();
    // Flight-search behavior will be migrated in the next stage.
  }

  return (
    <main className="app">
      <header className="topbox">
        <h1>Kelionių skaičiuoklė</h1>
      </header>

      <section className="search-panel" aria-label="Skrydžių paieška">
        <form className="search-form" onSubmit={handleSubmit}>
          <label>
            <span className="visually-hidden">Kur skrendate?</span>
            <input
              type="text"
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              placeholder="Kur skrendate? (pvz. Londonas)"
            />
          </label>

          <label>
            <span className="visually-hidden">Skrydžio data</span>
            <input
              type="date"
              value={departureDate}
              onChange={(event) => setDepartureDate(event.target.value)}
            />
          </label>

          <label>
            <span className="visually-hidden">Išvykimo vieta</span>
            <input
              type="text"
              value={origin}
              onChange={(event) => setOrigin(event.target.value)}
              placeholder="Iš (nebūtina)"
            />
          </label>

          <button type="submit">Ieškoti skrydžių</button>
        </form>
      </section>

      <section id="results" className="results" aria-live="polite">
        <p className="migration-note">
          React versijos pradinis vaizdas. Skrydžių paieškos funkcionalumas bus
          perkeltas kitame etape; dabartinė veikianti svetainė lieka nepakeista.
        </p>
      </section>
    </main>
  );
}
