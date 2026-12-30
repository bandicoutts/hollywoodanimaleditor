"use client";

import { useCallback, useMemo, useState } from "react";
import ModuleShell, { EmptyState } from "./ModuleShell";
import { useSaveFile } from "@/context/SaveFileContext";
import {
  formatDecimalString,
  hasActiveResearch,
  hasActiveConstruction,
  syncPersistentPerkEffects,
  getPlayerStaff,
} from "@/lib/save-file";
import { KNOWN_LABELS, LABEL_INFO } from "./CharacterDetailPanel";
import ConfirmDialog from "./ConfirmDialog";

// ── Config ────────────────────────────────────────────────────────────────────

const NEGOTIATION_PERKS = ["NEGOTIATION_SCALE_50", "NEGOTIATION_SCALE_75"] as const;

// Always available from the start — isVisibleFromStart: true in AdsAgents.json
// These do not need to be in openedAdsAgents
const AD_AGENCY_DEFAULT_IDS = [
  "B1RADIO",  // NBG
  "B1BLBRD",  // Ross & Ross Bros.
  "ARTMAG",   // Vien Pascal
  "TYC1",     // Spice Mice
] as const;

// Date-gated agencies (enableDate: 1938) — must be in openedAdsAgents to unlock early
const AD_AGENCY_GATED_IDS = [
  "COMMAG",   // Spark
  "B3PRINT",  // Nate Sparrow Press
  "FC2",      // Velvet Gloss
  "MCA1",     // Pierre Zola Company
] as const;

const AD_AGENCY_NAMES: Record<string, string> = {
  B1RADIO: "NBG",
  B1BLBRD: "Ross & Ross Bros.",
  ARTMAG: "Vien Pascal",
  TYC1: "Spice Mice",
  COMMAG: "Spark",
  B3PRINT: "Nate Sparrow Press",
  FC2: "Velvet Gloss",
  MCA1: "Pierre Zola Company",
};

// Policy IDs derived from milestone condition strings (e.g. POLICY_ACTIVE:POLICY_TRASH)
// "REJECTED" is a game-generated state when a policy attempt fails — not settable
const POLICIES = [
  { id: "",                label: "None" },
  { id: "POLICY_TRASH",   label: "Trash King" },
  { id: "POLICY_MAJOR",   label: "Behemoth" },
  { id: "POLICY_BOUTIQUE", label: "Boutique" },
  { id: "POLICY_CONVEYOR", label: "Factory" },
] as const;

const RESEARCH_PRESETS = [
  { label: "1×",   value: "1.000" },
  { label: "5×",   value: "5.000" },
  { label: "10×",  value: "10.000" },
  { label: "Max (99×)", value: "99.000" },
] as const;

// All befriendable "titans" (friends: police chief, bootlegger, mayor, etc.)
// from Titans.json, game v0.8.74EA
const TITAN_IDS = [
  "ITALIAN_ALBERTO",
  "ITALIAN_ARMANDO",
  "KKK_OLBERICH",
  "REICH_ZIBBELE",
  "REICH_STELM",
  "POLICE_WALLIS",
  "BUSINESS_SIMMONS",
  "JOURNALIST_RITA",
  "IRELAND_DOYLE",
  "MAYOR_CARPENTER",
  "MAYOR_STRIPES",
  "PROSECUTOR_STRIPES",
] as const;

// ── Shared styles ─────────────────────────────────────────────────────────────

const SECTION_LABEL: React.CSSProperties = {
  fontFamily: "var(--font-ui)",
  fontSize: "10px",
  fontWeight: 600,
  letterSpacing: "0.12em",
  textTransform: "uppercase",
  color: "var(--color-text-muted)",
};

const HINT: React.CSSProperties = {
  fontFamily: "var(--font-ui)",
  fontSize: "11px",
  color: "var(--color-text-muted)",
  marginTop: "2px",
};

const STATUS_OK: React.CSSProperties = {
  fontFamily: "var(--font-ui)",
  fontSize: "10px",
  letterSpacing: "0.06em",
  color: "#8fbc55",
};

const STATUS_WARN: React.CSSProperties = {
  fontFamily: "var(--font-ui)",
  fontSize: "10px",
  letterSpacing: "0.06em",
  color: "var(--color-gold)",
};

