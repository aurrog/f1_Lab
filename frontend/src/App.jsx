
import { useEffect, useMemo, useState } from "react";
import "./App.css";

const API_BASE_URL = "http://127.0.0.1:8000";

const TYRES = [
  { id: "SOFT", label: "Soft", color: "#e45b5b", description: "Maximum grip" },
  { id: "MEDIUM", label: "Medium", color: "#e9bd43", description: "Balanced pace" },
  { id: "HARD", label: "Hard", color: "#e8edf2", description: "Long durability" },
  { id: "INTERMEDIATE", label: "Intermediate", color: "#49b77b", description: "Light rain" },
  { id: "WET", label: "Wet", color: "#4b9edb", description: "Heavy rain" },
];

function normalizeDriver(driver) {
  const fullName =
    driver.full_name ||
    [driver.first_name, driver.last_name].filter(Boolean).join(" ") ||
    driver.broadcast_name ||
    driver.name_acronym ||
    "Unknown driver";

  return {
    id: `${driver.session_key}-${driver.driver_number}`,
    number: driver.driver_number,
    name: fullName,
    acronym: driver.name_acronym || "—",
    team: driver.team_name || "Unknown team",
    teamColor: driver.team_colour
      ? `#${driver.team_colour.replace("#", "")}`
      : "#777777",
    portrait: driver.headshot_url || "",
    country: driver.country_code || "",
    sessionKey: driver.session_key,
    meetingKey: driver.meeting_key,
  };
}

