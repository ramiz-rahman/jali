import { ChartBarIcon } from "@phosphor-icons/react/dist/csr/ChartBar";
import { TerminalWindowIcon } from "@phosphor-icons/react/dist/csr/TerminalWindow";
import { appOnly, optional, keyHint } from "jali-layout";
import {
  definePane,
  IconButton,
  useActivity,
  useCommands,
  useHeaderActions,
  useJali,
  usePaneAttributes,
  usePaneState,
  useUnsaved,
  type PaneProps,
} from "jali-layout/react";
import { useEffect, useRef, useState } from "react";
import { resultFormat } from "@jali-examples/shared/data/labels";
import { text } from "@jali-examples/shared/store";
import type { ResultHandle, Row } from "@jali-examples/shared/data/types";
import { Grid, type GridColumn } from "@jali-examples/shared/panes/grid/Grid";
import { errorText, useRun } from "@jali-examples/shared/data/hooks";
import { formatCount, formatMs } from "@jali-examples/shared/panes/format";
import { chartRef } from "@jali-examples/shared/panes/shared/refs";
import { Empty, ErrorState, Loading, Shell } from "@jali-examples/shared/panes/shared/states";
import { useResultWindow } from "@jali-examples/shared/panes/grid/useWindow";

/** What a new query starts with: how orbital launches have ended. */
const DEFAULT_SQL =
  "SELECT outcome, count(*)::int AS launches\nFROM launches\nGROUP BY outcome\nORDER BY launches DESC";
/** The "Query + chart + inspector" preset's query: orbital launch attempts in each decade since 1957. */
export const LAUNCHES_BY_DECADE_SQL =
  "SELECT substr(launched_at, 1, 3) || '0s' AS decade, count(*)::int AS launches\nFROM launches\nGROUP BY decade\nORDER BY decade";

/**
 * The only SQL that runs without a press of Run: the app's own. `autorun` is app-only (`appOnly`), so a link never
 * carries or sets it: only a preset or the app's own code asks a query to run as it opens. This check is a second line
 * behind that: `autorun` runs the app's own queries only, and any other SQL waits, shown, for the person to run.
 */
const OWN_SQL: ReadonlySet<string> = new Set([DEFAULT_SQL, LAUNCHES_BY_DECADE_SQL]);

/** SQL that changes the data or its tables, rather than reading it. */
const changesData = (sql: string) =>
  /^\s*(insert|update|delete|merge|truncate|drop|alter|create|grant|revoke)\b/i.test(sql);

/** A query may come with its SQL, and a preset may ask it to run on load (never a link). A new query has neither. */
const queryParams = { sql: optional(String), autorun: appOnly(Boolean) };

