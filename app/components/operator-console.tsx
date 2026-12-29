"use client";

import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  Check,
  CheckCircle2,
  CircleDot,
  CircleHelp,
  CircleX,
  ClipboardList,
  Clock3,
  FilePlus2,
  Hand,
  Layers3,
  LifeBuoy,
  LoaderCircle,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type {
  AuditEvent,
  Contributor,
  Expertise,
  Priority,
  RoutingMode,
  StateResponse,
  Task,
  TaskStatus,
} from "@/lib/types";

const expertiseLabels: Record<Expertise, string> = {
  finance: "Finance",
  healthcare: "Healthcare",
  "data-analysis": "Data analysis",
  operations: "Operations",
};

const modeOptions: { value: RoutingMode; label: string; detail: string }[] = [
  { value: "NORMAL", label: "Normal", detail: "5–20 sec · 20% may stall" },
  { value: "INSTANT", label: "Instant", detail: "2 sec · match if available" },
  { value: "FORCE_HANG", label: "Force hang", detail: "Never returns" },
  { value: "FORCE_NO_MATCH", label: "Force no match", detail: "3 sec · no assignment" },
];

const statusStyles: Record<TaskStatus, string> = {
  CREATED: "bg-slate-100 text-slate-600 ring-slate-200",
  ROUTING: "bg-amber-50 text-amber-700 ring-amber-200",
  ASSIGNED: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  NO_MATCH: "bg-orange-50 text-orange-700 ring-orange-200",
  DECLINED: "bg-rose-50 text-rose-700 ring-rose-200",
  FAILED: "bg-rose-50 text-rose-700 ring-rose-200",
  COMPLETED: "bg-slate-100 text-slate-500 ring-slate-200",
};

const priorityStyles: Record<Priority, string> = {
  LOW: "bg-slate-100 text-slate-600",
  MEDIUM: "bg-blue-50 text-blue-700",
  HIGH: "bg-rose-50 text-rose-700",
};

type FilterKey = "ALL" | "ROUTING" | "RECOVERY" | "ACTIVE";
type ContributorAction = "ACCEPT" | "DECLINE" | "FAIL" | "COMPLETE";
type PostResult = { ok: true } | { ok: false; error: string };
const EMPTY_TASKS: Task[] = [];
const EMPTY_CONTRIBUTORS: Contributor[] = [];
const REQUEST_TIMEOUT_MS = 15_000;

function elapsedLabel(timestamp: string, now: number, ago = false): string {
  const seconds = Math.max(0, Math.floor((now - new Date(timestamp).getTime()) / 1000));
  const duration =
    seconds < 60
      ? `${seconds}s`
      : seconds < 3600
        ? `${Math.floor(seconds / 60)}m ${seconds % 60}s`
        : `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  return ago ? `${duration} ago` : duration;
}

function prettyDate(timestamp: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

function contributorName(contributors: Contributor[], id: string | null): string {
  return contributors.find((person) => person.id === id)?.name ?? "Unassigned";
}

function StatusBadge({ status }: { status: TaskStatus }) {
  const Icon =
    status === "ROUTING"
      ? LoaderCircle
      : status === "ACTIVE"
        ? Activity
        : status === "ASSIGNED"
          ? CircleDot
          : status === "NO_MATCH" || status === "DECLINED" || status === "FAILED"
            ? CircleX
            : status === "COMPLETED"
              ? CheckCircle2
              : CircleDot;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold tracking-wide ring-1 ring-inset ${statusStyles[status]}`}>
      <Icon className={`h-3.5 w-3.5 ${status === "ROUTING" ? "animate-spin" : ""}`} />
      {status.replace("_", " ")}
    </span>
  );
}

