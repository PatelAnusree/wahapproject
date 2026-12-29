/** Stock pictures from Unsplash (free licence) for events whose organizer has not added one. */
const PHOTOS = {
  "amusement-park": "1513889961551-628c1e5e2ee9",
  comedy: "1475721027785-f74eccf877e2",
  music: "1470229722913-7c0e2dbbafd3",
  concert: "1470229722913-7c0e2dbbafd3",
  theatre: "1503095396549-807759245b35",
  fest: "1514525253161-7a46d19cd819",
  festival: "1514525253161-7a46d19cd819",
  exhibition: "1531058020387-3be344556be6",
  sports: "1461896836934-ffe607ba8211",
  workshop: "1452860606245-08befc0ff44b",
  conference: "1540575467063-178a50c2df87",
  kids: "1587654780291-39c9404d746b",
  movies: "1489599849927-2ee91cede3ba",
  food: "1555939594-58d7cb561ad1",
  nightlife: "1533174072545-7a4b6ad7a6c3",
  wedding: "1519741497674-611481863552",
  community: "1529156069898-49953e39b3ac",
};
const MAKING = /\b(makers?|crafts?|handmade|diy|art)\b/i;

/** Address of a suitable picture, or "" for a type we do not know. */
export const stockPhoto = ({ type = "", name = "" } = {}) => {
  const kind = type.toLowerCase().trim();
  const id = kind === "exhibition" && MAKING.test(name) ? PHOTOS.workshop : PHOTOS[kind];
  return id ? `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=1200&q=75` : "";
};
