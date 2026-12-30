"use client";

import { useCallback, useState } from "react";
import ModuleShell from "./ModuleShell";
import { useSaveFile } from "@/context/SaveFileContext";
import { GHOST_BTN, goldHover } from "@/lib/styles";
import {
  formatDecimalString,
  hasActiveResearch,
  hasActiveConstruction,
  getActiveMovieStages,
  MOVIE_STAGE_LABELS,
  type Movie,
} from "@/lib/save-file";

function ActionCard({
  title,
  description,
  available,
  buttonLabel,
  onAction,
  color,
}: {
  title: string;
  description: string;
  available: boolean;
  buttonLabel: string;
  onAction: () => void;
  color: string;
}) {
  return (
    <div
      style={{
        padding: "20px",
        border: `1px solid ${available ? color + "55" : "var(--color-border-subtle)"}`,
        background: available ? color + "08" : "transparent",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
        transition: "all 0.15s ease",
      }}
    >
      <div>
        <p
          style={{
            fontFamily: "var(--font-serif)",
            fontSize: "15px",
            fontWeight: 600,
            color: available ? "var(--color-text-primary)" : "var(--color-text-muted)",
            marginBottom: "4px",
          }}
        >
          {title}
        </p>
        <p
          style={{
            fontFamily: "var(--font-ui)",
            fontSize: "11px",
            color: "var(--color-text-secondary)",
            lineHeight: 1.5,
          }}
        >
          {description}
        </p>
      </div>
      <button
        onClick={onAction}
        disabled={!available}
        style={{
          alignSelf: "flex-start",
          fontFamily: "var(--font-ui)",
          fontSize: "11px",
          fontWeight: 600,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: available ? color : "var(--color-text-muted)",
          background: "transparent",
          border: `1px solid ${available ? color + "66" : "var(--color-border)"}`,
          padding: "6px 16px",
          cursor: available ? "pointer" : "not-allowed",
          transition: "all 0.15s ease",
          whiteSpace: "nowrap",
        }}
        onMouseEnter={(e) => {
          if (available) {
            e.currentTarget.style.background = color + "18";
            e.currentTarget.style.borderColor = color;
          }
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.borderColor = available ? color + "66" : "var(--color-border)";
        }}
      >
        {buttonLabel}
      </button>
      {!available && (
        <p
          style={{
            fontFamily: "var(--font-ui)",
            fontSize: "10px",
            color: "var(--color-text-muted)",
            letterSpacing: "0.04em",
          }}
        >
          No active {title.toLowerCase()} detected
        </p>
      )}
    </div>
  );
}