function ExpertiseBadge({ value }: { value: Expertise }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600">
      {expertiseLabels[value]}
    </span>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled = false,
  variant = "primary",
  className = "",
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "quiet" | "danger";
  className?: string;
}) {
  const styles = {
    primary: "bg-indigo-600 text-white shadow-sm hover:bg-indigo-700",
    secondary: "border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50",
    quiet: "text-slate-600 hover:bg-slate-100",
    danger: "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50",
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label="Close dialog">
            <X className="h-4 w-4" />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function AuditEntry({
  event,
  last,
}: {
  event: AuditEvent;
  last: boolean;
}) {
  const actorStyle =
    event.actor === "SYSTEM"
      ? "bg-slate-100 text-slate-600"
      : event.actor === "OPERATOR"
        ? "bg-indigo-50 text-indigo-700"
        : "bg-emerald-50 text-emerald-700";
  return (
    <div className="relative flex gap-3 pb-6 last:pb-0">
      {!last && <span className="absolute left-[13px] top-7 h-[calc(100%-14px)] w-px bg-slate-200" />}
      <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${actorStyle}`}>
        {event.actor === "SYSTEM" ? <Workflow className="h-3.5 w-3.5" /> : event.actor === "OPERATOR" ? <Hand className="h-3.5 w-3.5" /> : <Users className="h-3.5 w-3.5" />}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${actorStyle}`}>{event.actor}</span>
          <span className="text-[11px] font-semibold tracking-wide text-slate-800">{event.action.replaceAll("_", " ")}</span>
          <time className="ml-auto text-[10px] text-slate-400">{prettyDate(event.timestamp)}</time>
        </div>
        <p className="mt-1.5 text-xs leading-5 text-slate-600">{event.details}</p>
        {event.warnings?.map((warning) => (
          <p key={warning} className="mt-2 flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-[11px] leading-4 text-amber-800">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
            {warning}
          </p>
        ))}
      </div>
    </div>
  );
}

export default function OperatorConsole() {
  const [state, setState] = useState<StateResponse | null>(null);
  const [now, setNow] = useState(0);
  const [mode, setMode] = useState<RoutingMode>("NORMAL");
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [query, setQuery] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [interveningTaskId, setInterveningTaskId] = useState<string | null>(null);
  const [actionDialog, setActionDialog] = useState<{ task: Task; action: ContributorAction } | null>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshState(): Promise<void> {
    const response = await fetch("/api/state", {
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = (await response.json()) as StateResponse & { error?: string };
    if (!response.ok) throw new Error(data.error ?? "Could not load the operator state.");
    setState(data);
  }

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/state", {
          cache: "no-store",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        const data = (await response.json()) as StateResponse & { error?: string };
        if (!response.ok) throw new Error(data.error ?? "Could not load the operator state.");
        if (!cancelled) {
          setState(data);
          setNow(Date.now());
          setConnectionError(false);
          setError("");
        }
      } catch {
        if (!cancelled) {
          setConnectionError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    const poll = window.setInterval(() => void load(), 1_500);
    const clock = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, []);

  async function post(
    url: string,
    body: Record<string, unknown> = {},
    successMessage?: string,
  ): Promise<PostResult> {
    setPending(true);
    setError("");
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The operation could not be completed.");
      void refreshState().catch(() => setConnectionError(true));
      setNotice(successMessage ?? "Changes saved.");
      window.setTimeout(() => setNotice(""), 3_500);
      return { ok: true };
    } catch (requestError) {
      let message: string;
      if (requestError instanceof TypeError) {
        setConnectionError(true);
        setError("");
        message = "Could not reach the server. Please try again when it reconnects.";
      } else {
        message = requestError instanceof Error ? requestError.message : "The operation could not be completed.";
        setError(message);
      }
      return { ok: false, error: message };
    } finally {
      setPending(false);
    }
  }

  const tasks = state?.tasks ?? EMPTY_TASKS;
  const contributors = state?.contributors ?? EMPTY_CONTRIBUTORS;
  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
  const taskForIntervention = tasks.find((task) => task.id === interveningTaskId) ?? null;
  const counts = useMemo(() => {
    const isRecovery = (task: Task) => ["DECLINED", "FAILED", "NO_MATCH"].includes(task.status);
    return {
      total: tasks.length,
      routing: tasks.filter((task) => task.status === "ROUTING").length,
      stalled: tasks.filter(
        (task) =>
          task.status === "ROUTING" &&
          task.routingStartedAt !== null &&
          now - new Date(task.routingStartedAt).getTime() > 15_000,
      ).length,
      recovery: tasks.filter(isRecovery).length,
      active: tasks.filter((task) => task.status === "ACTIVE" || task.status === "ASSIGNED").length,
      available: contributors.filter((contributor) => contributor.activeTaskId === null).length,
    };
  }, [contributors, now, tasks]);

  const visibleTasks = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return tasks.filter((task) => {
      if (filter === "ROUTING" && task.status !== "ROUTING") return false;
      if (filter === "RECOVERY" && !["NO_MATCH", "DECLINED", "FAILED"].includes(task.status)) return false;
      if (filter === "ACTIVE" && !["ASSIGNED", "ACTIVE"].includes(task.status)) return false;
      if (!normalized) return true;
      return `${task.id} ${task.title} ${task.description} ${task.requiredExpertise} ${task.status}`
        .toLowerCase()
        .includes(normalized);
    });
  }, [filter, query, tasks]);

  async function resetDemo(): Promise<void> {
    if (!window.confirm("Reset all tasks, contributors, and audit history to the demo seed data?")) return;
    const result = await post("/api/reset", {}, "Demo data reset.");
    if (result.ok) {
      setSelectedTaskId(null);
      setNotice("Demo data reset.");
    }
  }

  async function routeTask(task: Task): Promise<void> {
    await post(`/api/tasks/${task.id}/route`, { mode }, `Routing started for ${task.id}.`);
  }

  async function runContributorAction(
    task: Task,
    action: ContributorAction,
    reason = "",
  ): Promise<void> {
    const result = await post(
      `/api/tasks/${task.id}/contributor-action`,
      { action, reason },
      action === "ACCEPT"
        ? "Assignment accepted."
        : action === "COMPLETE"
          ? "Task marked complete."
          : "Task released for recovery.",
    );
    if (result.ok) setActionDialog(null);
  }

  const filters: { key: FilterKey; label: string; count: number }[] = [
    { key: "ALL", label: "All", count: counts.total },
    { key: "ROUTING", label: "Routing / stalled", count: counts.routing },
    { key: "RECOVERY", label: "Needs recovery", count: counts.recovery },
    { key: "ACTIVE", label: "Active", count: counts.active },
  ];

  return (
    <div className="min-h-screen bg-[#f6f7fb] text-slate-900">
      <div className="flex min-h-screen">
        <aside className="hidden w-[226px] shrink-0 flex-col border-r border-slate-200/80 bg-white px-4 py-5 lg:flex">
          <div className="flex items-center gap-3 px-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
              <Workflow className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[14px] font-bold tracking-tight text-slate-900">Relay ops</p>
              <p className="text-[10px] font-medium tracking-wide text-slate-400">TASK ROUTING CONSOLE</p>
            </div>
          </div>
          <div className="mt-9 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Workspace</div>
          <nav className="mt-2 space-y-1">
            <a href="#task-operations" className="flex h-10 w-full items-center gap-3 rounded-lg bg-indigo-50 px-3 text-left text-xs font-semibold text-indigo-700">
              <Layers3 className="h-4 w-4" /> Task operations
              <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-600" />
            </a>
            <a href="#contributors" className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-xs font-medium text-slate-500 transition hover:bg-slate-50 hover:text-slate-800">
              <Users className="h-4 w-4" /> Contributors
            </a>
          </nav>
          <div className="mt-auto">
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3.5">
              <div className="flex items-center gap-2 text-indigo-700">
                <ShieldCheck className="h-4 w-4" />
                <span className="text-[11px] font-semibold">Operator safeguards</span>
              </div>
              <p className="mt-2 text-[11px] leading-[1.55] text-slate-600">
                Every assignment is audited. Stale routing responses can’t override your decisions.
              </p>
              <div className="mt-3 flex items-center gap-1.5 text-[10px] font-medium text-emerald-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> State persisted locally
              </div>
            </div>
            <div className="mt-4 flex items-center gap-3 border-t border-slate-100 px-2 pt-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold text-slate-600">OP</div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-800">Operations desk</p>
                <p className="text-[10px] text-slate-400">Workspace operator</p>
              </div>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-[66px] items-center justify-between border-b border-slate-200/80 bg-white/95 px-5 backdrop-blur md:px-8">
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white lg:hidden"><Workflow className="h-4 w-4" /></div>
              <div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400">
                  <span>Workspace</span><span>/</span><span className="font-medium text-slate-600">Task operations</span>
                </div>
                <p className="mt-0.5 text-[13px] font-semibold text-slate-800">Operator console</p>
              </div>
            </div>
            <div className="flex items-center gap-2 md:gap-3">
              {connectionError ? (
                <div role="status" aria-live="polite" className="flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1.5">
                  <RefreshCw className="h-3 w-3 animate-spin text-amber-600" />
                  <span className="text-[10px] font-semibold text-amber-700">Reconnecting...</span>
                </div>
              ) : (
                <div className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 sm:flex">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700">Live · 1.5s sync</span>
                </div>
              )}
              <span className="hidden h-6 w-px bg-slate-200 sm:block" />
              <span className="hidden text-[11px] tabular-nums text-slate-500 sm:block">
                {new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(now)}
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-700">OP</div>
            </div>
          </header>

          <div className="mx-auto max-w-[1500px] px-5 pb-12 pt-7 md:px-8">
            <div className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end">
              <div>
                <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-indigo-600">
                  <Sparkles className="h-3.5 w-3.5" /> Human-in-the-loop operations
                </div>
                <h1 className="text-[26px] font-semibold tracking-[-0.04em] text-slate-900">Task routing</h1>
                <p className="mt-1.5 text-[13px] text-slate-500">
                  Monitor assignments, resolve stalled routes, and keep work moving.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
                  <Zap className="h-4 w-4 text-indigo-500" />
                  <span className="text-[11px] font-semibold text-slate-600">Simulation</span>
                  <select value={mode} onChange={(event) => setMode(event.target.value as RoutingMode)} className="max-w-[135px] cursor-pointer border-0 bg-transparent py-0 pl-0 text-[11px] font-semibold text-slate-900 outline-none focus:ring-0">
                    {modeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </div>
                <PrimaryButton variant="secondary" onClick={() => void resetDemo()} disabled={pending}>
                  <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
                </PrimaryButton>
                <PrimaryButton onClick={() => setCreating(true)} disabled={pending}>
                  <Plus className="h-4 w-4" /> New task
                </PrimaryButton>
              </div>
            </div>
            <div className="mt-2 text-right text-[10px] text-slate-400">
              {modeOptions.find((option) => option.value === mode)?.detail}
            </div>

            {error && (
              <div className="mt-5 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
                <CircleHelp className="h-4 w-4 shrink-0" /> {error}
                <button className="ml-auto text-rose-500 hover:text-rose-800" onClick={() => setError("")}><X className="h-4 w-4" /></button>
              </div>
            )}
            {notice && (
              <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-xl">
                <Check className="h-4 w-4 text-emerald-400" /> {notice}
              </div>
            )}

            <section className="mt-7 grid grid-cols-2 gap-3 xl:grid-cols-5">
              <KpiCard icon={<ClipboardList className="h-4 w-4" />} label="Total tasks" value={counts.total} caption="Across all states" color="indigo" />
              <KpiCard icon={<Radio className="h-4 w-4" />} label="Routing / stalled" value={counts.routing} caption={counts.stalled ? `${counts.stalled} slow · review now` : "Engine activity"} color={counts.stalled ? "amber" : "blue"} alert={counts.stalled > 0} />
              <KpiCard icon={<LifeBuoy className="h-4 w-4" />} label="Needs recovery" value={counts.recovery} caption="Declined · failed · no match" color={counts.recovery ? "rose" : "slate"} />
              <KpiCard icon={<Activity className="h-4 w-4" />} label="Active / assigned" value={counts.active} caption="Work in progress" color="emerald" />
              <KpiCard icon={<Users className="h-4 w-4" />} label="Available people" value={counts.available} caption={`of ${contributors.length} contributors`} color="violet" />
            </section>

            <section id="task-operations" className="mt-7 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="border-b border-slate-100 px-5 py-4 md:px-6">
                <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><ArrowDownUp className="h-4 w-4" /></div>
                    <div>
                      <h2 className="text-sm font-semibold tracking-tight text-slate-900">Task operations board</h2>
                      <p className="mt-0.5 text-[11px] text-slate-400">Live status and operator actions for every task</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex h-9 min-w-[190px] items-center gap-2 rounded-lg border border-slate-200 px-3 text-slate-400 focus-within:border-indigo-300 focus-within:ring-2 focus-within:ring-indigo-100">
                      <Search className="h-3.5 w-3.5 shrink-0" />
                      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks…" className="w-full border-0 bg-transparent p-0 text-xs text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                    </label>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {filters.map((item) => (
                    <button key={item.key} onClick={() => setFilter(item.key)} className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${filter === item.key ? "bg-indigo-600 text-white shadow-sm" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                      {item.label}
                      <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${filter === item.key ? "bg-white/15 text-white" : "bg-white text-slate-500"}`}>{item.count}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[1020px] border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-50/75 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      <th className="px-5 py-3 font-semibold md:px-6">Task / expertise</th>
                      <th className="px-3 py-3 font-semibold">Priority</th>
                      <th className="px-3 py-3 font-semibold">Status</th>
                      <th className="px-3 py-3 font-semibold">Owner</th>
                      <th className="px-3 py-3 font-semibold">Timing</th>
                      <th className="px-5 py-3 text-right font-semibold md:px-6">Operations</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan={6} className="px-6 py-16 text-center text-xs text-slate-400"><LoaderCircle className="mx-auto mb-2 h-5 w-5 animate-spin text-indigo-500" />Connecting to local task state…</td></tr>
                    ) : visibleTasks.length === 0 ? (
                      <tr><td colSpan={6} className="px-6 py-16 text-center text-xs text-slate-400"><Search className="mx-auto mb-2 h-5 w-5" />No tasks match this view.</td></tr>
                    ) : visibleTasks.map((task) => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        contributors={contributors}
                        now={now}
                        disabled={pending}
                        onInspect={() => setSelectedTaskId(task.id)}
                        onRoute={() => void routeTask(task)}
                        onIntervene={() => setInterveningTaskId(task.id)}
                        onAction={(action) => {
                          if (action === "ACCEPT" || action === "COMPLETE") void runContributorAction(task, action);
                          else setActionDialog({ task, action });
                        }}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
              <footer className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-5 py-3 text-[10px] text-slate-400 md:px-6">
                <span>Showing <strong className="font-semibold text-slate-600">{visibleTasks.length}</strong> of <strong className="font-semibold text-slate-600">{tasks.length}</strong> tasks</span>
                <span className="flex items-center gap-1.5"><RefreshCw className="h-3 w-3" /> Auto-refreshing every 1.5 seconds</span>
              </footer>
            </section>

            <section id="contributors" className="mt-6 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:px-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Users className="h-4 w-4" /></div>
                  <div>
                    <h2 className="text-sm font-semibold tracking-tight text-slate-900">Contributor roster</h2>
                    <p className="mt-0.5 text-[11px] text-slate-400">Expertise and live assignment capacity</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {counts.available} available <span className="mx-1 text-slate-300">·</span> {contributors.length - counts.available} busy
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {contributors.map((contributor) => {
                  const busy = contributor.activeTaskId !== null;
                  return (
                    <div key={contributor.id} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className={`flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold ${busy ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                          {contributor.name.split(" ").map((part) => part[0]).join("")}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-800">{contributor.name}</p>
                          <p className={`mt-0.5 flex items-center gap-1 text-[10px] font-medium ${busy ? "text-amber-700" : "text-emerald-700"}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${busy ? "bg-amber-500" : "bg-emerald-500"}`} />
                            {busy ? `Busy · ${contributor.activeTaskId}` : "Available"}
                          </p>
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {contributor.expertise.map((expertise) => <ExpertiseBadge key={expertise} value={expertise} />)}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </main>
      </div>

      {creating && (
        <CreateTaskModal
          mode={mode}
          pending={pending}
          onClose={() => setCreating(false)}
          onSubmit={async (form, autoRoute) => {
            const result = await post("/api/tasks", { ...form, autoRoute, mode }, autoRoute ? "Task created and routing started." : "Draft task saved.");
            if (result.ok) {
              setCreating(false);
              return null;
            }
            return result.error;
          }}
        />
      )}
      {taskForIntervention && (
        <InterventionModal
          task={taskForIntervention}
          contributors={contributors}
          pending={pending}
          onClose={() => setInterveningTaskId(null)}
          onAssign={async (contributorId, note) => {
            const ok = await post(`/api/tasks/${taskForIntervention.id}/intervene`, { contributorId, note }, "Manual assignment saved.");
            if (ok) setInterveningTaskId(null);
          }}
        />
      )}
      {actionDialog && (
        <ReasonModal
          title={actionDialog.action === "DECLINE" ? "Simulate decline" : "Simulate assignment failure"}
          subtitle={`Record why ${contributorName(contributors, actionDialog.task.assigneeId)} cannot take this task.`}
          label="Reason (optional)"
          pending={pending}
          submitLabel={actionDialog.action === "DECLINE" ? "Decline assignment" : "Record failure"}
          onClose={() => setActionDialog(null)}
          onSubmit={(reason) => void runContributorAction(actionDialog.task, actionDialog.action, reason)}
        />
      )}
      {selectedTask && (
        <TaskInspector
          task={selectedTask}
          contributors={contributors}
          now={now}
          onClose={() => setSelectedTaskId(null)}
          onIntervene={() => {
            setSelectedTaskId(null);
            setInterveningTaskId(selectedTask.id);
          }}
          onRoute={() => void routeTask(selectedTask)}
        />
      )}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  caption,
  color,
  alert = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  caption: string;
  color: "indigo" | "blue" | "amber" | "rose" | "emerald" | "violet" | "slate";
  alert?: boolean;
}) {
  const palettes = {
    indigo: "bg-indigo-50 text-indigo-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-600",
    emerald: "bg-emerald-50 text-emerald-600",
    violet: "bg-violet-50 text-violet-600",
    slate: "bg-slate-100 text-slate-500",
  };
  return (
    <div className={`rounded-xl border bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${alert ? "border-amber-200" : "border-slate-200"}`}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold text-slate-500">{label}</span>
        <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${palettes[color]}`}>{icon}</span>
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-[26px] font-semibold leading-none tracking-[-0.05em] text-slate-900">{value}</span>
        {alert && <span className="h-2 w-2 rounded-full bg-amber-500" />}
      </div>
      <p className="mt-2 truncate text-[10px] text-slate-400">{caption}</p>
    </div>
  );
}

function TaskRow({
  task,
  contributors,
  now,
  disabled,
  onInspect,
  onRoute,
  onIntervene,
  onAction,
}: {
  task: Task;
  contributors: Contributor[];
  now: number;
  disabled: boolean;
  onInspect: () => void;
  onRoute: () => void;
  onIntervene: () => void;
  onAction: (action: ContributorAction) => void;
}) {
  const routingSeconds = task.routingStartedAt
    ? (now - new Date(task.routingStartedAt).getTime()) / 1000
    : 0;
  const slow = task.status === "ROUTING" && routingSeconds > 15;
  const owner = contributors.find((contributor) => contributor.id === task.assigneeId);

  return (
    <tr onClick={onInspect} className="group cursor-pointer transition hover:bg-indigo-50/30">
      <td className="px-5 py-3.5 md:px-6">
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${task.priority === "HIGH" ? "bg-rose-50 text-rose-600" : task.priority === "MEDIUM" ? "bg-blue-50 text-blue-600" : "bg-slate-100 text-slate-500"}`}>
            {task.priority === "HIGH" ? <Zap className="h-4 w-4" /> : task.priority === "MEDIUM" ? <Activity className="h-4 w-4" /> : <ClipboardList className="h-4 w-4" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[9px] font-medium text-slate-400">{task.id}</span>
              <span className="text-[9px] text-slate-300">·</span>
              <span className="truncate text-[12px] font-semibold text-slate-800 group-hover:text-indigo-700">{task.title}</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <ExpertiseBadge value={task.requiredExpertise} />
              <span className="hidden max-w-[170px] truncate text-[10px] text-slate-400 xl:block">{task.description}</span>
            </div>
          </div>
        </div>
      </td>
      <td className="px-3 py-3.5"><span className={`rounded-md px-2 py-1 text-[9px] font-bold tracking-wide ${priorityStyles[task.priority]}`}>{task.priority}</span></td>
      <td className="px-3 py-3.5"><StatusBadge status={task.status} />{slow && <span className="mt-1 block text-[9px] font-semibold text-rose-600">Slow / Possibly stuck</span>}</td>
      <td className="px-3 py-3.5">
        {task.status === "ROUTING" ? (
          <span className="inline-flex items-center gap-1.5 text-[11px] text-amber-700"><LoaderCircle className="h-3 w-3 animate-spin" /> Searching…</span>
        ) : owner ? (
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-100 text-[8px] font-bold text-slate-600">{owner.name.split(" ").map((part) => part[0]).join("")}</span>
            <span className="text-[11px] font-medium text-slate-700">{owner.name}</span>
          </div>
        ) : <span className="text-[11px] text-slate-400">—</span>}
      </td>
      <td className="px-3 py-3.5">
        <div className="flex items-center gap-1.5 text-[10px] text-slate-500"><Clock3 className="h-3 w-3 text-slate-400" />{elapsedLabel(task.createdAt, now, true)}</div>
        {task.status === "ROUTING" && task.routingStartedAt && (
          <div className={`mt-1 text-[9px] font-semibold ${slow ? "text-rose-600" : "text-amber-600"}`}>Route · {elapsedLabel(task.routingStartedAt, now)}</div>
        )}
      </td>
      <td className="px-5 py-3.5 text-right md:px-6" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-end gap-1.5">
          {["CREATED", "NO_MATCH", "DECLINED", "FAILED"].includes(task.status) && (
            <>
              <PrimaryButton onClick={onRoute} disabled={disabled} className="h-8 px-2.5">
                <RefreshCw className="h-3 w-3" />{task.status === "CREATED" ? "Auto-route" : "Recover"}
              </PrimaryButton>
              <PrimaryButton onClick={onIntervene} disabled={disabled} variant="secondary" className="h-8 px-2.5"><Hand className="h-3 w-3" />Assign</PrimaryButton>
            </>
          )}
          {task.status === "ROUTING" && (
            <PrimaryButton onClick={onIntervene} disabled={disabled} variant="danger" className="h-8 px-2.5">
              <Hand className="h-3 w-3" />Intervene now
            </PrimaryButton>
          )}
          {task.status === "ASSIGNED" && (
            <>
              <PrimaryButton onClick={() => onAction("ACCEPT")} disabled={disabled} className="h-8 px-2.5"><Check className="h-3 w-3" />Accept</PrimaryButton>
              <PrimaryButton onClick={() => onAction("DECLINE")} disabled={disabled} variant="secondary" className="h-8 px-2.5">Decline</PrimaryButton>
              <button onClick={() => onAction("FAIL")} disabled={disabled} className="px-1.5 text-[10px] font-medium text-rose-600 hover:underline disabled:opacity-50">Fail</button>
              <button onClick={onIntervene} disabled={disabled} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50" aria-label="Reassign"><ArrowDownUp className="h-3.5 w-3.5" /></button>
            </>
          )}
          {task.status === "ACTIVE" && (
            <>
              <PrimaryButton onClick={() => onAction("COMPLETE")} disabled={disabled} variant="secondary" className="h-8 px-2.5"><CheckCircle2 className="h-3.5 w-3.5" />Complete</PrimaryButton>
              <button onClick={onIntervene} disabled={disabled} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50" aria-label="Reassign"><ArrowDownUp className="h-3.5 w-3.5" /></button>
            </>
          )}
          {task.status === "COMPLETED" && <span className="px-2 text-[10px] text-slate-400">Archived</span>}
          <button onClick={onInspect} className="rounded-md p-2 text-slate-300 opacity-0 transition hover:bg-slate-100 hover:text-slate-600 group-hover:opacity-100" aria-label="Inspect task"><ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      </td>
    </tr>
  );
}

function CreateTaskModal({
  mode,
  pending,
  onClose,
  onSubmit,
}: {
  mode: RoutingMode;
  pending: boolean;
  onClose: () => void;
  onSubmit: (form: { title: string; description: string; requiredExpertise: Expertise; priority: Priority }, autoRoute: boolean) => Promise<string | null>;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [requiredExpertise, setRequiredExpertise] = useState<Expertise>("finance");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(autoRoute: boolean) {
    if (isSubmitting || pending) return;
    if (!title.trim() || !description.trim()) {
      setFormError("Add a title and description before saving.");
      return;
    }
    setFormError("");
    setIsSubmitting(true);
    try {
      const submitError = await onSubmit(
        { title: title.trim(), description: description.trim(), requiredExpertise, priority },
        autoRoute,
      );
      if (submitError) setFormError(submitError);
    } catch (submitError) {
      setFormError(
        submitError instanceof Error
          ? submitError.message
          : "The task could not be submitted. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ModalFrame title="Create a task" subtitle="Add a piece of work to the routing queue." onClose={onClose}>
      <form className="space-y-4 px-6 py-5" onSubmit={(event) => event.preventDefault()}>
        {formError && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</p>}
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">Task title</span>
          <input maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Review weekly revenue variance" className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">Description</span>
          <textarea maxLength={1_000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the expected outcome and any useful context…" className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-xs leading-5 outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">Required expertise</span>
            <select value={requiredExpertise} onChange={(event) => setRequiredExpertise(event.target.value as Expertise)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
              {Object.entries(expertiseLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">Priority</span>
            <select value={priority} onChange={(event) => setPriority(event.target.value as Priority)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
              <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
            </select>
          </label>
        </div>
        <div className="rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2.5 text-[10px] leading-4 text-indigo-800">
          <span className="font-semibold">Routing mode: </span>{modeOptions.find((option) => option.value === mode)?.label} · {modeOptions.find((option) => option.value === mode)?.detail}
        </div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
          <PrimaryButton variant="quiet" onClick={onClose}>Cancel</PrimaryButton>
          <div className="flex flex-wrap justify-end gap-2">
            <PrimaryButton variant="secondary" disabled={pending || isSubmitting} onClick={() => void submit(false)}>{isSubmitting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <FilePlus2 className="h-3.5 w-3.5" />}Save as draft</PrimaryButton>
            <PrimaryButton disabled={pending || isSubmitting} onClick={() => void submit(true)}>{isSubmitting ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}{isSubmitting ? "Submitting…" : "Create & route"}</PrimaryButton>
          </div>
        </div>
      </form>
    </ModalFrame>
  );
}

function InterventionModal({
  task,
  contributors,
  pending,
  onClose,
  onAssign,
}: {
  task: Task;
  contributors: Contributor[];
  pending: boolean;
  onClose: () => void;
  onAssign: (contributorId: string, note: string) => Promise<void>;
}) {
  const [selectedId, setSelectedId] = useState("");
  const [note, setNote] = useState("");
  const currentContributor = task.assigneeId;
  const selectedContributor = contributors.find((contributor) => contributor.id === selectedId);
  const canSubmit = Boolean(selectedContributor) &&
    (!selectedContributor?.activeTaskId ||
      selectedContributor.activeTaskId === task.id ||
      selectedContributor.id === currentContributor);
  const outsideExpertise = selectedContributor && !selectedContributor.expertise.includes(task.requiredExpertise);
  const isRouting = task.status === "ROUTING";

  return (
    <ModalFrame title="Manual intervention" subtitle={`Choose an owner for ${task.id} · ${task.title}`} onClose={onClose}>
      <div className="px-6 py-5">
        {isRouting && (
          <div className="mb-4 flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] leading-4 text-amber-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span><strong>Routing is still in flight.</strong> Assigning now invalidates the current attempt. Any late response will be ignored and recorded in the audit trail.</span>
          </div>
        )}
        <p className="mb-3 text-[11px] font-semibold text-slate-700">Select a contributor</p>
        <div className="max-h-[310px] space-y-2 overflow-y-auto pr-1">
          {contributors.map((contributor) => {
            const matches = contributor.expertise.includes(task.requiredExpertise);
            const busy = Boolean(contributor.activeTaskId && contributor.activeTaskId !== task.id);
            const currentOwner = contributor.activeTaskId === task.id;
            return (
              <button key={contributor.id} type="button" disabled={busy} onClick={() => setSelectedId(contributor.id)} className={`flex w-full items-center gap-3 rounded-lg border p-3 text-left transition ${selectedId === contributor.id ? "border-indigo-400 bg-indigo-50/50 ring-2 ring-indigo-100" : "border-slate-200 hover:border-slate-300"} ${busy ? "cursor-not-allowed opacity-50" : ""}`}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-[10px] font-bold text-slate-600">{contributor.name.split(" ").map((part) => part[0]).join("")}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 text-xs font-semibold text-slate-800">{contributor.name}{matches ? <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700">Expertise match</span> : <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-700">Outside expertise</span>}</span>
                  <span className="mt-1 flex flex-wrap gap-1">{contributor.expertise.map((expertise) => <span key={expertise} className="text-[9px] text-slate-400">{expertiseLabels[expertise]}</span>)}</span>
                </span>
                <span className={`text-[10px] font-medium ${busy ? "text-amber-700" : "text-emerald-700"}`}>{busy ? `Busy · ${contributor.activeTaskId}` : currentOwner ? "Current owner" : "Available"}</span>
              </button>
            );
          })}
        </div>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">Operator note <span className="font-normal text-slate-400">(optional)</span></span>
          <textarea maxLength={500} rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add context for this intervention…" className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        </label>
        {outsideExpertise && (
          <p className="mt-3 flex gap-2 rounded-md bg-amber-50 px-3 py-2 text-[10px] leading-4 text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />This person does not match the required expertise. The exception will be flagged in the audit trail.
          </p>
        )}
        <div className="mt-5 flex justify-between border-t border-slate-100 pt-4">
          <PrimaryButton variant="quiet" onClick={onClose}>Cancel</PrimaryButton>
          <PrimaryButton disabled={!canSubmit || pending} onClick={() => selectedId && void onAssign(selectedId, note.trim())}><Hand className="h-3.5 w-3.5" />Assign contributor</PrimaryButton>
        </div>
      </div>
    </ModalFrame>
  );
}

function ReasonModal({
  title,
  subtitle,
  label,
  submitLabel,
  pending,
  onClose,
  onSubmit,
}: {
  title: string;
  subtitle: string;
  label: string;
  submitLabel: string;
  pending: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  return (
    <ModalFrame title={title} subtitle={subtitle} onClose={onClose}>
      <div className="px-6 py-5">
        <label className="block">
          <span className="mb-1.5 block text-[11px] font-semibold text-slate-700">{label}</span>
          <textarea maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Add a reason to the audit history…" className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2.5 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
        </label>
        <div className="mt-5 flex justify-between border-t border-slate-100 pt-4">
          <PrimaryButton variant="quiet" onClick={onClose}>Cancel</PrimaryButton>
          <PrimaryButton variant="danger" disabled={pending} onClick={() => onSubmit(reason.trim())}><CircleX className="h-3.5 w-3.5" />{submitLabel}</PrimaryButton>
        </div>
      </div>
    </ModalFrame>
  );
}

function TaskInspector({
  task,
  contributors,
  now,
  onClose,
  onIntervene,
  onRoute,
}: {
  task: Task;
  contributors: Contributor[];
  now: number;
  onClose: () => void;
  onIntervene: () => void;
  onRoute: () => void;
}) {
  const isRecovery = ["CREATED", "NO_MATCH", "DECLINED", "FAILED"].includes(task.status);
  const sortedHistory = [...task.history].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  return (
    <div className="fixed inset-0 z-40 bg-slate-950/30 backdrop-blur-[1px]" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-[530px] flex-col border-l border-slate-200 bg-white shadow-2xl">
        <header className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">{task.id}<span>·</span><span>Task inspector</span></div>
            <h2 className="mt-1.5 pr-3 text-lg font-semibold tracking-tight text-slate-900">{task.title}</h2>
            <div className="mt-2 flex items-center gap-2"><StatusBadge status={task.status} /><span className={`rounded-md px-2 py-1 text-[9px] font-bold ${priorityStyles[task.priority]}`}>{task.priority} PRIORITY</span></div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close inspector"><X className="h-4 w-4" /></button>
        </header>
        <div className="flex-1 overflow-y-auto">
          <div className="border-b border-slate-100 px-6 py-5">
            <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-400">Task details</p>
            <p className="mt-2.5 text-xs leading-5 text-slate-600">{task.description}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <DetailItem label="Required expertise"><ExpertiseBadge value={task.requiredExpertise} /></DetailItem>
              <DetailItem label="Assigned contributor"><span className="text-[11px] font-medium text-slate-700">{contributorName(contributors, task.assigneeId)}</span></DetailItem>
              <DetailItem label="Created"><span className="text-[11px] text-slate-600">{prettyDate(task.createdAt)} <span className="text-slate-400">· {elapsedLabel(task.createdAt, now, true)}</span></span></DetailItem>
              <DetailItem label="Last updated"><span className="text-[11px] text-slate-600">{prettyDate(task.updatedAt)}</span></DetailItem>
            </div>
            {task.status === "ROUTING" && task.routingStartedAt && (
              <div className={`mt-4 flex items-center justify-between rounded-lg px-3 py-2.5 ${now - new Date(task.routingStartedAt).getTime() > 15_000 ? "bg-rose-50 text-rose-800" : "bg-amber-50 text-amber-800"}`}>
                <div className="flex items-center gap-2"><Clock3 className="h-4 w-4" /><span className="text-[11px] font-semibold">Routing duration</span></div>
                <span className="font-mono text-xs font-bold">{elapsedLabel(task.routingStartedAt, now)}{now - new Date(task.routingStartedAt).getTime() > 15_000 ? " · Possibly stuck" : ""}</span>
              </div>
            )}
            {isRecovery && (
              <div className="mt-4 flex gap-2 rounded-lg border border-amber-100 bg-amber-50/70 p-3 text-[10px] leading-4 text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span><strong>Operator attention recommended.</strong> This task can be safely routed again or manually assigned.</span>
              </div>
            )}
            <div className="mt-4 flex gap-2">
              {isRecovery && <PrimaryButton onClick={onRoute}><RefreshCw className="h-3.5 w-3.5" />Auto-route</PrimaryButton>}
              {task.status !== "COMPLETED" && <PrimaryButton variant={task.status === "ROUTING" ? "danger" : "secondary"} onClick={onIntervene}><Hand className="h-3.5 w-3.5" />{task.status === "ROUTING" ? "Intervene now" : task.assigneeId ? "Reassign" : "Manual assign"}</PrimaryButton>}
            </div>
          </div>
          <section className="px-6 py-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold text-slate-800">Audit trail</h3>
                <p className="mt-0.5 text-[10px] text-slate-400">{task.history.length} recorded events · chronological</p>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[9px] font-semibold text-slate-500"><ShieldCheck className="h-3 w-3" />Immutable history</span>
            </div>
            <div className="mt-5">
              {sortedHistory.map((event, index) => <AuditEntry key={event.id} event={event} last={index === sortedHistory.length - 1} />)}
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}

function DetailItem({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><p className="mb-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">{label}</p>{children}</div>;
}
