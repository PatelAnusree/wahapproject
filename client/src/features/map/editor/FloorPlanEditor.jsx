import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import AutoMapPanel from "./AutoMapPanel";
import MapCanvas from "./MapCanvas";
import PlanImagePanel from "./PlanImagePanel";
import { PublishPanel, RoutePanel, RouteSettings } from "./PublishPanel";
import WalkableLayer from "./WalkableLayer";
import { DrawingPreview, SelectionHandles } from "./SelectionHandles";
import { IssuesPanel, ScalePanel, SelectionPanel, ToolPanel } from "./panels";
import { duplicateFeature, findIssues, missingStalls, placesFromStalls } from "./features";
import { historyReducer, startHistory } from "./history";
import {
  checkMap, errorMessage, fetchDraft, fetchLiveStalls, fetchVersions, linkPlan, publishMap, restoreVersion, saveDraft,
} from "./mapApi";
import { measureImage } from "./measureImage";
import { useAutosave } from "./useAutosave";
import { useMapTools } from "./useMapTools";
import { decodeNav } from "../nav/grid";
import RouteLine from "../render/RouteLine";
import TracingSvg from "../render/TracingSvg";
import VenueSvg from "../render/VenueSvg";
import { assetUrl } from "../shared/assetUrl";
import "./FloorPlanEditor.css";

const DEFAULT_NAV = { cellSize: 5, clearance: 4, movement: 4 };

const documentOf = ({ geometry }) => ({
  nav: { ...DEFAULT_NAV, ...geometry.nav },
  features: geometry.features || [],
  metersPerUnit: geometry.metersPerUnit ?? null,
});
const planOf = ({ source, geometry }) => ({ source, width: geometry.width, height: geometry.height });

const SAVE_TEXT = { saved: "All changes saved", pending: "Unsaved changes…", saving: "Saving…", error: "Not saved" };
const isTyping = (element) => /^(INPUT|SELECT|TEXTAREA)$/.test(element.tagName) && element.type !== "range";

