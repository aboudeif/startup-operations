import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Value Chain Studio" },
      {
        name: "description",
        content:
          "Map, monitor, and improve your startup value chain with Lean waste analysis and bottleneck detection.",
      },
    ],
  }),
  component: ValueChainStudio,
});

// ---------- Types ----------
type WasteKey =
  | "transport"
  | "inventory"
  | "motion"
  | "waiting"
  | "overproduction"
  | "overprocessing"
  | "defects";

type WarningLevel = "green" | "yellow" | "red";

interface Activity {
  id: string;
  name: string;
  typeId: string;
  description: string;
  warning: WarningLevel;
  wastes: WasteKey[];
  metrics: { time: number; cost: number; efficiency: number };
  flow: string[];
}

interface ChainType {
  id: string;
  name: string;
  color: string;
}

interface AppState {
  types: ChainType[];
  pillars: string[];
  activities: Activity[];
}

const WASTE_LABELS: Record<WasteKey, string> = {
  transport: "Transport",
  inventory: "Inventory",
  motion: "Motion",
  waiting: "Waiting",
  overproduction: "Overproduction",
  overprocessing: "Overprocessing",
  defects: "Defects",
};

const ALL_PILLARS = [
  "Quality",
  "Speed",
  "Cost",
  "Reliability",
  "Innovation",
  "Customer Experience",
  "Scalability",
  "Sustainability",
  "Brand",
  "Distribution",
  "Pricing",
  "Support",
  "Design",
  "Data",
  "Compliance",
  "Team",
];

const DEFAULT_STATE: AppState = {
  types: [
    { id: "t1", name: "Inbound Logistics", color: "#3b82f6" },
    { id: "t2", name: "Operations", color: "#10b981" },
    { id: "t3", name: "Outbound Logistics", color: "#f59e0b" },
    { id: "t4", name: "Marketing & Sales", color: "#ef4444" },
    { id: "t5", name: "Service", color: "#8b5cf6" },
  ],
  pillars: ["Quality", "Speed", "Cost", "Customer Experience"],
  activities: [],
};

const STORAGE_KEY = "value-chain-studio-v1";
const THEME_KEY = "value-chain-studio-theme";

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function loadState(): AppState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return JSON.parse(raw) as AppState;
  } catch {
    return DEFAULT_STATE;
  }
}