function QueryPane({
  params,
  node,
  paused,
  focused,
  openBeside,
  select,
}: PaneProps<typeof queryParams>) {
  const jali = useJali();
  const start = params.sql ?? DEFAULT_SQL;
  // The draft is the pane's own state: it outlives a fold, a tab switch and a reload.
  const [sql, setSql] = usePaneState("sql", start, { parse: text });
  // Asked to run on load, with SQL that isn't the app's own, or with a kept draft that isn't that SQL exactly (the
  // person edited it before a reload): it waits for Run. Autorun never runs anything the app didn't write.
  const held = !!params.autorun && (!OWN_SQL.has(start) || sql !== start);
  const [ran, setRan] = usePaneState("ran", start, { parse: text });
  const [handle, setHandle] = useState<ResultHandle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRun();

  useActivity(run.isPending ? "working" : error ? "error" : "idle");

  // The chart following this query, if one does: it shows each result the query selects.
  const following = () =>
    jali.model().panes.find((p) => p.linkedTo === node.id && p.follows && p.ref.kind === "chart");
  // "Chart this result": the chart following the query, brought into view if it is hidden (never kept by a second
  // press), else a new one beside it, which follows from the start (it opens the query's selection).
  const showChart = (runId: string) => {
    const chart = following();
    if (!chart) openBeside(chartRef(runId));
    else if (chart.where !== "shown") jali.actions.focus(chart.id);
  };

  const exec = (andChart = false, query = sql) => {
    setError(null);
    setRan(query);
    run.mutate(query, {
      onSuccess: (h) => {
        setHandle(h);
        // The query is on its latest result: a chart following it shows that one, where it is, focus staying here.
        select(chartRef(h.runId));
        if (andChart && !following()) openBeside(chartRef(h.runId));
      },
      onError: (e) => setError(e instanceof Error ? e.message : String(e)),
    });
  };

  // An edit that has not run is work the person would lose by closing the pane.
  useUnsaved(sql.trim() !== ran.trim() && "an edited query that has not run");

  // A query that changes data is marked wherever the pane appears (its header, its tab, its shelf chip), so it is
  // never run by mistake for one that only reads (panes.css).
  const writes = changesData(sql);
  usePaneAttributes(writes ? { "data-query": "writes" } : null);

  // What the result leads to sits in the header; a narrow header moves it to the pane's menu, as "Chart this result".
  useHeaderActions(
    <IconButton
      label="Chart this result"
      disabled={!handle}
      onClick={() => handle && showChart(handle.runId)}
    >
      <ChartBarIcon size={16} aria-hidden />
    </IconButton>,
  );

  // ⌘K lists what this pane can do while it is focused.
  useCommands([
    {
      id: "run",
      title: "Run query",
      keys: keyHint("Mod+Enter"),
      disabled: run.isPending ? "Already running" : !sql.trim() ? "The query is empty" : false,
      run: () => exec(),
    },
    {
      id: "chart",
      title: "Chart this result",
      disabled: handle ? false : "Run the query first",
      run: () => handle && showChart(handle.runId),
    },
  ]);

  // A preset can ask its own query to run on load and hand its result to the linked chart (OWN_SQL above). It runs
  // the app's SQL as written (`start`, which `held` has checked is the draft too), never whatever the editor holds.
  const autorun = useRef(false);
  useEffect(() => {
    if (!params.autorun || held || autorun.current) return;
    autorun.current = true;
    exec(true, start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Shell>
      <div className="pk-bar">
        <button
          className="pk-btn primary"
          onClick={() => exec()}
          disabled={run.isPending || !sql.trim()}
        >
          {run.isPending ? "Running" : "Run"}{" "}
          <span className="pk-mono pk-keys" style={{ opacity: 0.7 }}>
            {keyHint("Mod+Enter")}
          </span>
        </button>
        <span className="grow pk-meta">
          {handle && !error ? (
            <>
              <span className="pk-fig">{formatCount(handle.rowCount)}</span>{" "}
              {handle.rowCount === 1 ? "row" : "rows"} in{" "}
              <span className="pk-fig">{formatMs(handle.ms)}</span>
            </>
          ) : writes ? (
            "Changes data"
          ) : null}
        </span>
      </div>
      <textarea
        className="pk-sql"
        value={sql}
        spellCheck={false}
        aria-label="SQL"
        onChange={(e) => setSql(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            exec();
          }
        }}
      />
      <div className="pk-split" />
      {error ? (
        <ErrorState title="The query failed" message={error} />
      ) : run.isPending && !handle ? (
        <Loading />
      ) : handle ? (
        <ResultGrid handle={handle} paused={paused} focused={focused} />
      ) : held && ran === start ? (
        <Empty
          title="This query hasn't run"
          hint={`Read it above, then press Run (${keyHint("Mod+Enter")}) if it is what you want.`}
        />
      ) : (
        <Empty title="No results yet" hint={`Press ${keyHint("Mod+Enter")} to run the query.`} />
      )}
    </Shell>
  );
}

function ResultGrid({
  handle,
  paused,
  focused,
}: {
  handle: ResultHandle;
  paused: boolean;
  focused: boolean;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const w = useResultWindow(handle.runId, handle.rowCount, paused);
  useEffect(() => {
    setSel(null);
  }, [handle.runId]);
  const rows = w.rows;
  const columns: GridColumn[] = handle.columns.map((name) => ({
    name,
    type: typeFromRows(rows, name),
    format: resultFormat(name),
  }));
  if (w.q.isError) return <ErrorState message={errorText(w.q) ?? ""} />;
  if (!handle.rowCount) return <Empty title="No rows" hint="The query ran and matched nothing." />;
  return (
    <Grid
      label="Query results"
      columns={columns}
      total={handle.rowCount}
      rows={rows}
      startOffset={w.offset}
      onRange={w.onRange}
      selected={sel}
      onSelect={setSel}
      focused={focused}
    />
  );
}

function typeFromRows(rows: Row[], name: string) {
  const v = rows.find((r) => r[name] !== null && r[name] !== undefined)?.[name];
  return typeof v === "number" ? "number" : "text";
}

// Every query is new: never matched against an open one, but listed in Recent.
export const queryKind = definePane("query", {
  params: queryParams,
  title: "Query",
  icon: TerminalWindowIcon,
  width: { min: 400, comfortable: 560 },
  height: { min: 280 },
  scratch: true,
  inRecent: true,
  // Resized live, as the table is (shared/panes/kinds/table.tsx).
  Component: QueryPane,
});
