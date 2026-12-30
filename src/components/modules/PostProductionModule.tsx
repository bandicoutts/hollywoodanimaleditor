"use client";

import ModuleShell, { EmptyState } from "./ModuleShell";
import { useSaveFile } from "@/context/SaveFileContext";
import type { StateJson } from "@/lib/save-file";

// ── Static data ────────────────────────────────────────────────────────────────
// Quality ids, ranks and availableOnStart flags are taken verbatim from the
// game's Qualities.json (v0.8.74EA). Gate logic is transcribed from the game's
// own compiled code (StudioManager.GetAvailableQualityByTypeForPostProd,
// GetAvailablePrintDevs and PolicyManager.IsTrashPostprodQualityEnabled,
// disassembled from Assembly-CSharp.dll):
//   - availableOnStart outsource options are always listed;
//   - in-house STUDIO/STUDIO_IMPROVED need the category building active, and
//     the *_INHOUSE_* perk for the improved tier;
//   - the rank-3 outsourcers (HesPro montage, Auditorium orchestra, Panorama
//     sound) are gated on milestone POLICY_MAJOR_2 (finished && !locked);
//   - TRASH_* options are gated on milestone POLICY_TRASH_1 (finished && !
//     locked), regardless of the chosen studio policy;
//   - in-house printing needs the PRINT building, with PRINT_INHOUSE_QLT_2
//     unlocking SUPER_IN and PRINT_INHOUSE_QLT_1 unlocking IMPROVED_IN;
//   - focus group options filter only on availableOnStart (all six are true),
//     with no building, perk or milestone gate;
//   - montage IRVINE and printing IMPROVED_OUT are dead config entries: their
//     availableOnStart is false, the game has no setter for that flag, and no
//     code path references them, so they are never offered.

type Gate =
  | { kind: "onStart" }
  | { kind: "inHouse"; building: string; perk: string; improved: boolean }
  | { kind: "major2" }
  | { kind: "trash" }
  | { kind: "printIn"; tier: "SUPER_IN" | "IMPROVED_IN" | "STANDARD_IN" }
  | { kind: "never" };

interface QualityDef {
  id: string;
  label: string;
  rank: number;
  gate: Gate;
}

interface CategoryDef {
  id: string;
  title: string;
  description: string;
  qualities: QualityDef[];
}

const CATEGORIES: CategoryDef[] = [
  {
    id: "MONTAGE",
    title: "Montage",
    description: "Picture editing / post-production of the cut",
    qualities: [
      { id: "NOVAK", label: "Novak", rank: 0, gate: { kind: "onStart" } },
      { id: "WEBB", label: "Webb", rank: 1, gate: { kind: "onStart" } },
      { id: "IRVINE", label: "Irvine", rank: 0, gate: { kind: "never" } },
      { id: "HESPRO", label: "HesPro", rank: 3, gate: { kind: "major2" } },
      { id: "STUDIO", label: "In-house Studio", rank: 1, gate: { kind: "inHouse", building: "LAB", perk: "LAB_INHOUSE_IMPROVED", improved: false } },
      { id: "STUDIO_IMPROVED", label: "In-house Studio (Improved)", rank: 2, gate: { kind: "inHouse", building: "LAB", perk: "LAB_INHOUSE_IMPROVED", improved: true } },
      { id: "TRASH_MONTAGE", label: "Trash Montage", rank: 1, gate: { kind: "trash" } },
    ],
  },
  {
    id: "MUSIC",
    title: "Music",
    description: "Score recording and orchestral sessions",
    qualities: [
      { id: "C_B", label: "C.B.", rank: 0, gate: { kind: "onStart" } },
      { id: "HCH", label: "HCH", rank: 1, gate: { kind: "onStart" } },
      { id: "AUDITORIUM", label: "Auditorium (Orchestra)", rank: 3, gate: { kind: "major2" } },
      { id: "STUDIO", label: "In-house Studio", rank: 1, gate: { kind: "inHouse", building: "CONCERT", perk: "CONCERT_INHOUSE_MPROVED", improved: false } },
      { id: "STUDIO_IMPROVED", label: "In-house Studio (Improved)", rank: 2, gate: { kind: "inHouse", building: "CONCERT", perk: "CONCERT_INHOUSE_MPROVED", improved: true } },
      { id: "TRASH_MUSIC", label: "Trash Music", rank: 1, gate: { kind: "trash" } },
    ],
  },
  {
    id: "OTHER_SOUND",
    title: "Other Sound",
    description: "Dialogue, foley and sound effects",
    qualities: [
      { id: "VENUS", label: "Venus", rank: 0, gate: { kind: "onStart" } },
      { id: "MAGICIANS", label: "Magicians", rank: 1, gate: { kind: "onStart" } },
      { id: "PANORAMA", label: "Panorama", rank: 3, gate: { kind: "major2" } },
      { id: "STUDIO", label: "In-house Studio", rank: 1, gate: { kind: "inHouse", building: "SOUND", perk: "SOUND_INHOUSE_IMPROVED", improved: false } },
      { id: "STUDIO_IMPROVED", label: "In-house Studio (Improved)", rank: 2, gate: { kind: "inHouse", building: "SOUND", perk: "SOUND_INHOUSE_IMPROVED", improved: true } },
      { id: "TRASH_OTHER_SOUND", label: "Trash Sound", rank: 1, gate: { kind: "trash" } },
    ],
  },
  {
    id: "FILM_COPIES",
    title: "Film Copies",
    description: "Printing release prints",
    qualities: [
      { id: "IRVINE", label: "Irvine", rank: 0, gate: { kind: "onStart" } },
      { id: "HESPRO", label: "HesPro", rank: 2, gate: { kind: "onStart" } },
      { id: "IMPROVED_OUT", label: "Improved (outsource)", rank: 1, gate: { kind: "never" } },
      { id: "SUPER_IN", label: "In-house Super", rank: 0, gate: { kind: "printIn", tier: "SUPER_IN" } },
      { id: "IMPROVED_IN", label: "In-house Improved", rank: 1, gate: { kind: "printIn", tier: "IMPROVED_IN" } },
      { id: "STANDARD_IN", label: "In-house Standard", rank: 2, gate: { kind: "printIn", tier: "STANDARD_IN" } },
    ],
  },
  {
    id: "FOCUS_GROUP",
    title: "Focus Group",
    description: "Test screenings; no extra gates, every option is available from the start",
    qualities: [
      { id: "C_OUT", label: "C (outsource)", rank: 0, gate: { kind: "onStart" } },
      { id: "B_OUT", label: "B (outsource)", rank: 1, gate: { kind: "onStart" } },
      { id: "A_OUT", label: "A (outsource)", rank: 2, gate: { kind: "onStart" } },
      { id: "C_IN", label: "C (in-house)", rank: 0, gate: { kind: "onStart" } },
      { id: "B_IN", label: "B (in-house)", rank: 1, gate: { kind: "onStart" } },
      { id: "A_IN", label: "A (in-house)", rank: 2, gate: { kind: "onStart" } },
    ],
  },
];