function ValueChainStudio() {
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const [tab, setTab] = useState<"setup" | "chain" | "reports">("chain");
  const [editing, setEditing] = useState<Activity | null>(null);
  const [dark, setDark] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(loadState());
    const t = localStorage.getItem(THEME_KEY);
    setDark(t === "dark");
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, hydrated]);

  useEffect(() => {
    if (hydrated) localStorage.setItem(THEME_KEY, dark ? "dark" : "light");
  }, [dark, hydrated]);

  const update = (patch: Partial<AppState>) =>
    setState((s) => ({ ...s, ...patch }));

  const exportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "value-chain.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const importData = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        setState(data);
      } catch {
        alert("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  };

  const reset = () => {
    if (confirm("Reset all data?")) setState(DEFAULT_STATE);
  };

  const bg = dark ? "#0b1020" : "#f7f8fb";
  const fg = dark ? "#e5e7eb" : "#111827";
  const card = dark ? "#141a2e" : "#ffffff";
  const border = dark ? "#26304a" : "#e5e7eb";
  const muted = dark ? "#9ca3af" : "#6b7280";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: bg,
        color: fg,
        fontFamily:
          "ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
      }}
    >
      <header
        style={{
          padding: "16px 24px",
          borderBottom: `1px solid ${border}`,
          display: "flex",
          gap: 12,
          alignItems: "center",
          justifyContent: "space-between",
          background: card,
          position: "sticky",
          top: 0,
          zIndex: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background:
                "linear-gradient(135deg,#6366f1,#8b5cf6,#ec4899)",
            }}
          />
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>
              Value Chain Studio
            </div>
            <div style={{ fontSize: 12, color: muted }}>
              Design · Monitor · Improve
            </div>
          </div>
        </div>
        <nav style={{ display: "flex", gap: 6 }}>
          {(["setup", "chain", "reports"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: `1px solid ${border}`,
                background: tab === t ? "#6366f1" : "transparent",
                color: tab === t ? "#fff" : fg,
                cursor: "pointer",
                fontSize: 13,
                textTransform: "capitalize",
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <div style={{ display: "flex", gap: 6 }}>
          <button onClick={exportData} style={btn(border, fg)}>
            Export
          </button>
          <label style={{ ...btn(border, fg), cursor: "pointer" }}>
            Import
            <input
              type="file"
              accept="application/json"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importData(f);
              }}
            />
          </label>
          <button onClick={reset} style={btn(border, fg)}>
            Reset
          </button>
          <button onClick={() => setDark((d) => !d)} style={btn(border, fg)}>
            {dark ? "☀" : "🌙"}
          </button>
        </div>
      </header>

      <main style={{ padding: 24, maxWidth: 1400, margin: "0 auto" }}>
        {tab === "setup" && (
          <SetupTab
            state={state}
            update={update}
            card={card}
            border={border}
            muted={muted}
            fg={fg}
          />
        )}
        {tab === "chain" && (
          <ChainTab
            state={state}
            update={update}
            onEdit={setEditing}
            card={card}
            border={border}
            muted={muted}
            fg={fg}
          />
        )}
        {tab === "reports" && (
          <ReportsTab
            state={state}
            card={card}
            border={border}
            muted={muted}
            fg={fg}
          />
        )}
      </main>

      {editing && (
        <ActivityModal
          activity={editing}
          state={state}
          onClose={() => setEditing(null)}
          onSave={(a) => {
            setState((s) => ({
              ...s,
              activities: s.activities.map((x) => (x.id === a.id ? a : x)),
            }));
            setEditing(null);
          }}
          onDelete={(id) => {
            setState((s) => ({
              ...s,
              activities: s.activities
                .filter((x) => x.id !== id)
                .map((x) => ({
                  ...x,
                  flow: x.flow.filter((fid) => fid !== id),
                })),
            }));
            setEditing(null);
          }}
          card={card}
          border={border}
          muted={muted}
          fg={fg}
        />
      )}
    </div>
  );
}

function btn(border: string, fg: string): React.CSSProperties {
  return {
    padding: "8px 12px",
    borderRadius: 8,
    border: `1px solid ${border}`,
    background: "transparent",
    color: fg,
    cursor: "pointer",
    fontSize: 13,
  };
}