function CheatButton({
  label,
  onClick,
  color = "var(--color-gold)",
}: {
  label: string;
  onClick: () => void;
  color?: string;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        fontFamily: "var(--font-ui)",
        fontSize: "10px",
        fontWeight: 600,
        letterSpacing: "0.08em",
        textTransform: "uppercase",
        color,
        background: "transparent",
        border: `1px solid ${color}88`,
        padding: "5px 14px",
        cursor: "pointer",
        transition: "all 0.15s ease",
        whiteSpace: "nowrap",
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = color + "22";
        e.currentTarget.style.borderColor = color;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
        e.currentTarget.style.borderColor = color + "88";
      }}
    >
      {label}
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: "20px 0",
        borderBottom: "1px solid var(--color-border-subtle)",
      }}
    >
      <p style={{ ...SECTION_LABEL, marginBottom: "12px" }}>{title}</p>
      {children}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function CheatsModule() {
  const { isLoaded, saveData, updateStateJson } = useSaveFile();

  // ── Derived state ─────────────────────────────────────────────────────────

  const openedPerks: string[] = useMemo(
    () => saveData?.stateJson?.openedPerks ?? [],
    [saveData]
  );

  const openedAgencies: string[] = useMemo(
    () => (saveData?.stateJson?.openedAdsAgents as string[] | undefined) ?? [],
    [saveData]
  );

  const currentPolicy: string = useMemo(
    () => (saveData?.stateJson?.mainPolicyId as string | undefined) ?? "",
    [saveData]
  );

  const currentSpeedup: string = useMemo(
    () => saveData?.stateJson?.overallPerkResearchSpeedup ?? "1.000",
    [saveData]
  );

  const negPerkStatus = useMemo(() => ({
    scale50: openedPerks.includes("NEGOTIATION_SCALE_50"),
    scale75: openedPerks.includes("NEGOTIATION_SCALE_75"),
  }), [openedPerks]);

  const activeResearch = useMemo(
    () => (saveData?.stateJson ? hasActiveResearch(saveData.stateJson) : false),
    [saveData]
  );

  const activeConstruction = useMemo(
    () => (saveData?.stateJson ? hasActiveConstruction(saveData.stateJson) : false),
    [saveData]
  );

  const unlockedGatedCount = useMemo(
    () => AD_AGENCY_GATED_IDS.filter((id) => openedAgencies.includes(id)).length,
    [openedAgencies]
  );

  // ── Staff cheats state ───────────────────────────────────────────────────

  const [traitSelection, setTraitSelection] = useState<Set<string>>(new Set());
  const [pendingTraitApply, setPendingTraitApply] = useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [salaryResult, setSalaryResult] = useState<string | null>(null);
  const [traitResult, setTraitResult] = useState<string | null>(null);
  const [friendValue, setFriendValue] = useState("200");
  const [friendAlsoItem1, setFriendAlsoItem1] = useState(false);
  const [friendResult, setFriendResult] = useState<string | null>(null);
  const [pendingFriendApply, setPendingFriendApply] = useState<{
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const playerStaff = useMemo(
    () => (saveData?.stateJson ? getPlayerStaff(saveData.stateJson) : []),
    [saveData]
  );

  const totalPayroll = useMemo(
    () =>
      playerStaff.reduce((sum, c) => {
        const contract = c.contract as Record<string, unknown> | null | undefined;
        return contract && typeof contract.monthlySalary === "string"
          ? sum + parseFloat(contract.monthlySalary)
          : sum;
      }, 0),
    [playerStaff]
  );

  const openedTitans = useMemo(
    () => saveData?.stateJson?.openedTitans ?? {},
    [saveData]
  );

  // ── Actions ───────────────────────────────────────────────────────────────

  const applyNegotiationBonus = useCallback(() => {
    updateStateJson((s) => {
      for (const perkId of NEGOTIATION_PERKS) {
        if (!s.openedPerks.includes(perkId)) s.openedPerks.push(perkId);
      }
      syncPersistentPerkEffects(s);
      for (const c of s.characters) {
        if (typeof c.BonusCardMoney === "number") c.BonusCardMoney = 4;
        if (typeof c.BonusCardInfluencePoints === "number") c.BonusCardInfluencePoints = 4;
        if (Array.isArray(c.bonusCards)) {
          const cards = c.bonusCards as number[];
          if (cards.length >= 1 && typeof c.BonusCardMoney === "number") cards[0] = 4;
          if (cards.length >= 2 && typeof c.BonusCardInfluencePoints === "number") cards[1] = 4;
        }
      }
    }, "Cheats — max negotiation bonus");
  }, [updateStateJson]);

  const unlockAllAgencies = useCallback(() => {
    updateStateJson((s) => {
      if (!Array.isArray(s.openedAdsAgents)) s.openedAdsAgents = [];
      const existing = new Set(s.openedAdsAgents as string[]);
      for (const id of AD_AGENCY_GATED_IDS) {
        if (!existing.has(id)) (s.openedAdsAgents as string[]).push(id);
      }
    }, "Cheats — unlock all ad agencies");
  }, [updateStateJson]);

  const setPolicy = useCallback((policyId: string) => {
    updateStateJson((s) => {
      s.mainPolicyId = policyId;
    }, `Cheats — set policy: ${policyId || "None"}`);
  }, [updateStateJson]);

  const setResearchSpeedup = useCallback((value: string) => {
    updateStateJson((s) => {
      s.overallPerkResearchSpeedup = value;
    }, `Cheats — research speedup ${value}x`);
  }, [updateStateJson]);

  const maxXpAll = useCallback(() => {
    updateStateJson((s) => {
      for (const c of s.characters) {
        c.xp = 9_999_999;
      }
    }, "Cheats — max XP all characters");
  }, [updateStateJson]);

  const maxAllResources = useCallback(() => {
    updateStateJson((s) => {
      s.budget = 1_000_000_000;
      s.cash = 1_000_000_000;
      s.reputation = formatDecimalString(200_000);
      s.influence = 1_000_000;
    }, "Cheats — max all resources");
  }, [updateStateJson]);

  const completeResearch = useCallback(() => {
    updateStateJson((s) => {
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
            for (const k of Object.keys(proc)) {
              if (
                k.toLowerCase().includes("duration") ||
                k.toLowerCase().includes("remaining") ||
                k.toLowerCase().includes("time") ||
                (k.toLowerCase().includes("progress") && typeof proc[k] === "number")
              ) {
                if (typeof proc[k] === "number") proc[k] = 0;
              }
            }
          }
        }
      }
    }, "Cheats — complete all research");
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
    }, "Cheats — complete all construction");
  }, [updateStateJson]);

  const toggleTrait = useCallback((label: string) => {
    setTraitSelection((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }, []);

  const resetStaffSalaries = useCallback(() => {
    // Count before the call: updateStateJson's updater runs inside
    // setSaveData, so it does not execute synchronously.
    const eligible = playerStaff.filter(
      (c) => c.contract && typeof c.contract === "object"
    ).length;
    updateStateJson((s) => {
      for (const c of getPlayerStaff(s)) {
        const contract = c.contract as Record<string, unknown> | null | undefined;
        if (contract && typeof contract === "object") {
          contract.initialFee = "0.000";
          contract.monthlySalary = "0.000";
        }
      }
    }, "Cheats — reset all staff salaries to $0");
    setSalaryResult(`Salaries reset to $0 on ${eligible} contracted staff`);
  }, [updateStateJson, playerStaff]);

  const applyTraitsToStaff = useCallback(
    (mode: "add" | "remove") => {
      const labels = [...traitSelection];
      if (!labels.length) return;
      const staffCount = playerStaff.length;
      const doIt = () => {
        updateStateJson(
          (s) => {
            for (const c of getPlayerStaff(s)) {
              if (!Array.isArray(c.labels)) c.labels = [];
              if (mode === "add") {
                const list = c.labels as string[];
                for (const label of labels) {
                  if (!list.includes(label)) list.push(label);
                }
              } else {
                c.labels = (c.labels as string[]).filter(
                  (l) => !labels.includes(l)
                );
              }
            }
          },
          `Cheats — ${mode === "add" ? "add" : "remove"} traits [${labels.join(", ")}] ${
            mode === "add" ? "to" : "from"
          } all staff`
        );
        setTraitResult(
          `${mode === "add" ? "Added" : "Removed"} ${labels.length} trait${
            labels.length !== 1 ? "s" : ""
          } ${mode === "add" ? "on" : "from"} ${staffCount} staff`
        );
        setTraitSelection(new Set());
      };
      const cautions =
        mode === "add"
          ? (labels
              .map((l) => LABEL_INFO[l]?.addCaution)
              .filter(Boolean) as string[])
          : [];
      if (cautions.length) {
        setPendingTraitApply({
          message: `${cautions.join(" ")} Apply to all ${staffCount} staff?`,
          onConfirm: doIt,
        });
      } else {
        doIt();
      }
    },
    [updateStateJson, traitSelection, playerStaff.length]
  );

  const maxFriendPoints = useCallback(
    (unlockAll: boolean) => {
      const value = parseInt(friendValue, 10);
      if (!Number.isFinite(value)) {
        setFriendResult("Enter a valid number of points");
        return;
      }
      const existingCount = Object.keys(openedTitans).length;
      const newCount = unlockAll
        ? TITAN_IDS.filter((id) => !(id in openedTitans)).length
        : 0;
      const doIt = () => {
        updateStateJson(
          (s) => {
            if (!s.openedTitans || typeof s.openedTitans !== "object") {
              s.openedTitans = {};
            }
            const titans = s.openedTitans;
            const targets = unlockAll
              ? (TITAN_IDS as readonly string[])
              : Object.keys(titans);
            for (const id of targets) {
              if (!titans[id] || typeof titans[id] !== "object") {
                titans[id] = { Item1: 0, Item2: 0 };
              }
              titans[id].Item2 = value;
              if (friendAlsoItem1) titans[id].Item1 = value;
            }
          },
          `Cheats — friend points ${value}${unlockAll ? " + unlock all titans" : ""}`
        );
        setFriendResult(
          unlockAll
            ? `Set ${value} points on all ${TITAN_IDS.length} titans (${newCount} newly added)`
            : `Set ${value} points on ${existingCount} unlocked friend${existingCount !== 1 ? "s" : ""}`
        );
      };
      if (unlockAll) {
        setPendingFriendApply({
          message: `This force-befriends all ${TITAN_IDS.length} titans, including ${newCount} you have not met in-game yet; their intro events may behave oddly. Set ${value} points on all of them?`,
          onConfirm: doIt,
        });
      } else {
        doIt();
      }
    },
    [updateStateJson, friendValue, friendAlsoItem1, openedTitans]
  );

  if (!isLoaded || !saveData) {
    return (
      <ModuleShell title="Cheats & Mods" subtitle="One-click save file modifications">
        <EmptyState message="Upload a save file to use cheats" />
      </ModuleShell>
    );
  }

  const _foundPolicy = POLICIES.find((p) => p.id === currentPolicy);
  const policyLabel = _foundPolicy
    ? _foundPolicy.label
    : currentPolicy === "REJECTED"
    ? "Rejected"
    : (currentPolicy || "None");
  const speedupDisplay = parseFloat(currentSpeedup).toFixed(0) + "×";

  return (
    <>
      {pendingTraitApply && (
        <ConfirmDialog
          message={pendingTraitApply.message}
          onConfirm={() => {
            pendingTraitApply.onConfirm();
            setPendingTraitApply(null);
          }}
          onCancel={() => setPendingTraitApply(null)}
        />
      )}
      {pendingFriendApply && (
        <ConfirmDialog
          message={pendingFriendApply.message}
          onConfirm={() => {
            pendingFriendApply.onConfirm();
            setPendingFriendApply(null);
          }}
          onCancel={() => setPendingFriendApply(null)}
        />
      )}
      <ModuleShell title="Cheats & Mods" subtitle="One-click save file modifications">

      {/* ── Resources ─────────────────────────────────────────────────────── */}
      <Section title="Resources">
        <CheatButton label="Max All Resources" onClick={maxAllResources} />
        <p style={HINT}>Budget $1B · Cash $1B · Influence 1M · Reputation 200K</p>
      </Section>

      {/* ── Negotiation ───────────────────────────────────────────────────── */}
      <Section title="Negotiation">
        <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "10px", flexWrap: "wrap" }}>
          <CheatButton label="Max Negotiation Bonus" onClick={applyNegotiationBonus} />
          <div style={{ display: "flex", gap: "12px" }}>
            <span style={negPerkStatus.scale50 ? STATUS_OK : STATUS_WARN}>
              {negPerkStatus.scale50 ? "✓" : "✗"} Scale 50
            </span>
            <span style={negPerkStatus.scale75 ? STATUS_OK : STATUS_WARN}>
              {negPerkStatus.scale75 ? "✓" : "✗"} Scale 75
            </span>
          </div>
        </div>
        <p style={HINT}>Adds both negotiation scale perks and maxes lieutenant bonus cards</p>
      </Section>

      {/* ── Studio Policy ─────────────────────────────────────────────────── */}
      <Section title="Studio Policy">
        <div style={{ marginBottom: "10px" }}>
          <span style={{ ...HINT, color: "var(--color-text-secondary)" }}>
            Active: <strong style={{ color: "var(--color-gold)" }}>{policyLabel}</strong>
          </span>
        </div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {currentPolicy === "REJECTED" && (
            <span
              style={{
                fontFamily: "var(--font-ui)",
                fontSize: "10px",
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: "#e08080",
                border: "1px solid #e0808088",
                padding: "4px 12px",
                borderRadius: "2px",
              }}
            >
              Rejected (game-set)
            </span>
          )}
          {POLICIES.map((p) => {
            const isActive = currentPolicy === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setPolicy(p.id)}
                style={{
                  fontFamily: "var(--font-ui)",
                  fontSize: "10px",
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: isActive ? "var(--color-gold)" : "var(--color-text-muted)",
                  background: isActive ? "var(--color-gold)18" : "transparent",
                  border: `1px solid ${isActive ? "var(--color-gold)88" : "var(--color-border)"}`,
                  padding: "4px 12px",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                  position: "relative",
                  zIndex: isActive ? 1 : 0,
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.color = "var(--color-text-secondary)";
                    e.currentTarget.style.borderColor = "var(--color-border)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.color = "var(--color-text-muted)";
                    e.currentTarget.style.borderColor = "var(--color-border)";
                  }
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <p style={{ ...HINT, marginTop: "8px" }}>
          Setting "Trash King" also makes policy-locked writing tags usable in-game
        </p>
      </Section>

      {/* ── Advertising Agencies ──────────────────────────────────────────── */}
      <Section title="Advertising Agencies">
        <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "10px", flexWrap: "wrap" }}>
          <CheatButton
            label={unlockedGatedCount === AD_AGENCY_GATED_IDS.length ? "All Unlocked" : "Unlock All Agencies"}
            onClick={unlockAllAgencies}
            color={unlockedGatedCount === AD_AGENCY_GATED_IDS.length ? "#8fbc55" : "var(--color-gold)"}
          />
          <span style={unlockedGatedCount === AD_AGENCY_GATED_IDS.length ? STATUS_OK : STATUS_WARN}>
            {unlockedGatedCount} / {AD_AGENCY_GATED_IDS.length} date-gated unlocked
          </span>
        </div>
        <p style={{ ...HINT, marginBottom: "6px" }}>Always available</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "10px" }}>
          {AD_AGENCY_DEFAULT_IDS.map((id) => (
            <span
              key={id}
              style={{
                fontFamily: "var(--font-ui)",
                fontSize: "10px",
                letterSpacing: "0.04em",
                color: "#8fbc55",
                border: "1px solid #8fbc5544",
                padding: "2px 8px",
              }}
            >
              {AD_AGENCY_NAMES[id]}
            </span>
          ))}
        </div>
        <p style={{ ...HINT, marginBottom: "6px" }}>Date-gated (unlock early)</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {AD_AGENCY_GATED_IDS.map((id) => {
            const unlocked = openedAgencies.includes(id);
            return (
              <span
                key={id}
                style={{
                  fontFamily: "var(--font-ui)",
                  fontSize: "10px",
                  letterSpacing: "0.04em",
                  color: unlocked ? "#8fbc55" : "var(--color-text-muted)",
                  border: `1px solid ${unlocked ? "#8fbc5544" : "var(--color-border-subtle)"}`,
                  padding: "2px 8px",
                }}
              >
                {AD_AGENCY_NAMES[id]}
              </span>
            );
          })}
        </div>
      </Section>

      {/* ── Research Speed ────────────────────────────────────────────────── */}
      <Section title="Research Speed">
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: "4px" }}>
            {RESEARCH_PRESETS.map((p, i) => {
              const isActive = currentSpeedup === p.value;
              const isFirst = i === 0;
              const isLast = i === RESEARCH_PRESETS.length - 1;
              return (
                <button
                  key={p.label}
                  onClick={() => setResearchSpeedup(p.value)}
                  style={{
                    fontFamily: "var(--font-ui)",
                    fontSize: "10px",
                    letterSpacing: "0.06em",
                    textTransform: "uppercase",
                    color: isActive ? "var(--color-gold)" : "var(--color-text-muted)",
                    background: isActive ? "var(--color-gold)18" : "transparent",
                    border: `1px solid ${isActive ? "var(--color-gold)88" : "var(--color-border)"}`,
                    marginLeft: isFirst ? 0 : "-1px",
                    borderRadius: isFirst ? "2px 0 0 2px" : isLast ? "0 2px 2px 0" : 0,
                    padding: "4px 10px",
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                    position: "relative",
                    zIndex: isActive ? 1 : 0,
                    whiteSpace: "nowrap",
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.color = "var(--color-text-secondary)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.color = "var(--color-text-muted)";
                    }
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <span style={{ ...HINT, color: "var(--color-text-secondary)" }}>
            Current: <strong style={{ color: "var(--color-gold)" }}>{speedupDisplay}</strong>
          </span>
        </div>
        <p style={HINT}>Multiplies the speed of all future research in the perk tree</p>
      </Section>

      {/* ── Complete Research ─────────────────────────────────────────────── */}
      <Section title="Active Research">
        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap", marginBottom: "10px" }}>
          <CheatButton
            label="Complete All Research"
            onClick={completeResearch}
            color={activeResearch ? "var(--color-success, #8fbc55)" : "var(--color-text-muted)"}
          />
          <span style={activeResearch ? STATUS_OK : STATUS_WARN}>
            {activeResearch ? "✓ Research in progress" : "✗ No active research"}
          </span>
        </div>
        <p style={HINT}>Instantly finishes all active tag, technology, recipe, and party research</p>
      </Section>

      {/* ── Complete Construction ─────────────────────────────────────────── */}
      <Section title="Construction">
        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap", marginBottom: "10px" }}>
          <CheatButton
            label="Complete All Construction"
            onClick={completeConstruction}
            color={activeConstruction ? "var(--color-gold)" : "var(--color-text-muted)"}
          />
          <span style={activeConstruction ? STATUS_OK : STATUS_WARN}>
            {activeConstruction ? "✓ Buildings under construction" : "✗ No active construction"}
          </span>
        </div>
        <p style={HINT}>Sets all buildings under construction to built at 100% quality</p>
      </Section>

      {/* ── XP ────────────────────────────────────────────────────────────── */}
      <Section title="Experience">
        <CheatButton label="Max XP — All Characters" onClick={maxXpAll} />
        <p style={HINT}>Sets XP to 9,999,999 on every character (employed and fired)</p>
      </Section>

      {/* ── Staff Salaries ───────────────────────────────────────────────── */}
      <Section title="Staff Salaries">
        <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "10px", flexWrap: "wrap" }}>
          <CheatButton label="Reset All Staff Salaries" onClick={resetStaffSalaries} />
          <span style={{ ...HINT, color: "var(--color-text-secondary)" }}>
            Payroll: <strong style={{ color: "var(--color-gold)" }}>${Math.round(totalPayroll).toLocaleString("en-GB")}</strong>/mo
            across {playerStaff.length} staff
          </span>
        </div>
        <p style={HINT}>
          Sets monthly salary and initial fee to $0 on everyone contracted to your
          studio. No raise requests once the undervalue-threshold config is set to 0.
        </p>
        {salaryResult && <p style={{ ...STATUS_OK, marginTop: "4px" }}>{salaryResult}</p>}
      </Section>

      {/* ── Staff Traits ─────────────────────────────────────────────────── */}
      <Section title="Staff Traits">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "10px" }}>
          {KNOWN_LABELS.map((l) => {
            const active = traitSelection.has(l);
            const caution = Boolean(LABEL_INFO[l]?.addCaution);
            return (
              <button
                key={l}
                onClick={() => toggleTrait(l)}
                title={LABEL_INFO[l]?.desc ?? l}
                style={{
                  fontFamily: "var(--font-ui)",
                  fontSize: "10px",
                  letterSpacing: "0.04em",
                  color: active ? "#1a1612" : "var(--color-text-secondary)",
                  background: active ? "var(--color-gold)" : "transparent",
                  border: `1px solid ${active ? "var(--color-gold)" : "var(--color-border)"}`,
                  padding: "3px 8px",
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
              >
                {caution ? `⚠ ${l}` : l}
              </button>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: "8px", marginBottom: "10px", flexWrap: "wrap" }}>
          <CheatButton
            label={`Add Selected to All Staff${traitSelection.size ? ` (${traitSelection.size})` : ""}`}
            onClick={() => applyTraitsToStaff("add")}
            color="#8fbc55"
          />
          <CheatButton
            label={`Remove Selected from All Staff${traitSelection.size ? ` (${traitSelection.size})` : ""}`}
            onClick={() => applyTraitsToStaff("remove")}
          />
        </div>
        <p style={HINT}>
          Applies to the {playerStaff.length} staff employed by your studio only. Hover a
          trait for its description; caution-marked traits ask before applying.
        </p>
        {traitResult && <p style={{ ...STATUS_OK, marginTop: "4px" }}>{traitResult}</p>}
      </Section>

      {/* ── Friends (Titans) ─────────────────────────────────────────────── */}
      <Section title="Friends">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "10px" }}>
          {Object.keys(openedTitans).length === 0 ? (
            <p style={HINT}>No friends unlocked yet in this save.</p>
          ) : (
            Object.entries(openedTitans).map(([id, v]) => (
              <span
                key={id}
                style={{
                  fontFamily: "var(--font-ui)",
                  fontSize: "10px",
                  letterSpacing: "0.04em",
                  color: "var(--color-text-secondary)",
                  border: "1px solid var(--color-border)",
                  padding: "2px 8px",
                }}
              >
                {id}: {v.Item1 ?? 0} / {v.Item2 ?? 0}
              </span>
            ))
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "10px", flexWrap: "wrap" }}>
          <input
            type="number"
            value={friendValue}
            onChange={(e) => setFriendValue(e.target.value)}
            style={{
              fontFamily: "var(--font-ui)",
              fontSize: "11px",
              color: "var(--color-text-primary)",
              background: "var(--color-bg-raised)",
              border: "1px solid var(--color-border)",
              padding: "4px 8px",
              outline: "none",
              width: "72px",
            }}
          />
          <label
            style={{
              fontFamily: "var(--font-ui)",
              fontSize: "10px",
              color: "var(--color-text-muted)",
              display: "flex",
              alignItems: "center",
              gap: "6px",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={friendAlsoItem1}
              onChange={(e) => setFriendAlsoItem1(e.target.checked)}
              style={{ margin: 0, cursor: "pointer" }}
            />
            also set 2nd counter
          </label>
          <CheatButton label="Max Friend Points" onClick={() => maxFriendPoints(false)} color="#8fbc55" />
          <CheatButton label={`Unlock All ${TITAN_IDS.length} + Max`} onClick={() => maxFriendPoints(true)} />
        </div>
        <p style={HINT}>
          Points move via quest rewards and service costs (mayor quest +75, police raid
          -40; verified in config). 200 covers every service cost seen so far. The second
          counter's purpose is unverified, so it is only set when ticked.
        </p>
        {friendResult && <p style={{ ...STATUS_OK, marginTop: "4px" }}>{friendResult}</p>}
      </Section>

      </ModuleShell>
    </>
  );
}