// ── Gate evaluation ────────────────────────────────────────────────────────────

type Status = "available" | "locked" | "never";

interface GateResult {
  status: Status;
  reason: string;
}

function isBuildingActive(stateJson: StateJson, configId: string): boolean {
  return (stateJson.buildings ?? []).some(
    (b) => b.configId === configId && b.state === 2
  );
}

function hasPerk(stateJson: StateJson, perkId: string): boolean {
  return (stateJson.openedPerks ?? []).includes(perkId);
}

function isMilestoneDone(stateJson: StateJson, id: string): boolean {
  const m = (stateJson.milestones ?? {})[id] as
    | { finished?: boolean; locked?: boolean }
    | undefined;
  return !!m && !!m.finished && !m.locked;
}

function isTrashPolicy(stateJson: StateJson): boolean {
  // Verified: PolicyManager.IsTrashPostprodQualityEnabled is exactly
  // IsMilestoneDone("POLICY_TRASH_1"); the chosen policy id is not consulted.
  return isMilestoneDone(stateJson, "POLICY_TRASH_1");
}

function evaluateGate(stateJson: StateJson, gate: Gate): GateResult {
  switch (gate.kind) {
    case "onStart":
      return { status: "available", reason: "Available from the start." };

    case "inHouse": {
      const built = isBuildingActive(stateJson, gate.building);
      const perk = hasPerk(stateJson, gate.perk);
      if (!built) {
        return { status: "locked", reason: `Blocked: the ${gate.building} building is not built.` };
      }
      if (gate.improved && !perk) {
        return { status: "locked", reason: `Blocked: the ${gate.perk} perk is not opened.` };
      }
      return {
        status: "available",
        reason: gate.improved
          ? `Available: ${gate.building} built + ${gate.perk} opened.`
          : `Available: ${gate.building} built.`,
      };
    }

    case "major2": {
      const done = isMilestoneDone(stateJson, "POLICY_MAJOR_2");
      return done
        ? { status: "available", reason: "Available: milestone POLICY_MAJOR_2 is finished." }
        : { status: "locked", reason: "Blocked: finish POLICY_MAJOR_2 — Hold Top 3 Box Office Spots (Behemoth chain). Milestones page has a one-click unlock." };
    }

    case "trash": {
      const active = isTrashPolicy(stateJson);
      return active
        ? { status: "available", reason: "Available: milestone POLICY_TRASH_1 is finished." }
        : { status: "locked", reason: "Blocked: finish milestone POLICY_TRASH_1 — 6 Sequels in One Year (Trash King chain)." };
    }

    case "printIn": {
      const built = isBuildingActive(stateJson, "PRINT");
      if (!built) {
        return { status: "locked", reason: "Blocked: the PRINT building is not built." };
      }
      if (gate.tier === "SUPER_IN" && !hasPerk(stateJson, "PRINT_INHOUSE_QLT_2")) {
        return { status: "locked", reason: "Blocked: needs the PRINT_INHOUSE_QLT_2 perk." };
      }
      if (gate.tier === "IMPROVED_IN" && !hasPerk(stateJson, "PRINT_INHOUSE_QLT_1")) {
        return { status: "locked", reason: "Blocked: needs the PRINT_INHOUSE_QLT_1 perk." };
      }
      return { status: "available", reason: "Available: PRINT built + required perk opened." };
    }

    case "never":
      return { status: "never", reason: "Unused config entry: the game never offers this option (verified in Assembly-CSharp.dll v0.8.74EA)." };
  }
}

