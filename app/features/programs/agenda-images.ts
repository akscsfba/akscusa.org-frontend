import { mountPosterViewer } from "~/components/ui/poster-viewer";

for (const image of document.querySelectorAll<HTMLImageElement>(
  ".programme li > p > img",
)) {
  const link = document.createElement("a");
  link.href = image.src;
  link.dataset.posterOpen = "";
  link.dataset.posterCaption = image.title;
  link.setAttribute("aria-label", `Enlarge ${image.alt}`);
  link.setAttribute("aria-haspopup", "dialog");
  image.classList.add("poster__image");
  image.replaceWith(link);
  link.appendChild(image);
  const zoom = document.createElement("span");
  zoom.className = "poster__zoom";
  zoom.setAttribute("aria-hidden", "true");
  zoom.textContent = "\u2922";
  link.appendChild(zoom);
}

mountPosterViewer();