function formatDate(dateString) {
  if (!dateString) return "—";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function createStint(id, laps = 10, tyre = "MEDIUM") {
  return { id, laps, tyre };
}

function App() {
  const [races, setRaces] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [selectedSession, setSelectedSession] = useState("");
  const [selectedDriver, setSelectedDriver] = useState(null);

  const [activePage, setActivePage] = useState("Overview");
  const [modalDriver, setModalDriver] = useState(null);

  const [loadingRaces, setLoadingRaces] = useState(true);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [apiError, setApiError] = useState("");

  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("number");

  const [raceLaps, setRaceLaps] = useState("");
  const [stints, setStints] = useState([createStint(1, 10, "MEDIUM")]);
  const [nextStintId, setNextStintId] = useState(2);
  const [strategyName, setStrategyName] = useState("Race strategy");
  const [strategySaved, setStrategySaved] = useState(false);

  useEffect(() => {
    async function loadRaces() {
      try {
        setLoadingRaces(true);
        setApiError("");

        const response = await fetch(`${API_BASE_URL}/api/v1/races/`);
        if (!response.ok) {
          throw new Error(`Races API returned ${response.status}`);
        }

        const data = await response.json();
        const raceList = Array.isArray(data) ? data : [];
        setRaces(raceList);

        if (raceList.length > 0) {
          setSelectedSession(String(raceList[0].session_key));
        }
      } catch (error) {
        setApiError(`Unable to load race calendar. ${error.message}`);
      } finally {
        setLoadingRaces(false);
      }
    }

    loadRaces();
  }, []);

  useEffect(() => {
    if (!selectedSession) return;

    async function loadDrivers() {
      try {
        setLoadingDrivers(true);
        setApiError("");

        const response = await fetch(
          `${API_BASE_URL}/api/v1/drivers/?session_key=${selectedSession}`
        );

        if (!response.ok) {
          throw new Error(`Drivers API returned ${response.status}`);
        }

        const data = await response.json();
        const driverList = Array.isArray(data)
          ? data.map(normalizeDriver)
          : [];

        setDrivers(driverList);

        setSelectedDriver((current) => {
          if (!current) return null;
          return driverList.find((driver) => driver.number === current.number) || null;
        });
      } catch (error) {
        setDrivers([]);
        setSelectedDriver(null);
        setApiError(`Unable to load drivers. ${error.message}`);
      } finally {
        setLoadingDrivers(false);
      }
    }

    loadDrivers();
  }, [selectedSession]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") setModalDriver(null);
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const selectedRace = useMemo(
    () => races.find((race) => String(race.session_key) === String(selectedSession)),
    [races, selectedSession]
  );

  const teams = useMemo(
    () => [...new Set(drivers.map((driver) => driver.team))].sort(),
    [drivers]
  );

  const countries = useMemo(
    () => [...new Set(drivers.map((driver) => driver.country).filter(Boolean))].sort(),
    [drivers]
  );

  const filteredDrivers = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    const result = drivers.filter((driver) => {
      const matchesSearch =
        !normalizedSearch ||
        driver.name.toLowerCase().includes(normalizedSearch) ||
        driver.acronym.toLowerCase().includes(normalizedSearch) ||
        String(driver.number).includes(normalizedSearch);

      const matchesTeam = teamFilter === "all" || driver.team === teamFilter;
      const matchesCountry = countryFilter === "all" || driver.country === countryFilter;

      return matchesSearch && matchesTeam && matchesCountry;
    });

    return [...result].sort((a, b) => {
      if (sortBy === "alphabet") return a.name.localeCompare(b.name);
      return Number(a.number) - Number(b.number);
    });
  }, [drivers, search, teamFilter, countryFilter, sortBy]);

  const groupedDrivers = useMemo(() => {
    const groups = new Map();

    filteredDrivers.forEach((driver) => {
      if (!groups.has(driver.team)) groups.set(driver.team, []);
      groups.get(driver.team).push(driver);
    });

    return [...groups.entries()];
  }, [filteredDrivers]);

  const uniqueTeams = new Set(drivers.map((driver) => driver.team));

  const totalStintLaps = stints.reduce(
    (total, stint) => total + Math.max(0, Number(stint.laps) || 0),
    0
  );

  const pitStops = Math.max(0, stints.length - 1);
  const lapsRemaining = Number(raceLaps) - totalStintLaps;
  const distanceValid =
    raceLaps !== "" &&
    Number(raceLaps) > 0 &&
    totalStintLaps === Number(raceLaps);

  const strategyValid =
    Boolean(selectedDriver) &&
    distanceValid &&
    stints.length > 0 &&
    stints.every((stint) => Number(stint.laps) > 0 && stint.tyre);

  function chooseDriver(driver) {
    setSelectedDriver(driver);
    setModalDriver(null);
  }

  function changeRace(event) {
    setSelectedSession(event.target.value);
    setModalDriver(null);
  }

  function resetFilters() {
    setSearch("");
    setTeamFilter("all");
    setCountryFilter("all");
    setSortBy("number");
  }

  function updateStint(id, field, value) {
    setStints((current) =>
      current.map((stint) =>
        stint.id === id ? { ...stint, [field]: value } : stint
      )
    );
    setStrategySaved(false);
  }

  function addStint() {
    setStints((current) => [
      ...current,
      createStint(nextStintId, 10, "MEDIUM"),
    ]);
    setNextStintId((current) => current + 1);
    setStrategySaved(false);
  }

  function removeStint(id) {
    setStints((current) =>
      current.length > 1 ? current.filter((stint) => stint.id !== id) : current
    );
    setStrategySaved(false);
  }

  function saveStrategy() {
    if (!strategyValid) return;

    const strategy = {
      name: strategyName,
      sessionKey: selectedSession,
      driverNumber: selectedDriver.number,
      raceLaps: Number(raceLaps),
      stints,
    };

    try {
      localStorage.setItem("f1-strategy-lab-strategy", JSON.stringify(strategy));
      setStrategySaved(true);
    } catch {
      setStrategySaved(false);
    }
  }

  function renderSelectedDriver() {
    return (
      <section className="selected-driver-panel">
        <div className="selected-driver-heading">
          <div>
            <span className="eyebrow">CURRENT SELECTION</span>
            <h2>Selected driver</h2>
          </div>

          {selectedDriver && (
            <button className="text-button" onClick={() => setSelectedDriver(null)}>
              Clear selection
            </button>
          )}
        </div>

        {selectedDriver ? (
          <div className="selected-driver-content">
            <div
              className="selected-driver-color"
              style={{ backgroundColor: selectedDriver.teamColor }}
            />

            <div className="selected-driver-photo">
              {selectedDriver.portrait ? (
                <img src={selectedDriver.portrait} alt={selectedDriver.name} />
              ) : (
                <span>{getInitials(selectedDriver.name)}</span>
              )}
            </div>

            <div className="selected-driver-info">
              <span className="selected-driver-number">#{selectedDriver.number}</span>
              <strong>{selectedDriver.name}</strong>
              <span>{selectedDriver.team}</span>
            </div>

            <span className="selection-status">
              <span className="status-dot" />
              Selected
            </span>
          </div>
        ) : (
          <div className="empty-selection">
            <div className="empty-selection-icon">+</div>
            <div>
              <strong>No driver selected</strong>
              <p>Open Drivers and select a driver to start building a race strategy.</p>
            </div>
            <button
              className="button button-primary"
              onClick={() => setActivePage("Drivers")}
            >
              Choose driver
            </button>
          </div>
        )}
      </section>
    );
  }

  function renderOverview() {
    return (
      <>
        <div className="page-heading">
          <div>
            <span className="eyebrow">RACE MANAGEMENT</span>
            <h1>Overview</h1>
            <p className="page-description">Your race weekend at a glance.</p>
          </div>

          <div className="race-select-wrap">
            <label htmlFor="race-select">ACTIVE SESSION</label>
            <select
              id="race-select"
              value={selectedSession}
              onChange={changeRace}
              disabled={loadingRaces || races.length === 0}
            >
              {races.map((race) => (
                <option key={race.session_key} value={String(race.session_key)}>
                  {race.country_name || race.circuit_short_name} —{" "}
                  {race.session_name || race.session_type}
                </option>
              ))}
            </select>
          </div>
        </div>

        {apiError && <div className="error-banner">{apiError}</div>}

        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">RACE CALENDAR</span>
            <strong>{loadingRaces ? "—" : races.length}</strong>
            <span className="stat-footnote">Available sessions</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">DRIVERS</span>
            <strong>{loadingDrivers ? "—" : drivers.length}</strong>
            <span className="stat-footnote">In selected session</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">TEAMS</span>
            <strong>{loadingDrivers ? "—" : uniqueTeams.size}</strong>
            <span className="stat-footnote">Represented teams</span>
          </div>
          <div className="stat-card">
            <span className="stat-label">SELECTED DRIVER</span>
            <strong className="stat-driver-name">
              {selectedDriver ? selectedDriver.acronym : "—"}
            </strong>
            <span className="stat-footnote">
              {selectedDriver ? selectedDriver.name : "Not selected"}
            </span>
          </div>
        </div>

        <div className="overview-grid">
          <section className="panel race-information">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">SESSION DETAILS</span>
                <h2>Race information</h2>
              </div>
              <span className="panel-index">01</span>
            </div>

            {selectedRace ? (
              <>
                <div className="race-location">
                  <span className="race-country">
                    {selectedRace.country_code || "F1"}
                  </span>
                  <div>
                    <h3>
                      {selectedRace.country_name ||
                        selectedRace.circuit_short_name ||
                        "Selected race"}
                    </h3>
                    <p>{selectedRace.location || "Location unavailable"}</p>
                  </div>
                </div>

                <div className="info-rows">
                  <div>
                    <span>Circuit</span>
                    <strong>{selectedRace.circuit_short_name || "—"}</strong>
                  </div>
                  <div>
                    <span>Session</span>
                    <strong>
                      {selectedRace.session_name || selectedRace.session_type || "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Date</span>
                    <strong>{formatDate(selectedRace.date_start)}</strong>
                  </div>
                  <div>
                    <span>Season</span>
                    <strong>{selectedRace.year || "—"}</strong>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-state">
                {loadingRaces ? "Loading race information..." : "No race selected."}
              </div>
            )}
          </section>

          <section className="panel calendar-panel">
            <div className="panel-heading">
              <div>
                <span className="eyebrow">2026 SEASON</span>
                <h2>Season calendar</h2>
              </div>
              <span className="panel-index">02</span>
            </div>

            <div className="calendar-list">
              {races.slice(0, 6).map((race) => (
                <button
                  className={`calendar-item ${
                    String(race.session_key) === String(selectedSession) ? "active" : ""
                  }`}
                  key={race.session_key}
                  onClick={() => setSelectedSession(String(race.session_key))}
                >
                  <span className="calendar-date">{formatDate(race.date_start)}</span>
                  <span className="calendar-race">
                    <strong>{race.country_name || race.circuit_short_name}</strong>
                    <small>{race.circuit_short_name || "Race weekend"}</small>
                  </span>
                  <span className="calendar-arrow">↗</span>
                </button>
              ))}

              {!loadingRaces && races.length === 0 && (
                <div className="empty-state">No sessions available.</div>
              )}
            </div>
          </section>
        </div>

        <section className="panel lineup-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">SESSION ENTRY LIST</span>
              <h2>Driver lineup</h2>
            </div>
            <button className="text-button" onClick={() => setActivePage("Drivers")}>
              View all drivers ↗
            </button>
          </div>

          {loadingDrivers ? (
            <div className="empty-state">Loading drivers...</div>
          ) : (
            <div className="lineup-grid">
              {drivers.slice(0, 8).map((driver) => (
                <button
                  className={`lineup-driver ${
                    selectedDriver?.number === driver.number ? "chosen" : ""
                  }`}
                  key={driver.id}
                  onClick={() => chooseDriver(driver)}
                >
                  <span
                    className="lineup-team-color"
                    style={{ backgroundColor: driver.teamColor }}
                  />
                  <span className="lineup-number">{driver.number}</span>
                  <span className="lineup-name">{driver.name}</span>
                  {selectedDriver?.number === driver.number && (
                    <span className="lineup-check">✓</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>
      </>
    );
  }

  function renderDriverCard(driver) {
    const isSelected = selectedDriver?.number === driver.number;

    return (
      <button
        className={`driver-card ${isSelected ? "is-selected" : ""}`}
        key={driver.id}
        onClick={() => setModalDriver(driver)}
      >
        <div
          className="driver-card-accent"
          style={{ backgroundColor: driver.teamColor }}
        />

        <div className="driver-card-top">
          <span className="driver-card-number">{driver.number}</span>
          <span className="driver-card-acronym">{driver.acronym}</span>
          {isSelected && <span className="driver-selected-tag">SELECTED</span>}
        </div>

        <div className="driver-card-main">
          <div className="driver-card-photo">
            {driver.portrait ? (
              <img src={driver.portrait} alt={driver.name} />
            ) : (
              <span>{getInitials(driver.name)}</span>
            )}
          </div>
          <div className="driver-card-details">
            <strong>{driver.name}</strong>
            <span>{driver.team}</span>
          </div>
          <span className="driver-card-arrow">↗</span>
        </div>

        <div className="driver-card-bottom">
          <span className="team-dot" style={{ backgroundColor: driver.teamColor }} />
          <span>{driver.country || "Country unavailable"}</span>
          <span className="view-dossier">VIEW DOSSIER</span>
        </div>
      </button>
    );
  }

  function renderDrivers() {
    return (
      <>
        <div className="page-heading">
          <div>
            <span className="eyebrow">2026 SEASON / ENTRY LIST</span>
            <h1>Drivers</h1>
            <p className="page-description">
              Browse the grid and choose a driver for your race strategy.
            </p>
          </div>
          <div className="drivers-count">
            <strong>{drivers.length}</strong>
            <span>DRIVERS IN SESSION</span>
          </div>
        </div>

        {apiError && <div className="error-banner">{apiError}</div>}
        {renderSelectedDriver()}

        <div className="driver-toolbar">
          <div className="search-field">
            <span className="search-icon">⌕</span>
            <input
              type="search"
              placeholder="Search driver, acronym or number..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            aria-label="Filter by team"
            value={teamFilter}
            onChange={(event) => setTeamFilter(event.target.value)}
          >
            <option value="all">All teams</option>
            {teams.map((team) => (
              <option value={team} key={team}>{team}</option>
            ))}
          </select>

          <select
            aria-label="Filter by country"
            value={countryFilter}
            onChange={(event) => setCountryFilter(event.target.value)}
          >
            <option value="all">All countries</option>
            {countries.map((country) => (
              <option value={country} key={country}>{country}</option>
            ))}
          </select>

          <select
            aria-label="Sort drivers"
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value)}
          >
            <option value="number">Driver number</option>
            <option value="alphabet">Alphabetical</option>
          </select>
        </div>

        {loadingDrivers ? (
          <div className="panel empty-state">Loading driver data...</div>
        ) : filteredDrivers.length > 0 ? (
          <div className="team-groups">
            {groupedDrivers.map(([team, teamDrivers]) => (
              <section className="team-section" key={team}>
                <div className="team-section-heading">
                  <div className="team-section-title">
                    <span
                      className="team-section-color"
                      style={{ backgroundColor: teamDrivers[0].teamColor }}
                    />
                    <h2>{team}</h2>
                  </div>
                  <span className="team-driver-count">
                    {teamDrivers.length} {teamDrivers.length === 1 ? "DRIVER" : "DRIVERS"}
                  </span>
                </div>
                <div className="drivers-grid">{teamDrivers.map(renderDriverCard)}</div>
              </section>
            ))}
          </div>
        ) : (
          <div className="panel empty-state">
            No drivers match your filters.
            <button className="text-button" onClick={resetFilters}>Reset filters</button>
          </div>
        )}

        <div className="drivers-footer">
          Showing {filteredDrivers.length} of {drivers.length} drivers
        </div>
      </>
    );
  }

  function renderStrategy() {
    return (
      <>
        <div className="page-heading">
          <div>
            <span className="eyebrow">PIT WALL / RACE PLANNING</span>
            <h1>Strategy</h1>
            <p className="page-description">
              Build and review a tyre strategy for the selected driver.
            </p>
          </div>
          <span className="strategy-mode-label">
            <span className="status-dot" />
            MANUAL BUILDER
          </span>
        </div>

        <section className="strategy-context panel">
          <div className="strategy-context-item">
            <span className="eyebrow">ACTIVE GRAND PRIX</span>
            <strong>
              {selectedRace
                ? selectedRace.country_name || selectedRace.circuit_short_name
                : "No race selected"}
            </strong>
            <small>
              {selectedRace
                ? `${selectedRace.circuit_short_name || "Circuit"} · ${formatDate(selectedRace.date_start)}`
                : "Choose a session in Overview"}
            </small>
          </div>
          <div className="strategy-context-divider" />
          <div className="strategy-context-item">
            <span className="eyebrow">SELECTED DRIVER</span>
            <strong>{selectedDriver ? selectedDriver.name : "No driver selected"}</strong>
            <small>{selectedDriver ? selectedDriver.team : "Choose a driver in Drivers"}</small>
          </div>
          {selectedDriver && (
            <div className="strategy-driver-number">#{selectedDriver.number}</div>
          )}
        </section>

        {!selectedDriver && (
          <div className="error-banner strategy-warning">
            Select a driver before building a strategy.
            <button className="text-button" onClick={() => setActivePage("Drivers")}>
              Go to Drivers ↗
            </button>
          </div>
        )}

        <div className="strategy-layout">
          <div className="strategy-main-column">
            <section className="panel strategy-editor">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">CONFIGURATION</span>
                  <h2>Strategy setup</h2>
                </div>
                <span className="panel-index">01</span>
              </div>

              <div className="strategy-form-grid">
                <label className="strategy-field strategy-name-field">
                  <span>STRATEGY NAME</span>
                  <input
                    value={strategyName}
                    onChange={(event) => {
                      setStrategyName(event.target.value);
                      setStrategySaved(false);
                    }}
                    placeholder="Enter strategy name"
                  />
                </label>

                <label className="strategy-field">
                  <span>RACE DISTANCE (LAPS)</span>
                  <input
                    type="number"
                    min="1"
                    max="200"
                    value={raceLaps}
                    onChange={(event) => {
                      setRaceLaps(event.target.value);
                      setStrategySaved(false);
                    }}
                    placeholder="Enter race laps"
                  />
                </label>
              </div>

              <div className="strategy-section-heading">
                <div>
                  <span className="eyebrow">STINT CONFIGURATION</span>
                  <h3>Race stints</h3>
                </div>
                <span className="stint-count">{stints.length} {stints.length === 1 ? "STINT" : "STINTS"}</span>
              </div>

              <div className="stint-list">
                {stints.map((stint, index) => {
                  const tyre = TYRES.find((item) => item.id === stint.tyre);
                  const startLap =
                    stints.slice(0, index).reduce(
                      (sum, item) => sum + (Number(item.laps) || 0),
                      0
                    ) + 1;
                  const endLap = startLap + (Number(stint.laps) || 0) - 1;

                  return (
                    <div className="stint-card" key={stint.id}>
                      <div className="stint-card-top">
                        <div className="stint-number">
                          <span>STINT</span>
                          <strong>0{index + 1}</strong>
                        </div>
                        <div className="stint-lap-range">
                          {Number(stint.laps) > 0
                            ? `LAP ${startLap} – ${endLap}`
                            : "LAPS NOT SET"}
                        </div>
                        {stints.length > 1 && (
                          <button
                            className="stint-remove"
                            onClick={() => removeStint(stint.id)}
                            aria-label={`Remove stint ${index + 1}`}
                          >
                            ×
                          </button>
                        )}
                      </div>

                      <div className="stint-controls">
                        <label className="strategy-field stint-laps-field">
                          <span>STINT LENGTH</span>
                          <div className="laps-input-wrap">
                            <input
                              type="number"
                              min="1"
                              max="200"
                              value={stint.laps}
                              onChange={(event) =>
                                updateStint(
                                  stint.id,
                                  "laps",
                                  event.target.value === "" ? "" : Math.max(0, Number(event.target.value))
                                )
                              }
                            />
                            <span>laps</span>
                          </div>
                        </label>

                        <label className="strategy-field stint-tyre-field">
                          <span>TYRE COMPOUND</span>
                          <select
                            value={stint.tyre}
                            onChange={(event) =>
                              updateStint(stint.id, "tyre", event.target.value)
                            }
                          >
                            {TYRES.map((item) => (
                              <option key={item.id} value={item.id}>{item.label}</option>
                            ))}
                          </select>
                        </label>

                        <div className="stint-tyre-preview">
                          <span
                            className="tyre-indicator"
                            style={{ backgroundColor: tyre?.color }}
                          />
                          <div>
                            <strong>{tyre?.label}</strong>
                            <small>{tyre?.description}</small>
                          </div>
                        </div>
                      </div>

                      {index < stints.length - 1 && (
                        <div className="stint-pit-marker">
                          <span className="pit-marker-line" />
                          <span className="pit-marker-icon">P</span>
                          <span className="pit-marker-label">PIT STOP {index + 1}</span>
                          <span className="pit-marker-line" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button className="add-stint-button" onClick={addStint}>
                <span>+</span>
                Add another stint
              </button>
            </section>

            <section className="panel strategy-timeline-panel">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">RACE PLAN</span>
                  <h2>Stint timeline</h2>
                </div>
                <span className="panel-index">02</span>
              </div>

              {Number(raceLaps) > 0 ? (
                <div className="timeline-track">
                  {stints.map((stint, index) => {
                    const tyre = TYRES.find((item) => item.id === stint.tyre);
                    const width = Math.max(
                      0,
                      (Number(stint.laps) || 0) / Number(raceLaps) * 100
                    );

                    return (
                      <div
                        className="timeline-segment"
                        key={stint.id}
                        style={{
                          width: `${width}%`,
                          backgroundColor: tyre?.color || "#929da7",
                        }}
                        title={`Stint ${index + 1}: ${stint.laps} laps on ${tyre?.label}`}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="timeline-empty">
                  Enter the race distance to preview the stint timeline.
                </div>
              )}

              <div className="timeline-legend">
                {stints.map((stint, index) => {
                  const tyre = TYRES.find((item) => item.id === stint.tyre);
                  return (
                    <div className="timeline-legend-item" key={stint.id}>
                      <span style={{ backgroundColor: tyre?.color }} />
                      <strong>Stint {index + 1}</strong>
                      <small>{stint.laps || 0} laps · {tyre?.label}</small>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <aside className="strategy-side-column">
            <section className="panel strategy-summary">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">LIVE OVERVIEW</span>
                  <h2>Strategy summary</h2>
                </div>
              </div>

              <div className="strategy-metric">
                <span>TOTAL RACE LAPS</span>
                <strong>{raceLaps || "—"}</strong>
              </div>
              <div className="strategy-metric">
                <span>PLANNED LAPS</span>
                <strong>{totalStintLaps}</strong>
              </div>
              <div className="strategy-metric">
                <span>PIT STOPS</span>
                <strong>{pitStops}</strong>
              </div>
              <div className="strategy-metric">
                <span>TYRE CHANGES</span>
                <strong>{stints.length}</strong>
              </div>

              <div className="strategy-distance">
                <div className="strategy-distance-heading">
                  <span>DISTANCE COVERED</span>
                  <strong>
                    {Number(raceLaps) > 0
                      ? `${Math.min(100, totalStintLaps / Number(raceLaps) * 100).toFixed(0)}%`
                      : "—"}
                  </strong>
                </div>
                <div className="strategy-progress">
                  <span
                    style={{
                      width: Number(raceLaps) > 0
                        ? `${Math.min(100, totalStintLaps / Number(raceLaps) * 100)}%`
                        : "0%",
                    }}
                  />
                </div>
                {raceLaps !== "" && (
                  <small>
                    {lapsRemaining > 0
                      ? `${lapsRemaining} laps remaining`
                      : lapsRemaining < 0
                        ? `${Math.abs(lapsRemaining)} laps over the race distance`
                        : "Full distance covered"}
                  </small>
                )}
              </div>

              <div className={`strategy-validation ${strategyValid ? "valid" : "invalid"}`}>
                <span className="status-dot" />
                <div>
                  <strong>{strategyValid ? "Strategy ready" : "Strategy incomplete"}</strong>
                  <small>
                    {strategyValid
                      ? "All configuration checks passed."
                      : !selectedDriver
                        ? "Select a driver to continue."
                        : !raceLaps || Number(raceLaps) <= 0
                          ? "Enter the race distance."
                          : totalStintLaps !== Number(raceLaps)
                            ? "Make the stint laps equal the race distance."
                            : "Check each stint configuration."}
                  </small>
                </div>
              </div>

              <button
                className="button button-primary strategy-save-button"
                disabled={!strategyValid || !strategyName.trim()}
                onClick={saveStrategy}
              >
                {strategySaved ? "✓ Strategy saved locally" : "Save strategy"}
              </button>

              <p className="strategy-save-note">
                Saved in this browser only. Simulation is not connected yet.
              </p>
            </section>

            <section className="panel strategy-rules">
              <span className="eyebrow">PLANNING NOTES</span>
              <h3>Before saving</h3>
              <ul>
                <li>Set the full race distance.</li>
                <li>Make sure stint lengths add up to the race distance.</li>
                <li>Each stint represents one tyre set.</li>
                <li>A pit stop is counted between consecutive stints.</li>
              </ul>
            </section>
          </aside>
        </div>
      </>
    );
  }

  function renderAnalytics() {
    return (
      <div className="coming-soon panel">
        <span className="eyebrow">PIT WALL / ANALYSIS</span>
        <h1>Analytics</h1>
        <p>
          Race analysis will be built after the telemetry and simulation
          services are available in the backend.
        </p>
        <div className="coming-selected-driver">
          Current data source: <strong>Telemetry API not implemented yet</strong>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">F1</div>
          <div className="brand-copy">
            <strong>STRATEGY LAB</strong>
            <span>RACE OPERATIONS</span>
          </div>
        </div>

        <div className="sidebar-label">WORKSPACE</div>

        <nav className="main-nav">
          {["Overview", "Drivers", "Strategy", "Analytics"].map((page, index) => (
            <button
              key={page}
              className={`nav-item ${activePage === page ? "active" : ""}`}
              onClick={() => setActivePage(page)}
            >
              <span className="nav-number">0{index + 1}</span>
              <span>{page}</span>
              {activePage === page && <span className="nav-active-mark" />}
              {page === "Analytics" && <span className="nav-soon">PENDING</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="system-status">
            <span className="status-dot" />
            <div>
              <strong>API CONNECTION</strong>
              <small>{apiError ? "Connection issue" : "Backend configured"}</small>
            </div>
          </div>
          <div className="sidebar-version">F1 STRATEGY LAB · 0.1.0</div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>PIT WALL</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{activePage.toUpperCase()}</strong>
          </div>
          <div className="topbar-right">
            <span className="season-label">2026 SEASON</span>
            <span className="topbar-indicator" />
          </div>
        </header>

        <div className="page-content">
          {activePage === "Overview" && renderOverview()}
          {activePage === "Drivers" && renderDrivers()}
          {activePage === "Strategy" && renderStrategy()}
          {activePage === "Analytics" && renderAnalytics()}
        </div>
      </main>

      {modalDriver && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setModalDriver(null);
          }}
        >
          <section
            className="driver-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="driver-modal-title"
          >
            <button
              className="modal-close"
              onClick={() => setModalDriver(null)}
              aria-label="Close dossier"
            >
              ×
            </button>

            <div
              className="modal-team-stripe"
              style={{ backgroundColor: modalDriver.teamColor }}
            />

            <div className="modal-content">
              <span className="eyebrow">DRIVER DOSSIER</span>

              <div className="modal-driver-main">
                <div className="modal-driver-photo">
                  {modalDriver.portrait ? (
                    <img src={modalDriver.portrait} alt={modalDriver.name} />
                  ) : (
                    <span>{getInitials(modalDriver.name)}</span>
                  )}
                </div>
                <div className="modal-driver-heading">
                  <span className="modal-driver-number">{modalDriver.number}</span>
                  <h2 id="driver-modal-title">{modalDriver.name}</h2>
                  <p>{modalDriver.team}</p>
                </div>
              </div>

              <div className="modal-data-grid">
                <div>
                  <span>ABBREVIATION</span>
                  <strong>{modalDriver.acronym}</strong>
                </div>
                <div>
                  <span>DRIVER NUMBER</span>
                  <strong>#{modalDriver.number}</strong>
                </div>
                <div>
                  <span>COUNTRY CODE</span>
                  <strong>{modalDriver.country || "—"}</strong>
                </div>
                <div>
                  <span>SESSION KEY</span>
                  <strong>{modalDriver.sessionKey || "—"}</strong>
                </div>
              </div>

              <button
                className={`button button-primary modal-select-button ${
                  selectedDriver?.number === modalDriver.number ? "button-selected" : ""
                }`}
                onClick={() => chooseDriver(modalDriver)}
              >
                {selectedDriver?.number === modalDriver.number
                  ? "✓ Selected driver"
                  : "Select this driver"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;