/** The editor itself, once the draft has loaded. */
function LoadedEditor({ eventId, initialDraft, initialNotice, active }) {
  const [plan, setPlan] = useState(() => planOf(initialDraft));
  const [history, dispatch] = useReducer(historyReducer, initialDraft, (draft) => startHistory(documentOf(draft)));
  const { features, metersPerUnit, nav: navSettings } = history.present;
  const [message, setMessage] = useState(initialNotice);
  const [snap, setSnap] = useState(true);
  const [preview, setPreview] = useState(false);
  const [opacity, setOpacity] = useState(0.8);
  const [scaleLine, setScaleLine] = useState(null);
  const [liveStalls, setLiveStalls] = useState([]);
  const [checked, setChecked] = useState(null); // { document, errors, warnings, nav }
  const [showWalkable, setShowWalkable] = useState(false);
  const [routePoints, setRoutePoints] = useState(null);
  const [versions, setVersions] = useState([]);
  const [publishing, setPublishing] = useState({ busy: false, notice: null });
  const [auto, setAuto] = useState({ busy: "", result: null, error: "" });
  const checkAfterBuild = useRef(false);

  const map = useMemo(() => ({ width: plan.width, height: plan.height }), [plan.width, plan.height]);
  const autosave = useAutosave(history.present, initialDraft.revision, (document, revision) =>
    saveDraft(eventId, revision, { ...map, ...document })
  );

  const loadVersions = useCallback(() => fetchVersions(eventId).then(setVersions, () => {}), [eventId]);
  useEffect(() => {
    loadVersions();
  }, [loadVersions]);

  // Stalls may have been added on the Live map tab since the last visit.
  useEffect(() => {
    if (active) fetchLiveStalls(eventId).then(setLiveStalls, () => setLiveStalls([]));
  }, [active, eventId]);

  const commit = (nextFeatures, mergeKey) =>
    dispatch({ type: "commit", document: { ...history.present, features: nextFeatures }, mergeKey });

  const tools = useMapTools({ features, map, snap, commit, notify: setMessage, onScaleLine: setScaleLine, onPick: (point) => buildFromPicture(plan, point) });
  const issues = useMemo(() => findIssues(features, map), [features, map]);
  const problemIds = useMemo(() => {
    const ids = new Set(issues.map(({ id }) => id));
    if (tools.previewBlocked) ids.add(tools.selected?.id);
    return ids;
  }, [issues, tools.previewBlocked, tools.selected?.id]);
  const unlinked = missingStalls(liveStalls, features);

  const loadServerCopy = (draft) => {
    const document = documentOf(draft);
    setPlan(planOf(draft));
    dispatch({ type: "reset", document });
    autosave.adopt(draft.revision, document);
    tools.select(null);
  };

  /** Run a change to the floor plan itself, after storing any unsaved drawing. */
  const changePlan = async (action) => {
    if (!(await autosave.flush())) throw new Error("Unsaved changes");
    const expected = autosave.getRevision() + 1;
    const draft = await action(autosave.getRevision(), history.present);
    if (draft.revision === expected) {
      setPlan(planOf(draft));
      autosave.adopt(draft.revision, history.present);
    } else {
      loadServerCopy(draft); // Someone else saved in between: their drawing is the current one.
    }
  };

  const resolveConflict = async (keepMine) => {
    try {
      const draft = await fetchDraft(eventId);
      if (keepMine) {
        setPlan(planOf(draft));
        autosave.adopt(draft.revision, null);
        await autosave.flush();
      } else {
        loadServerCopy(draft);
      }
    } catch (error) {
      setMessage(errorMessage(error, "Could not load the latest version."));
    }
  };

  // A check only describes the map it was made for.
  const check = checked?.document === history.present ? checked : null;

  const runPublishStep = async (action) => {
    setPublishing({ busy: true, notice: null });
    let notice = null;
    try {
      if (await autosave.flush()) notice = await action();
      else notice = { type: "error", text: "Your latest changes are not saved yet. Fix that first." };
    } catch (error) {
      notice = { type: "error", text: errorMessage(error, "Something went wrong. Please try again.") };
    }
    setPublishing({ busy: false, notice });
  };

  const runCheck = async (document) => {
    const result = await checkMap(eventId);
    setChecked({ document, errors: result.errors, warnings: result.warnings, nav: decodeNav(result.nav) });
    return result.errors.length === 0;
  };

  const checkNow = () => runPublishStep(async () => void (await runCheck(history.present)));

  const publishNow = () =>
    runPublishStep(async () => {
      if (!(await runCheck(history.present))) return { type: "error", text: "Fix the problems below, then publish." };
      const result = await publishMap(eventId, autosave.getRevision());
      // Publishing links new places to their stall records, so continue from the saved copy.
      const document = documentOf(result.draft);
      dispatch({ type: "reset", document });
      autosave.adopt(result.draft.revision, document);
      await runCheck(document);
      await loadVersions();
      return { type: "success", text: `Version ${result.version} is published.` };
    });

  const restore = (version) =>
    runPublishStep(async () => {
      loadServerCopy(await restoreVersion(eventId, version));
      return { type: "success", text: `Version ${version} is now your draft. Publish it to make it current.` };
    });

  /** Draw the map from the uploaded picture. The organizer can undo or change anything afterwards. */
  const buildFromPicture = async ({ source, width, height }, walkwayAt) => {
    setMessage("");
    setAuto({ busy: "Starting…", result: null, error: "" });
    try {
      const { traceImage } = await import("../trace");
      const size = { width, height };
      const built = await traceImage(assetUrl(source.url), size, { walkwayAt, onProgress: (busy) => setAuto({ busy, result: null, error: "" }) });
      tools.select(null);
      checkAfterBuild.current = true;
      dispatch({ type: "commit", document: { metersPerUnit, nav: built.nav, features: built.features } });
      setPreview(true);
      setAuto({ busy: "", result: built, error: "" });
    } catch (error) {
      console.error("Building the map failed:", error);
      setAuto({ busy: "", result: null, error: error.isPlanError ? error.message : "The map could not be built from this picture. Try a clearer one, or draw it by hand." });
    }
  };

  // A plan without a drawing yet is turned into a map right away.
  const builtFor = useRef(null);
  useEffect(() => {
    if (!active || !plan.source?.width || features.length || builtFor.current === plan.source.url) return;
    builtFor.current = plan.source.url;
    buildFromPicture(plan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, plan]);

  // Check the new map at once, so routes can be tried immediately.
  useEffect(() => {
    if (!checkAfterBuild.current) return;
    checkAfterBuild.current = false;
    checkNow();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.present]);

  const duplicate = () => {
    if (!tools.selected) return;
    const copy = duplicateFeature(tools.selected, features, map);
    if (!copy) setMessage("There is no free space for a copy.");
    else if (tools.change(null, copy)) tools.select(copy.id);
  };

  const step = (type) => {
    tools.select(null);
    setMessage("");
    dispatch({ type });
  };

  const handleShortcut = (e) => {
    if (!(e.ctrlKey || e.metaKey) || isTyping(e.target)) return;
    const key = e.key.toLowerCase();
    const action = { z: () => step(e.shiftKey ? "redo" : "undo"), y: () => step("redo"), d: duplicate }[key];
    if (!action) return;
    e.preventDefault();
    action();
  };

  const addLivePlaces = () => {
    const added = placesFromStalls(unlinked, features, map);
    setMessage("");
    commit([...features, ...added]);
  };

  const togglePreview = () => {
    tools.setTool({ mode: "select" });
    tools.select(null);
    setPreview(!preview);
  };

  const autoPanel = (
    <AutoMapPanel
      source={plan.source}
      hasMap={features.length > 0}
      auto={auto}
      picking={tools.tool.mode === "pick"}
      onBuild={() => buildFromPicture(plan)}
      onPick={() => {
        setPreview(false);
        tools.setTool({ mode: "pick" });
      }}
    />
  );
  const publishPanel = (
    <PublishPanel
      check={check}
      busy={publishing.busy}
      notice={publishing.notice}
      versions={versions}
      onCheck={checkNow}
      onPublish={publishNow}
      onRestore={restore}
      onSelect={(id) => {
        setPreview(false);
        tools.select(id);
      }}
      showWalkable={showWalkable}
      onShowWalkable={setShowWalkable}
    />
  );

  const drawingCursor = tools.tool.mode === "select" ? undefined : "crosshair";

  return (
    // Keyboard shortcuts for the whole editor; each control inside is reachable on its own.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div className="fp-layout" onKeyDown={handleShortcut}>
      <div className="fp-canvas">
        <div className="fp-toolbar">
          <button type="button" className="fp-secondary" onClick={() => step("undo")} disabled={!history.past.length}>Undo</button>
          <button type="button" className="fp-secondary" onClick={() => step("redo")} disabled={!history.future.length}>Redo</button>
          <button type="button" className="fp-secondary" onClick={togglePreview}>{preview ? "Edit shapes" : "See finished map"}</button>
          <label><input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} /> Snap to grid</label>
          <span className={`fp-save ${autosave.status === "error" ? "is-error" : ""}`} role="status">
            {SAVE_TEXT[autosave.status]}
            {autosave.status === "error" && (
              <> <button type="button" className="fp-secondary" onClick={autosave.flush}>Try again</button></>
            )}
          </span>
        </div>

        <div className="fp-stage">
        <div className="fp-messages">
        {autosave.status === "conflict" && (
          <div className="fp-message" role="alert">
            Someone else changed this map while you were editing.
            <div className="fp-buttons">
              <button type="button" className="fp-secondary" onClick={() => resolveConflict(false)}>Load their version</button>
              <button type="button" className="fp-secondary" onClick={() => resolveConflict(true)}>Replace it with mine</button>
            </div>
          </div>
        )}
        {autosave.status === "error" && <p className="fp-message" role="alert">{autosave.error}</p>}
        {message && <p className="fp-message" role="alert">{message}</p>}
        </div>

        <MapCanvas
          width={map.width}
          height={map.height}
          imageUrl={plan.source && !preview ? assetUrl(plan.source.url) : ""}
          imageOpacity={opacity}
          onImageError={() => setMessage("The floor plan image could not be displayed. Upload it again.")}
          tools={preview ? undefined : tools.handlers}
          cursor={preview ? undefined : drawingCursor}
        >
          {(scale) => (
            <>
              {preview
                ? <VenueSvg features={features} width={map.width} height={map.height} scale={scale} />
                : <TracingSvg features={tools.shown} scale={scale} problemIds={problemIds} />}
              {check && showWalkable && <WalkableLayer nav={check.nav} />}
              {check && routePoints && <RouteLine points={routePoints} scale={scale} />}
              {!preview && tools.shownSelected && (
                <SelectionHandles feature={tools.shownSelected} scale={scale} activePoint={tools.activePoint} />
              )}
              {!preview && <DrawingPreview drawing={tools.drawing} scale={scale} />}
              {!preview && scaleLine && <DrawingPreview drawing={{ type: "scale", ...scaleLine }} scale={scale} />}
            </>
          )}
        </MapCanvas>
        </div>
      </div>

      <aside className="map-sidebar fp-sidebar">
        {preview ? (
          <>
            <p className="fp-help">This is what visitors will see. Choose “Edit shapes” to fix a name, a type or a position.</p>
            {autoPanel}
            {check && <RoutePanel nav={check.nav} features={features} metersPerUnit={metersPerUnit} onRoute={setRoutePoints} />}
            {publishPanel}
          </>
        ) : (
          <>
            {unlinked.length > 0 && (
              <section className="fp-section">
                <p className="fp-help">Your live map has places that are not in this plan yet.</p>
                <div className="fp-buttons">
                  <button type="button" className="fp-secondary is-primary" onClick={addLivePlaces}>
                    Add {unlinked.length} {unlinked.length === 1 ? "place" : "places"} from the live map
                  </button>
                </div>
              </section>
            )}
            {autoPanel}
            <SelectionPanel tools={tools} features={features} onDuplicate={duplicate} />
            <ToolPanel tools={tools} />
            <IssuesPanel issues={issues} onSelect={tools.select} />
            <ScalePanel
              metersPerUnit={metersPerUnit}
              map={map}
              line={scaleLine}
              onMeasure={() => tools.setTool({ mode: "scale" })}
              onCancel={() => {
                setScaleLine(null);
                tools.setTool({ mode: "select" });
              }}
              onSave={(value) => {
                dispatch({ type: "commit", document: { ...history.present, metersPerUnit: value } });
                setScaleLine(null);
                tools.setTool({ mode: "select" });
              }}
            />
            {publishPanel}
            {check && <RoutePanel nav={check.nav} features={features} metersPerUnit={metersPerUnit} onRoute={setRoutePoints} />}
            <RouteSettings
              nav={navSettings}
              onChange={(nav) => dispatch({ type: "commit", document: { ...history.present, nav } })}
            />
            <PlanImagePanel eventId={eventId} plan={plan} opacity={opacity} onOpacity={setOpacity} changePlan={changePlan} />
          </>
        )}
        <p className="fp-help">Visitors see your changes after you publish. The “Live map” tab shows what they see now.</p>
      </aside>
    </div>
  );
}

function FloorPlanEditor({ eventId, active = true }) {
  const [draft, setDraft] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoadError("");
    try {
      let next = await fetchDraft(eventId);
      // A layout given as a link has no known size until a browser has loaded it.
      if (next.source && !next.source.width) {
        try {
          next = await linkPlan(eventId, next.source.url, await measureImage(next.source.url));
        } catch {
          setNotice("The linked floor plan could not be loaded. Upload the image instead.");
        }
      }
      setDraft(next);
    } catch (error) {
      setLoadError(errorMessage(error, "Could not load the floor plan."));
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loadError) {
    return (
      <div className="fp-state" role="alert">
        <p>{loadError}</p>
        <button type="button" className="map-save-btn" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!draft) return <div className="fp-state">Loading floor plan…</div>;
  return <LoadedEditor eventId={eventId} initialDraft={draft} initialNotice={notice} active={active} />;
}

export default FloorPlanEditor;