// ── Rendering ───────────────────────────────────────────────────────────────────

const STATUS_META: Record<Status, { label: string; color: string; border: string }> = {
  available: { label: "Available", color: "var(--color-success, #8fbc55)", border: "#8fbc5555" },
  locked: { label: "Locked", color: "var(--color-warning, #c9a44a)", border: "#c9a44a55" },
  never: { label: "Never", color: "var(--color-text-muted)", border: "var(--color-border)" },
};

function QualityRow({ def, result }: { def: QualityDef; result: GateResult }) {
  const meta = STATUS_META[result.status];
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "auto 1fr",
        gap: "6px 12px",
        alignItems: "center",
        padding: "8px 12px",
        border: "1px solid var(--color-border-subtle)",
        background: result.status === "available" ? "#3a5a3a10" : "transparent",
        marginBottom: "4px",
      }}
    >
      <span
        style={{
          fontFamily: "var(--font-ui)",
          fontSize: "10px",
          letterSpacing: "0.07em",
          textTransform: "uppercase",
          color: meta.color,
          border: `1px solid ${meta.border}`,
          padding: "2px 8px",
          whiteSpace: "nowrap",
          justifySelf: "start",
        }}
      >
        {meta.label}
      </span>
      <div style={{ minWidth: 0 }}>
        <p style={{ fontFamily: "var(--font-ui)", fontSize: "12px", color: "var(--color-text-primary)", margin: 0 }}>
          {def.label}
          <span
            style={{
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
              fontSize: "9px",
              color: "var(--color-text-muted)",
              marginLeft: "8px",
              whiteSpace: "nowrap",
            }}
          >
            {def.id}
          </span>
        </p>
        <p
          title={result.reason}
          style={{
            fontFamily: "var(--font-ui)",
            fontSize: "10px",
            color: result.status === "locked" ? "var(--color-text-secondary)" : "var(--color-text-muted)",
            margin: "2px 0 0",
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {result.reason}
        </p>
      </div>
    </div>
  );
}

export default function PostProductionModule() {
  const { isLoaded, saveData } = useSaveFile();
  const stateJson = saveData?.stateJson;

  return (
    <ModuleShell
      title="Post-Production"
      subtitle="Read-only: which post-production options your studio can use, and exactly why the rest are locked"
    >
      {!isLoaded || !stateJson ? (
        <EmptyState message="Upload a save file to check your post-production options" />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", alignItems: "start" }}>
          {CATEGORIES.map((cat) => {
            let available = 0;
            const rows = cat.qualities.map((def) => {
              const result = evaluateGate(stateJson, def.gate);
              if (result.status === "available") available++;
              return <QualityRow key={def.id + def.rank} def={def} result={result} />;
            });
            return (
              <div key={cat.id}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "10px", marginBottom: "6px" }}>
                  <p style={{ fontFamily: "var(--font-ui)", fontSize: "11px", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--color-text-secondary)", margin: 0 }}>
                    {cat.title}
                    <span
                      style={{
                        fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                        fontSize: "9px",
                        fontWeight: 400,
                        color: "var(--color-text-muted)",
                        marginLeft: "8px",
                      }}
                    >
                      {cat.id}
                    </span>
                  </p>
                  <span style={{ fontFamily: "var(--font-ui)", fontSize: "10px", color: "var(--color-text-muted)" }}>
                    {available}/{cat.qualities.length}
                  </span>
                </div>
                <p style={{ fontFamily: "var(--font-ui)", fontSize: "10px", color: "var(--color-text-muted)", margin: "0 0 8px" }}>
                  {cat.description}
                </p>
                {rows}
              </div>
            );
          })}
        </div>
      )}
    </ModuleShell>
  );
}
