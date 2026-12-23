/** Original pixel size of an image link. */
export const measureImage = (url) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      image.naturalWidth && image.naturalHeight
        ? resolve({ width: image.naturalWidth, height: image.naturalHeight })
        : reject(new Error("Image has no size"));
    image.onerror = () => reject(new Error("Image did not load"));
    image.src = url;
  });