export default function ResearchSpeedupModule() {
  const { isLoaded, saveData, updateStateJson } = useSaveFile();

  const stateJson = saveData?.stateJson;
  const speedup = stateJson ? parseFloat(stateJson.overallPerkResearchSpeedup) || 0 : 0;
  const activeResearch = stateJson ? hasActiveResearch(stateJson) : false;
  const activeConstruction = stateJson ? hasActiveConstruction(stateJson) : false;
  const activeMovies = stateJson ? getActiveMovieStages(stateJson) : [];
  const [stageDaysRemaining, setStageDaysRemaining] = useState(7);

  const setSpeedup = useCallback(
    (value: number) => {
      updateStateJson((s) => {
        s.overallPerkResearchSpeedup = formatDecimalString(value);
      });
    },
    [updateStateJson]
  );

  // Movie stage controls. The game ticks daysSpent each work day and
  // completes the stage once it reaches plannedDuration (assumed from save
  // structure; progress mirrors daysSpent / plannedDuration in all saves
  // examined). "Finish" sets daysSpent = plannedDuration so the next day
  // tick completes the stage; "trim" lowers plannedDuration to
  // daysSpent + N and recomputes progress to stay consistent.
  const applyToMovieStage = useCallback(
    (movieId: number, mode: "finish" | "trim", remaining: number) => {
      updateStateJson((s) => {
        const movies = (s.movies ?? []) as Movie[];
        for (const m of movies) {
          if (m.id !== movieId) continue;
          const pd = m.currentStageProcessData;
          if (
            !pd ||
            pd.status !== 2 ||
            typeof pd.plannedDuration !== "number" ||
            typeof pd.daysSpent !== "number"
          ) {
            continue;
          }
          if (mode === "finish") {
            pd.daysSpent = pd.plannedDuration;
            pd.progress = "1.000";
          } else {
            const target = pd.daysSpent + remaining;
            if (pd.plannedDuration > target) {
              pd.plannedDuration = target;
              pd.progress = formatDecimalString(pd.daysSpent / target);
            }
          }
        }
      });
    },
    [updateStateJson]
  );

  const applyToAllMovieStages = useCallback(
    (mode: "finish" | "trim") => {
      updateStateJson((s) => {
        const movies = (s.movies ?? []) as Movie[];
        for (const m of movies) {
          const pd = m.currentStageProcessData;
          if (
            !pd ||
            pd.status !== 2 ||
            typeof pd.plannedDuration !== "number" ||
            typeof pd.daysSpent !== "number"
          ) {
            continue;
          }
          if (mode === "finish") {
            pd.daysSpent = pd.plannedDuration;
            pd.progress = "1.000";
          } else {
            const target = pd.daysSpent + stageDaysRemaining;
            if (pd.plannedDuration > target) {
              pd.plannedDuration = target;
              pd.progress = formatDecimalString(pd.daysSpent / target);
            }
          }
        }
      });
    },
    [updateStateJson, stageDaysRemaining]
  );

  const completeResearch = useCallback(() => {
    updateStateJson((s) => {
      // Zero out remaining-time fields in all active research process objects
      const processFields = [
        "tagResearchProcessesData",
        "techProcessesData",
        "trashTagResearchProcessesData",
        "trashRecipeResearchProcessesData",
        "partyProcessesData",
      ] as const;

      for (const field of processFields) {
        const procs = s[field] as Record<string, Record<string, unknown>>;
        for (const key of Object.keys(procs)) {
          const proc = procs[key];
          if (proc && typeof proc === "object") {
            // Zero any duration/remaining time fields
            for (const k of Object.keys(proc)) {
              if (
                k.toLowerCase().includes("duration") ||
                k.toLowerCase().includes("remaining") ||
                k.toLowerCase().includes("time") ||
                k.toLowerCase().includes("progress") && typeof proc[k] === "number"
              ) {
                if (typeof proc[k] === "number") proc[k] = 0;
              }
            }
          }
        }
      }
    });
  }, [updateStateJson]);

  const completeConstruction = useCallback(() => {
    updateStateJson((s) => {
      for (const b of s.buildings) {
        if (b.state === 1) {
          b.state = 2;
          b.constructionDuration = 0;
          b.constructionQuality = "1.000";
        }
      }
    });
  }, [updateStateJson]);

  return (
    <ModuleShell
      title="Research, Construction & Movie Stages"
      subtitle="Speed up research, complete construction, and fast-forward movie production stages"
    >
      {!isLoaded ? (
        <p style={{ fontFamily: "var(--font-ui)", fontSize: "12px", color: "var(--color-text-muted)" }}>
          Upload a save file to manage research and construction.
        </p>
      ) : (
        <>
          {/* Research speedup slider */}
          <div
            style={{
              padding: "20px",
              border: "1px solid var(--color-border-subtle)",
              marginBottom: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                marginBottom: "16px",
              }}
            >
              <div>
                <p
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "15px",
                    fontWeight: 600,
                    color: "var(--color-text-primary)",
                    marginBottom: "4px",
                  }}
                >
                  Research Speedup
                </p>
                <p
                  style={{
                    fontFamily: "var(--font-ui)",
                    fontSize: "11px",
                    color: "var(--color-text-secondary)",
                    lineHeight: 1.5,
                  }}
                >
                  Globally multiplies research speed.
                </p>
              </div>
              <span
                style={{
                  fontFamily: "var(--font-serif)",
                  fontSize: "20px",
                  fontWeight: 600,
                  color: "var(--color-gold)",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {speedup.toFixed(3)}
              </span>
            </div>

            {/* Track */}
            <div style={{ position: "relative", marginBottom: "10px" }}>
              <div
                style={{
                  height: "6px",
                  background: "var(--color-bg-raised)",
                  position: "relative",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    top: 0,
                    height: "100%",
                    width: `${Math.min(speedup / 5, 1) * 100}%`,
                    background: "var(--color-gold)",
                    transition: "width 0.3s ease",
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.001}
                value={Math.min(speedup, 5)}
                onChange={(e) => setSpeedup(parseFloat(e.target.value))}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  cursor: "pointer",
                  margin: 0,
                }}
              />
            </div>

            {/* Presets */}
            <div style={{ display: "flex", gap: "6px" }}>
              {[0, 1, 2, 3, 5].map((v) => (
                <button
                  key={v}
                  onClick={() => setSpeedup(v)}
                  style={GHOST_BTN}
                  onMouseEnter={(e) => goldHover(e, true)}
                  onMouseLeave={(e) => goldHover(e, false)}
                >
                  ×{v}
                </button>
              ))}
            </div>
          </div>

          {/* Action cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <ActionCard
              title="Complete Research"
              description="Instantly finishes all active tag, technology, recipe, and party research processes."
              available={activeResearch}
              buttonLabel="Complete Now"
              onAction={completeResearch}
              color="var(--color-success)"
            />
            <ActionCard
              title="Complete Construction"
              description="Sets all buildings currently under construction to built with 100% quality."
              available={activeConstruction}
              buttonLabel="Complete Now"
              onAction={completeConstruction}
              color="var(--color-gold)"
            />
          </div>
          {/* Movie stage progress */}
          <div
            style={{
              padding: "20px",
              border: "1px solid var(--color-border-subtle)",
              marginTop: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "12px",
                flexWrap: "wrap",
                marginBottom: "16px",
              }}
            >
              <div>
                <p
                  style={{
                    fontFamily: "var(--font-serif)",
                    fontSize: "15px",
                    fontWeight: 600,
                    color: "var(--color-text-primary)",
                    marginBottom: "4px",
                  }}
                >
                  Movie Stage Progress
                </p>
                <p
                  style={{
                    fontFamily: "var(--font-ui)",
                    fontSize: "11px",
                    color: "var(--color-text-secondary)",
                    lineHeight: 1.5,
                    maxWidth: "420px",
                  }}
                >
                  Pre-production, production and post-production timers stored
                  in the save. A stage appears here once it has started
                  in-game. Finish jumps a stage to its end; trim shortens the
                  remaining time.
                </p>
              </div>
              {activeMovies.length > 0 && (
                <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                  <button
                    onClick={() => applyToAllMovieStages("finish")}
                    style={GHOST_BTN}
                    onMouseEnter={(e) => goldHover(e, true)}
                    onMouseLeave={(e) => goldHover(e, false)}
                  >
                    Finish All
                  </button>
                  <button
                    onClick={() => applyToAllMovieStages("trim")}
                    style={GHOST_BTN}
                    onMouseEnter={(e) => goldHover(e, true)}
                    onMouseLeave={(e) => goldHover(e, false)}
                  >
                    Trim All to {stageDaysRemaining}d
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={stageDaysRemaining}
                    onChange={(e) =>
                      setStageDaysRemaining(
                        Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1))
                      )
                    }
                    style={{
                      width: "56px",
                      fontFamily: "var(--font-ui)",
                      fontSize: "11px",
                      color: "var(--color-text-primary)",
                      background: "var(--color-bg-raised)",
                      border: "1px solid var(--color-border)",
                      padding: "5px 6px",
                    }}
                  />
                </div>
              )}
            </div>

            {activeMovies.length === 0 ? (
              <p
                style={{
                  fontFamily: "var(--font-ui)",
                  fontSize: "10px",
                  color: "var(--color-text-muted)",
                  letterSpacing: "0.04em",
                }}
              >
                No movie stages currently running
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {activeMovies.map((m) => {
                  const pd = m.currentStageProcessData!;
                  const remaining = Math.max(0, pd.plannedDuration - pd.daysSpent);
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        flexWrap: "wrap",
                        padding: "10px 12px",
                        border: "1px solid var(--color-border-subtle)",
                      }}
                    >
                      <div>
                        <p
                          style={{
                            fontFamily: "var(--font-serif)",
                            fontSize: "13px",
                            fontWeight: 600,
                            color: "var(--color-text-primary)",
                          }}
                        >
                          {m.name || `Untitled (id ${m.id})`}
                        </p>
                        <p
                          style={{
                            fontFamily: "var(--font-ui)",
                            fontSize: "11px",
                            color: "var(--color-text-secondary)",
                          }}
                        >
                          {MOVIE_STAGE_LABELS[m.currentStage] ?? `Stage ${m.currentStage}`}
                          {" \u00b7 "}day {pd.daysSpent} of {pd.plannedDuration}
                          {" \u00b7 "}{remaining} remaining
                        </p>
                      </div>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          onClick={() => applyToMovieStage(m.id, "trim", stageDaysRemaining)}
                          style={GHOST_BTN}
                          onMouseEnter={(e) => goldHover(e, true)}
                          onMouseLeave={(e) => goldHover(e, false)}
                        >
                          {stageDaysRemaining} Days Left
                        </button>
                        <button
                          onClick={() => applyToMovieStage(m.id, "finish", 0)}
                          style={GHOST_BTN}
                          onMouseEnter={(e) => goldHover(e, true)}
                          onMouseLeave={(e) => goldHover(e, false)}
                        >
                          Finish
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </ModuleShell>
  );
}