// ---------- Setup ----------
function SetupTab({
  state,
  update,
  card,
  border,
  muted,
  fg,
}: {
  state: AppState;
  update: (p: Partial<AppState>) => void;
  card: string;
  border: string;
  muted: string;
  fg: string;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6366f1");

  const addType = () => {
    if (!name.trim()) return;
    update({
      types: [...state.types, { id: uid(), name: name.trim(), color }],
    });
    setName("");
  };

  const removeType = (id: string) =>
    update({ types: state.types.filter((t) => t.id !== id) });

  const togglePillar = (p: string) => {
    const has = state.pillars.includes(p);
    update({
      pillars: has ? state.pillars.filter((x) => x !== p) : [...state.pillars, p],
    });
  };

  return (
    <div style={{ display: "grid", gap: 24, gridTemplateColumns: "1fr 1fr" }}>
      <section style={panel(card, border)}>
        <h2 style={h2()}>Value Chain Types</h2>
        <p style={{ color: muted, fontSize: 13, marginTop: 0 }}>
          Define the categories of activities in your chain.
        </p>
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Operations"
            style={input(border, fg)}
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            style={{
              width: 44,
              height: 38,
              border: `1px solid ${border}`,
              borderRadius: 8,
              background: "transparent",
            }}
          />
          <button onClick={addType} style={btnPrimary()}>
            Add
          </button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {state.types.map((t) => (
            <div
              key={t.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                border: `1px solid ${border}`,
                borderRadius: 8,
              }}
            >
              <div
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 4,
                  background: t.color,
                }}
              />
              <div style={{ flex: 1, fontSize: 14 }}>{t.name}</div>
              <button onClick={() => removeType(t.id)} style={btn(border, fg)}>
                ✕
              </button>
            </div>
          ))}
        </div>
      </section>

      <section style={panel(card, border)}>
        <h2 style={h2()}>Product Evaluation Pillars</h2>
        <p style={{ color: muted, fontSize: 13, marginTop: 0 }}>
          Select the pillars that matter most for your product.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {ALL_PILLARS.map((p) => {
            const on = state.pillars.includes(p);
            return (
              <button
                key={p}
                onClick={() => togglePillar(p)}
                style={{
                  padding: "8px 12px",
                  borderRadius: 999,
                  border: `1px solid ${on ? "#6366f1" : border}`,
                  background: on ? "#6366f1" : "transparent",
                  color: on ? "#fff" : fg,
                  cursor: "pointer",
                  fontSize: 13,
                }}
              >
                {p}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

// ---------- Chain ----------
function ChainTab({
  state,
  update,
  onEdit,
  card,
  border,
  muted,
  fg,
}: {
  state: AppState;
  update: (p: Partial<AppState>) => void;
  onEdit: (a: Activity) => void;
  card: string;
  border: string;
  muted: string;
  fg: string;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [name, setName] = useState("");

  const addActivity = (typeId: string) => {
    if (!name.trim()) return;
    const a: Activity = {
      id: uid(),
      name: name.trim(),
      typeId,
      description: "",
      warning: "green",
      wastes: [],
      metrics: { time: 1, cost: 100, efficiency: 80 },
      flow: [],
    };
    update({ activities: [...state.activities, a] });
    setName("");
    setAdding(null);
  };

  const warnColor = (w: WarningLevel) =>
    w === "green" ? "#10b981" : w === "yellow" ? "#f59e0b" : "#ef4444";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h2 style={h2()}>Value Chain</h2>
        <div style={{ color: muted, fontSize: 13 }}>
          {state.activities.length} activities · click any to edit
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${state.types.length}, minmax(220px,1fr))`,
          gap: 12,
          overflowX: "auto",
        }}
      >
        {state.types.map((t) => {
          const items = state.activities.filter((a) => a.typeId === t.id);
          return (
            <div
              key={t.id}
              style={{
                ...panel(card, border),
                borderTop: `4px solid ${t.color}`,
                padding: 12,
                minHeight: 240,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 10,
                }}
              >
                <div style={{ fontWeight: 600, fontSize: 14 }}>{t.name}</div>
                <div style={{ fontSize: 12, color: muted }}>{items.length}</div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {items.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => onEdit(a)}
                    style={{
                      textAlign: "left",
                      padding: 10,
                      borderRadius: 8,
                      border: `1px solid ${border}`,
                      background: "transparent",
                      color: fg,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 999,
                          background: warnColor(a.warning),
                        }}
                      />
                      <span style={{ fontSize: 13, fontWeight: 500 }}>
                        {a.name}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: muted }}>
                      {a.metrics.time}h · ${a.metrics.cost} · {a.metrics.efficiency}%
                    </div>
                    {a.wastes.length > 0 && (
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {a.wastes.map((w) => (
                          <span
                            key={w}
                            style={{
                              fontSize: 10,
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "#ef444422",
                              color: "#ef4444",
                            }}
                          >
                            {WASTE_LABELS[w]}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                ))}

                {adding === t.id ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      autoFocus
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && addActivity(t.id)}
                      placeholder="Activity name"
                      style={input(border, fg)}
                    />
                    <button onClick={() => addActivity(t.id)} style={btnPrimary()}>
                      ✓
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setAdding(t.id)}
                    style={{
                      padding: 8,
                      borderRadius: 8,
                      border: `1px dashed ${border}`,
                      background: "transparent",
                      color: muted,
                      cursor: "pointer",
                      fontSize: 12,
                    }}
                  >
                    + Add activity
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------- Activity Modal ----------
function ActivityModal({
  activity,
  state,
  onClose,
  onSave,
  onDelete,
  card,
  border,
  muted,
  fg,
}: {
  activity: Activity;
  state: AppState;
  onClose: () => void;
  onSave: (a: Activity) => void;
  onDelete: (id: string) => void;
  card: string;
  border: string;
  muted: string;
  fg: string;
}) {
  const [a, setA] = useState<Activity>(activity);

  const toggleWaste = (w: WasteKey) =>
    setA((x) => ({
      ...x,
      wastes: x.wastes.includes(w)
        ? x.wastes.filter((y) => y !== w)
        : [...x.wastes, w],
    }));

  const toggleFlow = (id: string) =>
    setA((x) => ({
      ...x,
      flow: x.flow.includes(id) ? x.flow.filter((y) => y !== id) : [...x.flow, id],
    }));

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "#00000088",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          ...panel(card, border),
          width: "100%",
          maxWidth: 640,
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 16,
          }}
        >
          <h2 style={{ ...h2(), margin: 0 }}>Edit Activity</h2>
          <button onClick={onClose} style={btn(border, fg)}>
            ✕
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field label="Name">
            <input
              value={a.name}
              onChange={(e) => setA({ ...a, name: e.target.value })}
              style={input(border, fg)}
            />
          </Field>

          <Field label="Description">
            <textarea
              value={a.description}
              onChange={(e) => setA({ ...a, description: e.target.value })}
              rows={3}
              style={{ ...input(border, fg), resize: "vertical" }}
            />
          </Field>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <Field label="Time (hrs)">
              <input
                type="number"
                value={a.metrics.time}
                onChange={(e) =>
                  setA({ ...a, metrics: { ...a.metrics, time: +e.target.value } })
                }
                style={input(border, fg)}
              />
            </Field>
            <Field label="Cost ($)">
              <input
                type="number"
                value={a.metrics.cost}
                onChange={(e) =>
                  setA({ ...a, metrics: { ...a.metrics, cost: +e.target.value } })
                }
                style={input(border, fg)}
              />
            </Field>
            <Field label="Efficiency %">
              <input
                type="number"
                value={a.metrics.efficiency}
                onChange={(e) =>
                  setA({
                    ...a,
                    metrics: { ...a.metrics, efficiency: +e.target.value },
                  })
                }
                style={input(border, fg)}
              />
            </Field>
          </div>

          <Field label="Warning Status">
            <div style={{ display: "flex", gap: 8 }}>
              {(["green", "yellow", "red"] as WarningLevel[]).map((w) => {
                const c = w === "green" ? "#10b981" : w === "yellow" ? "#f59e0b" : "#ef4444";
                const on = a.warning === w;
                return (
                  <button
                    key={w}
                    onClick={() => setA({ ...a, warning: w })}
                    style={{
                      flex: 1,
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: `1px solid ${on ? c : border}`,
                      background: on ? c : "transparent",
                      color: on ? "#fff" : fg,
                      cursor: "pointer",
                      textTransform: "capitalize",
                    }}
                  >
                    {w}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Lean Wastes">
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {(Object.keys(WASTE_LABELS) as WasteKey[]).map((w) => {
                const on = a.wastes.includes(w);
                return (
                  <button
                    key={w}
                    onClick={() => toggleWaste(w)}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 999,
                      border: `1px solid ${on ? "#ef4444" : border}`,
                      background: on ? "#ef444422" : "transparent",
                      color: on ? "#ef4444" : fg,
                      cursor: "pointer",
                      fontSize: 12,
                    }}
                  >
                    {WASTE_LABELS[w]}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Connects To (Flow)">
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 4,
                maxHeight: 160,
                overflowY: "auto",
                border: `1px solid ${border}`,
                borderRadius: 8,
                padding: 8,
              }}
            >
              {state.activities
                .filter((x) => x.id !== a.id)
                .map((x) => (
                  <label
                    key={x.id}
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "center",
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={a.flow.includes(x.id)}
                      onChange={() => toggleFlow(x.id)}
                    />
                    {x.name}
                    <span style={{ color: muted, fontSize: 11 }}>
                      ({state.types.find((t) => t.id === x.typeId)?.name})
                    </span>
                  </label>
                ))}
              {state.activities.length <= 1 && (
                <div style={{ color: muted, fontSize: 12 }}>
                  Add more activities to define flow.
                </div>
              )}
            </div>
          </Field>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8 }}>
            <button
              onClick={() => onDelete(a.id)}
              style={{
                ...btn(border, fg),
                color: "#ef4444",
                borderColor: "#ef4444",
              }}
            >
              Delete
            </button>
            <button onClick={() => onSave(a)} style={btnPrimary()}>
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <label style={{ fontSize: 12, fontWeight: 500, opacity: 0.8 }}>{label}</label>
      {children}
    </div>
  );
}

// ---------- Reports ----------
function ReportsTab({
  state,
  card,
  border,
  muted,
  fg,
}: {
  state: AppState;
  card: string;
  border: string;
  muted: string;
  fg: string;
}) {
  const avgTime = useMemo(() => {
    const arr = state.activities.map((a) => a.metrics.time);
    return arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0;
  }, [state.activities]);

  const bottlenecks = state.activities.filter(
    (a) =>
      a.warning === "red" ||
      a.metrics.efficiency < 50 ||
      a.metrics.time > avgTime * 1.5
  );

  const wasteCount: Record<WasteKey, number> = {
    transport: 0,
    inventory: 0,
    motion: 0,
    waiting: 0,
    overproduction: 0,
    overprocessing: 0,
    defects: 0,
  };
  state.activities.forEach((a) =>
    a.wastes.forEach((w) => (wasteCount[w] += 1))
  );

  const totalCost = state.activities.reduce((s, a) => s + a.metrics.cost, 0);
  const totalTime = state.activities.reduce((s, a) => s + a.metrics.time, 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4,1fr)",
          gap: 12,
        }}
      >
        <Stat label="Activities" value={state.activities.length} card={card} border={border} muted={muted} />
        <Stat label="Total time (h)" value={totalTime} card={card} border={border} muted={muted} />
        <Stat label="Total cost ($)" value={totalCost} card={card} border={border} muted={muted} />
        <Stat label="Bottlenecks" value={bottlenecks.length} card={card} border={border} muted={muted} accent="#ef4444" />
      </div>

      <section style={panel(card, border)}>
        <h2 style={h2()}>Bottlenecks</h2>
        {bottlenecks.length === 0 ? (
          <div style={{ color: muted, fontSize: 13 }}>None detected.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {bottlenecks.map((b) => (
              <div
                key={b.id}
                style={{
                  padding: 10,
                  border: `1px solid ${border}`,
                  borderLeft: "3px solid #ef4444",
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                <strong>{b.name}</strong>
                <div style={{ color: muted, fontSize: 12, marginTop: 4 }}>
                  Efficiency {b.metrics.efficiency}% · Time {b.metrics.time}h ·
                  Status {b.warning}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section style={panel(card, border)}>
        <h2 style={h2()}>Lean Waste Frequency</h2>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {(Object.keys(wasteCount) as WasteKey[]).map((w) => {
            const max = Math.max(1, ...Object.values(wasteCount));
            const pct = (wasteCount[w] / max) * 100;
            return (
              <div key={w} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ width: 120, fontSize: 13 }}>{WASTE_LABELS[w]}</div>
                <div
                  style={{
                    flex: 1,
                    height: 10,
                    background: border,
                    borderRadius: 999,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: "100%",
                      background: "#ef4444",
                    }}
                  />
                </div>
                <div style={{ width: 28, textAlign: "right", fontSize: 13 }}>
                  {wasteCount[w]}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section style={panel(card, border)}>
        <h2 style={h2()}>Flow Map</h2>
        <FlowMap state={state} muted={muted} border={border} fg={fg} />
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  card,
  border,
  muted,
  accent,
}: {
  label: string;
  value: number;
  card: string;
  border: string;
  muted: string;
  accent?: string;
}) {
  return (
    <div style={{ ...panel(card, border), padding: 14 }}>
      <div style={{ fontSize: 12, color: muted }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color: accent || "inherit" }}>
        {value}
      </div>
    </div>
  );
}

function FlowMap({
  state,
  muted,
  border,
  fg,
}: {
  state: AppState;
  muted: string;
  border: string;
  fg: string;
}) {
  if (state.activities.length === 0)
    return <div style={{ color: muted, fontSize: 13 }}>No activities yet.</div>;

  const cols = state.types.map((t) =>
    state.activities.filter((a) => a.typeId === t.id)
  );
  const colW = 200;
  const rowH = 60;
  const width = Math.max(1, state.types.length) * colW + 40;
  const height = Math.max(...cols.map((c) => c.length), 1) * rowH + 40;

  const positions = new Map<string, { x: number; y: number }>();
  cols.forEach((items, ci) => {
    items.forEach((a, ri) => {
      positions.set(a.id, { x: 20 + ci * colW + 80, y: 30 + ri * rowH });
    });
  });

  return (
    <div style={{ overflowX: "auto" }}>
      <svg width={width} height={height} style={{ background: "transparent" }}>
        {state.activities.flatMap((a) =>
          a.flow.map((tid) => {
            const from = positions.get(a.id);
            const to = positions.get(tid);
            if (!from || !to) return null;
            return (
              <line
                key={a.id + tid}
                x1={from.x + 70}
                y1={from.y}
                x2={to.x - 70}
                y2={to.y}
                stroke="#6366f1"
                strokeWidth={1.5}
                markerEnd="url(#arr)"
              />
            );
          })
        )}
        <defs>
          <marker
            id="arr"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#6366f1" />
          </marker>
        </defs>
        {state.activities.map((a) => {
          const p = positions.get(a.id);
          if (!p) return null;
          const c =
            a.warning === "green"
              ? "#10b981"
              : a.warning === "yellow"
                ? "#f59e0b"
                : "#ef4444";
          return (
            <g key={a.id} transform={`translate(${p.x - 70},${p.y - 18})`}>
              <rect
                width={140}
                height={36}
                rx={8}
                fill="transparent"
                stroke={border}
              />
              <circle cx={12} cy={18} r={5} fill={c} />
              <text x={24} y={22} fontSize={12} fill={fg}>
                {a.name.length > 18 ? a.name.slice(0, 17) + "…" : a.name}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---------- shared styles ----------
function panel(card: string, border: string): React.CSSProperties {
  return {
    background: card,
    border: `1px solid ${border}`,
    borderRadius: 12,
    padding: 18,
  };
}
function h2(): React.CSSProperties {
  return { fontSize: 16, fontWeight: 600, marginTop: 0, marginBottom: 12 };
}
function input(border: string, fg: string): React.CSSProperties {
  return {
    flex: 1,
    padding: "8px 10px",
    borderRadius: 8,
    border: `1px solid ${border}`,
    background: "transparent",
    color: fg,
    fontSize: 13,
    fontFamily: "inherit",
  };
}
function btnPrimary(): React.CSSProperties {
  return {
    padding: "8px 14px",
    borderRadius: 8,
    border: "none",
    background: "#6366f1",
    color: "#fff",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 500,
  };
}
