import { featureName } from "../render/theme";
import { buildInstructions, formatDistance, formatTime, mainBends } from "./instructions";
import { ROUTE_PROBLEMS } from "./route";

/** Distance, time and directions for a route, or why there is none. */
function RouteSummary({ route, from, to, nav, features, metersPerUnit }) {
  if (!route.found) return <p className="fp-message" role="alert">{ROUTE_PROBLEMS[route.reason]}</p>;
  const names = new Map(features.map((feature) => [feature.id, featureName(feature)]));
  const steps = buildInstructions(nav.movement === 8 ? mainBends(route.points) : route.points, {
    fromName: names.get(from),
    toName: names.get(to),
    landmarks: nav.access
      .filter(({ featureId }) => names.has(featureId))
      .map(({ featureId, point }) => ({ name: names.get(featureId), point })),
  });
  return (
    <>
      {route.meters !== null && <p><strong>{formatDistance(route.meters)}</strong>, {formatTime(route.seconds)} on foot</p>}
      <ol className="route-steps">
        {steps.map(({ text, length }, i) => (
          <li key={i}>{text}{length > 0 && metersPerUnit ? ` (${formatDistance(length * metersPerUnit)})` : ""}</li>
        ))}
      </ol>
    </>
  );
}

export default RouteSummary;
