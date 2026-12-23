import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import VenueMap from "../../../components/VenueMap";
import { AuthProvider } from "../../../context/AuthContext";
import { toLatLngBounds } from "./mapCoords";

const rect = (x, y, w, h) => ({ type: "rect", x, y, w, h, rotation: 0 });
const place = (id, label, placeType, x) => ({
  id, kind: "place", label, placeType, stallId: `s-${id}`, shape: rect(x, 25, 10, 10),
  entrance: placeType === "entry" ? null : { edge: 2, offset: 0.5 },
});
const published = (row = "\x01".repeat(10)) => ({
  version: 3,
  geometry: {
    width: 100, height: 100, metersPerUnit: 1,
    features: [
      { id: "c", kind: "corridor", shape: rect(50, 35, 100, 10) },
      place("in", "Main Entry", "entry", 5), place("tea", "Tea House", "food", 45), place("book", "<b>Books</b>", "stall", 95),
    ],
  },
  nav: {
    cols: 10, rows: 1, cellSize: 10, movement: 4, cells: btoa(row),
    access: [{ featureId: "in", cell: 0, point: [5, 5] }, { featureId: "tea", cell: 4, point: [45, -2] }, { featureId: "book", cell: 9, point: [95, -2] }],
  },
});
let mapReply;

beforeEach(() => {
  localStorage.clear();
  jest.spyOn(console, "error").mockImplementation(() => {});
  global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  mapReply = async () => ({ data: { map: published() } });
  jest.spyOn(axios, "get").mockImplementation(async (url) => {
    if (url.endsWith("/map")) return mapReply();
    if (url.includes("/api/stalls/")) return { data: [{ _id: "old", name: "Old marker", type: "stall", x: 10, y: 10 }] };
    return { data: [{ _id: "f1", username: "Asha", feedback: "<i>Great</i> tea" }] };
  });
});
const open = () => render(<AuthProvider><VenueMap eventId="e1" fullView /></AuthProvider>);

test("shows the published map, not the old grid, with every place listed", async () => {
  open();
  const list = within(await screen.findByRole("complementary")).getByRole("list");
  expect(within(list).getAllByRole("button").map((b) => b.textContent)).toEqual(["🚪Main Entry", "🍔Tea House", "🛍️<b>Books</b>"]);
  expect(axios.get.mock.calls.some(([url]) => url.includes("/api/stalls/"))).toBe(false);
});

test("falls back to the old map only when nothing is published", async () => {
  mapReply = () => Promise.reject({ response: { status: 404, data: { code: "MAP_NOT_PUBLISHED" } } });
  open();
  expect(await screen.findByText("Old marker")).toBeInTheDocument();
});

test("a failed load can be retried and is not mistaken for the old map", async () => {
  mapReply = () => Promise.reject({ request: {} });
  open();
  const retry = await screen.findByRole("button", { name: "Try again" });
  mapReply = async () => ({ data: { map: published() } });
  fireEvent.click(retry);
  expect(await screen.findByRole("complementary")).toBeInTheDocument();
});

test("search, open a place and get directions from the entry", async () => {
  open();
  fireEvent.change(await screen.findByRole("searchbox"), { target: { value: "food" } });
  const list = screen.getByRole("list");
  expect(within(list).getAllByRole("button")).toHaveLength(1);
  fireEvent.click(within(list).getByRole("button"));
  expect(screen.getByRole("heading", { name: /Tea House/ })).toBeInTheDocument();
  expect(await screen.findByText("<i>Great</i> tea")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Directions" }));
  expect(screen.getByLabelText("From")).toHaveValue("in");
  expect(screen.getByLabelText("To")).toHaveValue("tea");
  expect(screen.getByText(/on foot/)).toBeInTheDocument();
  expect(screen.getByText(/Start at Main Entry/)).toBeInTheDocument();
});

test("explains when there is no way through", async () => {
  mapReply = async () => ({ data: { map: published("\x01\x01\x01\x01\x01\x02\x01\x01\x01\x01") } });
  open();
  fireEvent.change(await screen.findByLabelText("To"), { target: { value: "book" } });
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("There is no way to walk between these places."));
});

test("map positions convert to Leaflet with y turned upwards", () => {
  expect(toLatLngBounds({ left: 10, top: 20, right: 30, bottom: 50 }, { height: 100 })).toEqual([[50, 10], [80, 30]]);
});
