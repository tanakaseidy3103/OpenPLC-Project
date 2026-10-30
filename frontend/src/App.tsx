import { useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { denyReason, describeEvent, t } from "./i18n";
import type { AccessResult, Card, PlcEvent, PlcState } from "./types";
import { useLive } from "./useLive";

const UNKNOWN_CARD = "CARD-9999";

export default function App() {
  const { state, events, online } = useLive();
  const [error, setError] = useState<string | null>(null);

  const run = async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setError(null);
    try {
      return await action();
    } catch (e) {
      setError(`${t("requestFailed")}: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden text-sm">
      <Header state={state} online={online} />
      <div className="flex min-h-0 flex-1">
        <Sidebar state={state} online={online} />
        <main className="flex min-w-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto p-4 xl:grid-cols-[1fr_340px]">
            <div className="flex flex-col gap-4">
              <GateView state={state} />
              <IoTable state={state} />
            </div>
            <ControlPanel state={state} run={run} error={error} />
          </div>
          <EventLog events={events} />
        </main>
      </div>
    </div>
  );
}

function Header({ state, online }: { state: PlcState | null; online: boolean }) {
  const sim = state?.mode === "simulation";
  return (
    <header className="flex flex-wrap items-center gap-3 border-b border-zinc-800 bg-zinc-900 px-4 py-2">
      <div className="font-semibold tracking-wide">
        AI PLC Studio <span className="font-normal text-zinc-400">· {t("appSubtitle")}</span>
      </div>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        {state && (
          <span
            data-testid="mode-badge"
            className={`rounded px-2 py-1 text-xs font-semibold ${
              sim ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/40" : "bg-red-500/15 text-red-300 ring-1 ring-red-500/40"
            }`}
          >
            {sim ? "MODO SIMULAÇÃO" : "MODO OPENPLC"} — {state.mode_label}
          </span>
        )}
        <span className={`flex items-center gap-1.5 text-xs ${online ? "text-emerald-400" : "text-red-400"}`}>
          <Dot on={online} color={online ? "bg-emerald-400" : "bg-red-500"} />
          {online ? t("online") : t("reconnecting")}
        </span>
      </div>
    </header>
  );
}

function Sidebar({ state, online }: { state: PlcState | null; online: boolean }) {
  const devices: [string, boolean | undefined][] = [
    [t("gate"), state?.outputs.GATE_UNLOCK],
    [t("rfidReader"), state?.inputs.RFID_AUTHORIZED],
    [t("passageSensor"), state?.inputs.PASSAGE_SENSOR],
    [t("emergencyButton"), state?.inputs.EMERGENCY_ACTIVE],
  ];
  return (
    <aside className="hidden w-56 shrink-0 flex-col gap-5 border-r border-zinc-800 bg-zinc-900/60 p-3 md:flex">
      <section>
        <h2 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">{t("project")}</h2>
        <div className="rounded bg-zinc-800/70 px-2 py-1.5">
          plc/catraca
          <div className="text-xs text-zinc-500">main.st · task0 T#20ms</div>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-xs uppercase tracking-wider text-zinc-500">{t("devices")}</h2>
        <ul className="flex flex-col gap-1">
          {devices.map(([name, active]) => (
            <li key={name} className="flex items-center justify-between rounded px-2 py-1.5 hover:bg-zinc-800/60">
              {name}
              <Dot on={!!active} color={!online ? "bg-zinc-600" : active ? "bg-emerald-400" : "bg-zinc-500"} />
            </li>
          ))}
        </ul>
      </section>
      <p className="mt-auto text-xs leading-relaxed text-zinc-500">{t("safetyNote")}</p>
    </aside>
  );
}

function GateView({ state }: { state: PlcState | null }) {
  const open = state?.outputs.GATE_UNLOCK;
  const emergency = state?.inputs.EMERGENCY_ACTIVE;
  const [label, tone] =
    state === null
      ? [t("gateUnknown"), "border-zinc-700 text-zinc-400"]
      : open
        ? [t("gateOpen"), "border-emerald-500/60 text-emerald-300 shadow-[0_0_40px_-10px] shadow-emerald-500/50"]
        : [t("gateClosed"), "border-red-500/50 text-red-300"];
  return (
    <Panel title={t("gate")}>
      <div className="flex flex-wrap items-center gap-6">
        <svg viewBox="0 0 120 80" className="h-28 w-40" aria-hidden>
          <rect x="8" y="10" width="16" height="62" rx="3" className="fill-zinc-700" />
          <rect x="96" y="10" width="16" height="62" rx="3" className="fill-zinc-700" />
          <rect
            x="24" y="36" width="72" height="8" rx="4"
            className={`origin-[24px_40px] transition-transform duration-500 ${
              state === null ? "fill-zinc-600" : open ? "-rotate-90 fill-emerald-400" : "fill-red-400"
            }`}
          />
        </svg>
        <div className={`rounded-lg border-2 px-6 py-4 text-center ${tone}`} data-testid="gate-state">
          <div className="text-xs uppercase tracking-widest text-zinc-500">GATE_UNLOCK</div>
          <div className="text-3xl font-bold tracking-wider">{label}</div>
        </div>
        {emergency && (
          <div className="animate-pulse rounded border border-red-500 bg-red-500/15 px-3 py-2 font-semibold text-red-300">
            ⚠ EMERGENCY_ACTIVE
          </div>
        )}
      </div>
    </Panel>
  );
}

function IoTable({ state }: { state: PlcState | null }) {
  const rows = (vars: Record<string, boolean> | undefined, kind: string) =>
    Object.entries(vars ?? {}).map(([name, value]) => (
      <tr key={name} className="border-t border-zinc-800">
        <td className="py-1.5 font-mono">{name}</td>
        <td className="text-zinc-500">{kind}</td>
        <td className="text-zinc-500">BOOL</td>
        <td className="text-right">
          <span className={`inline-flex items-center gap-1.5 font-mono ${value ? "text-emerald-300" : "text-zinc-400"}`}>
            <Dot on={value} color={value ? "bg-emerald-400" : "bg-zinc-600"} /> {value ? "TRUE" : "FALSE"}
          </span>
        </td>
      </tr>
    ));
  return (
    <Panel title={t("plcIo")}>
      {state === null ? (
        <p className="text-zinc-500">{t("offline")}</p>
      ) : (
        <table className="w-full">
          <tbody>
            {rows(state.inputs, t("inputs"))}
            {rows(state.outputs, t("outputs"))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

function ControlPanel(props: {
  state: PlcState | null;
  run: <T>(action: () => Promise<T>) => Promise<T | undefined>;
  error: string | null;
}) {
  const { state, run, error } = props;
  const [cards, setCards] = useState<Card[]>([]);
  const [cardId, setCardId] = useState("CARD-0001");
  const [last, setLast] = useState<AccessResult | null>(null);
  const disabled = state === null || !state.connected;

  useEffect(() => {
    api.cards().then(setCards, () => setCards([]));
  }, [state === null]); // recarrega ao reconectar

  const emergency = state?.inputs.EMERGENCY_ACTIVE ?? false;
  return (
    <Panel title={t("controlPanel")}>
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-xs text-zinc-400">
          {t("card")}
          <select
            value={cardId}
            onChange={(e) => setCardId(e.target.value)}
            className="rounded border border-zinc-700 bg-zinc-800 px-2 py-1.5 text-sm text-zinc-100"
          >
            {cards.map((c) => (
              <option key={c.card_id} value={c.card_id}>
                {c.card_id} — {c.holder} {c.authorized ? "✓" : "✗"}
              </option>
            ))}
            <option value={UNKNOWN_CARD}>{UNKNOWN_CARD} — não cadastrado ?</option>
          </select>
        </label>
        <Button disabled={disabled} onClick={async () => setLast((await run(() => api.swipe(cardId))) ?? null)}>
          📇 {t("swipe")}
        </Button>
        <Button disabled={disabled} onClick={() => run(api.passage)}>
          🚶 {t("passage")}
        </Button>
        <Button disabled={disabled} danger={!emergency} onClick={() => run(() => api.emergency(!emergency))}>
          {emergency ? t("emergencyOff") : `⛔ ${t("emergencyOn")}`}
        </Button>

        {last && (
          <div
            data-testid="last-access"
            className={`rounded border px-3 py-2 ${
              last.granted ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300" : "border-red-500/50 bg-red-500/10 text-red-300"
            }`}
          >
            <div className="text-xs text-zinc-400">{t("lastAccess")} · {last.card_id}</div>
            <div className="font-semibold">{last.granted ? t("granted") : t("denied")}</div>
            {last.reason && <div className="text-xs">{denyReason(last.reason)}</div>}
          </div>
        )}
        {error && <p className="rounded bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}
      </div>
    </Panel>
  );
}

function EventLog({ events }: { events: PlcEvent[] }) {
  const tone: Record<PlcEvent["kind"], string> = {
    access: "text-sky-300",
    gate: "text-emerald-300",
    emergency: "text-red-300",
    passage: "text-violet-300",
  };
  return (
    <section className="h-52 shrink-0 overflow-auto border-t border-zinc-800 bg-zinc-900/80 px-4 py-2 font-mono text-xs">
      <h2 className="sticky top-0 mb-1 bg-zinc-900/80 py-1 font-sans text-xs uppercase tracking-wider text-zinc-500">
        {t("events")} ({events.length})
      </h2>
      {events.length === 0 && <p className="text-zinc-500">{t("noEvents")}</p>}
      {events.map((e) => (
        <div key={e.id} className="flex gap-3 py-0.5">
          <span className="text-zinc-500">{new Date(e.ts * 1000).toLocaleTimeString("pt-BR")}</span>
          <span className={`w-20 ${tone[e.kind]}`}>{e.kind}</span>
          <span>{describeEvent(e)}</span>
        </div>
      ))}
    </section>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-900/70 p-4">
      <h2 className="mb-3 text-xs uppercase tracking-wider text-zinc-500">{title}</h2>
      {children}
    </section>
  );
}

function Button(props: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      className={`rounded px-3 py-2 text-left font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
        props.danger ? "bg-red-600/80 hover:bg-red-600" : "bg-zinc-800 hover:bg-zinc-700"
      }`}
    >
      {props.children}
    </button>
  );
}

function Dot({ on, color }: { on: boolean; color: string }) {
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${color} ${on ? "shadow-[0_0_8px] shadow-current" : ""}`} />;
}
