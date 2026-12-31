import type { ModelId } from "../core/catalog.ts";
import type { Atlas } from "./atlas.ts";
import data from "./assets/atlas.json";
import url from "./assets/menu.png";
import { drawPixels, PIXEL_ICONS, type IconId } from "./pixelIcons.ts";

const { ui } = data as unknown as Atlas;

/** Les vignettes des attractions, pour le showroom. */
export const CARDS_URL = url;
const isIcon = (id: IconId | ModelId): id is IconId => id in PIXEL_ICONS;

/** Montre une icône, où chaque pixel dessiné en fait 2 à l'écran, ou la vignette d'une attraction, à la moitié de sa taille réelle. */
export function showPicture(element: HTMLElement, id: IconId | ModelId): void {
  if (element.dataset.icon === id && element.style.backgroundImage) return;
  if (isIcon(id)) {
    element.dataset.icon = id;
    const image = `url(${drawPixels(PIXEL_ICONS[id])})`;
    Object.assign(element.style, { display: "block", flex: "none", width: "32px", height: "32px", backgroundImage: image, backgroundSize: "100% 100%", backgroundPosition: "0 0", imageRendering: "pixelated" });
    return;
  }
  const [x = 0, y = 0, width = 0, height = 0] = ui.images[id] ?? [];
  element.dataset.icon = id;
  Object.assign(element.style, {
    display: "block",
    flex: "none",
    width: `${width / 2}px`,
    height: `${height / 2}px`,
    backgroundImage: `url(${url})`,
    backgroundSize: `${ui.width / 2}px ${ui.height / 2}px`,
    backgroundPosition: `${-x / 2}px ${-y / 2}px`,
  });
}
export function picture(id: IconId | ModelId): HTMLElement {
  const element = document.createElement("i");
  showPicture(element, id);
  return element;
}
/** Remplit les icônes écrites dans la page avec `data-icon`. */
export function fillPictures(): void {
  for (const element of document.querySelectorAll<HTMLElement>("[data-icon]")) showPicture(element, element.dataset.icon as IconId);
}
