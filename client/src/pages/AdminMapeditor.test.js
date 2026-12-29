import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AdminMapEditor from "./AdminMapeditor";
import { AuthProvider, setToken } from "../context/AuthContext";
import { escapeHtml } from "../features/map/shared/escapeHtml";

const stall = { _id: "s1", name: "<img src=x>", type: "stall", x: 12.5, y: 12.5 };
const draft = (extra) => ({
  revision: 1,
  source: null,
  geometry: { width: 1000, height: 1000, features: [] },
  ...extra,
});
let currentDraft;

beforeEach(() => {
  jest.restoreAllMocks();
  setToken("token-1");
  currentDraft = draft();
  global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
  jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(window, "alert").mockImplementation(() => {});
  jest.spyOn(window, "confirm").mockReturnValue(true);
  jest.spyOn(axios, "get").mockImplementation(async (url) =>
    url.endsWith("/map/draft")
      ? { data: { draft: currentDraft } }
      : url.endsWith("/map")
      ? Promise.reject({ response: { status: 404, data: { code: "MAP_NOT_PUBLISHED" } } })
      : { data: url.endsWith("/map/versions") ? { versions: [] } : [stall] }
  );
});

const open = () =>
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={["/admin/map/e1"]}>
        <Routes>
          <Route path="/admin/map/:eventId" element={<AdminMapEditor />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  );
const sentToken = (config) => config.headers.Authorization;

test("escapeHtml neutralises markup", () => {
  expect(escapeHtml(`<b a="1">'&`)).toBe("&lt;b a=&quot;1&quot;&gt;&#39;&amp;");
  expect(escapeHtml(undefined)).toBe("");
});

test("opens without a layout in the address, and shows names as text", async () => {
  const { container } = open();
  expect(await screen.findByText("<img src=x>")).toBeInTheDocument();
  // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
  expect(container.querySelector('img[src="x"]')).toBeNull();
  axios.get.mock.calls.forEach(([, config]) => expect(sentToken(config)).toBe("Bearer token-1"));
});

test("a refused delete keeps the stall and says why", async () => {
  jest.spyOn(axios, "delete").mockRejectedValue({ response: { data: { message: "Not allowed" } } });
  open();
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Not allowed");
  expect(sentToken(axios.delete.mock.calls[0][1])).toBe("Bearer token-1");
  expect(screen.getAllByText("<img src=x>").length).toBeGreaterThan(0);
});

test("a new place is added beside the one it was put near", async () => {
  const post = jest.spyOn(axios, "post").mockResolvedValue({ data: {} });
  open();
  fireEvent.change(await screen.findByLabelText("Where"), { target: { value: "s1" } });
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Chai Point " } });
  fireEvent.change(screen.getByLabelText("Type"), { target: { value: "food" } });
  fireEvent.click(screen.getByRole("button", { name: "Add to the map" }));
  await waitFor(() => expect(screen.getByLabelText("Name")).toHaveValue(""));
  expect(post.mock.calls[0][1]).toEqual({ eventId: "e1", name: "Chai Point", type: "food", x: 18.5, y: 12.5 });
});

test("uploads a floor plan and shows server errors", async () => {
  const post = jest.spyOn(axios, "post").mockRejectedValueOnce({ response: { data: { message: "Unsupported image." } } });
  open();
  fireEvent.click(screen.getByRole("tab", { name: /floor plan/i }));
  const input = await screen.findByLabelText("Upload image");
  const file = new File(["x"], "plan.png", { type: "image/png" });

  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByRole("alert")).toHaveTextContent("Unsupported image.");

  post.mockResolvedValueOnce({
    data: { draft: draft({ revision: 2, source: { url: "uploads/p.png", width: 1600, height: 900 } }) },
  });
  fireEvent.change(await screen.findByLabelText("Upload image"), { target: { files: [file] } });
  expect(await screen.findByText(/1600 × 900/)).toBeInTheDocument();
  expect(post.mock.calls[1][1].get("image").name).toBe("plan.png");
  expect(sentToken(post.mock.calls[1][2])).toBe("Bearer token-1");
});

test("choosing a venue shape saves it against the loaded revision", async () => {
  const put = jest.spyOn(axios, "put").mockResolvedValue({
    data: { draft: draft({ revision: 2, geometry: { width: 1000, height: 750, features: [] } }) },
  });
  open();
  fireEvent.click(screen.getByRole("tab", { name: /floor plan/i }));
  fireEvent.click(await screen.findByRole("button", { name: "Wide 4:3" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Wide 4:3" })).toHaveAttribute("aria-pressed", "true"));
  expect(put.mock.calls[0][1]).toEqual({
    revision: 1,
    geometry: { width: 4, height: 3, features: [], metersPerUnit: null, nav: { cellSize: 5, clearance: 4, movement: 4 } },
  });
});

test("live places are added to the draft and saved with their link", async () => {
  jest.useFakeTimers();
  try {
    const put = jest.spyOn(axios, "put").mockImplementation(async (_url, body) => ({
      data: { draft: { ...draft({ revision: body.revision + 1 }), geometry: body.geometry } },
    }));
    open();
    fireEvent.click(screen.getByRole("tab", { name: /floor plan/i }));
    fireEvent.click(await screen.findByRole("button", { name: /add 1 place/i }));
    expect(screen.queryByRole("button", { name: /add 1 place/i })).toBeNull();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(put.mock.calls[0][1].geometry.features).toMatchObject([{ kind: "place", stallId: "s1", label: "<img src=x>" }]);

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await act(async () => jest.advanceTimersByTime(1000));
    expect(put.mock.calls[1][1]).toMatchObject({ revision: 2, geometry: { features: [] } });
  } finally {
    jest.useRealTimers();
  }
});

test("a conflict offers both versions", async () => {
  jest.useFakeTimers();
  try {
    jest.spyOn(axios, "put").mockRejectedValueOnce({ response: { status: 409, data: { message: "Someone else changed this map." } } });
    open();
    fireEvent.click(screen.getByRole("tab", { name: /floor plan/i }));
    fireEvent.click(await screen.findByRole("button", { name: /add 1 place/i }));
    await act(async () => jest.advanceTimersByTime(1000));
    expect(screen.getByText(/someone else changed/i)).toBeInTheDocument();
    currentDraft = draft({ revision: 7 });
    fireEvent.click(screen.getByRole("button", { name: /load their version/i }));
    expect(await screen.findByRole("button", { name: /add 1 place/i })).toBeInTheDocument();
    expect(screen.queryByText(/someone else changed/i)).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
