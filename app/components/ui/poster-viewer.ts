import { isOverArtwork } from "~/lib/image-viewer";

let mounted = false;

export function mountPosterViewer(): void {
  // Agenda links may be added after the flyer has mounted the document listener.
  function ready() {
    for (const trigger of document.querySelectorAll<HTMLElement>(
      "[data-poster-open]",
    ))
      trigger.dataset.posterReady = "";
  }
  ready();
  if (mounted) return;
  mounted = true;
  document.addEventListener("astro:after-swap", ready);

  interface PosterViewer {
    dialog: HTMLDialogElement;
    image: HTMLImageElement;
    caption: HTMLElement;
  }

  let viewer: PosterViewer | null = null;
  let opener: HTMLElement | null = null;

  function buildViewer(): PosterViewer {
    const dialog = document.createElement("dialog");
    dialog.className = "poster-viewer on-dark";
    dialog.setAttribute("aria-label", "Image viewer");

    const bar = document.createElement("div");
    bar.className = "poster-viewer__bar";

    const close = document.createElement("button");
    close.type = "button";
    close.autofocus = true;
    close.className = "poster-viewer__close";
    close.textContent = "Close";
    const zoom = document.createElement("button");
    zoom.type = "button";
    zoom.textContent = "Zoom in";
    zoom.disabled = true;
    bar.appendChild(zoom);
    bar.appendChild(close);

    const stage = document.createElement("div");
    stage.className = "poster-viewer__stage";
    stage.setAttribute("role", "region");
    stage.setAttribute("aria-label", "Artwork");

    const image = document.createElement("img");
    image.className = "poster-viewer__image";
    image.decoding = "async";
    stage.appendChild(image);

    const caption = document.createElement("p");
    caption.className = "poster-viewer__caption";
    caption.tabIndex = 0;

    dialog.appendChild(bar);
    dialog.appendChild(stage);
    dialog.appendChild(caption);
    document.body.appendChild(dialog);

    close.addEventListener("click", () => dialog.close());

    image.addEventListener("load", () => {
      image.style.setProperty(
        "--aspect",
        String(image.naturalWidth / image.naturalHeight),
      );
      zoom.disabled = false;
    });

    function fit() {
      stage.removeAttribute("data-zoomed");
      stage.removeAttribute("tabindex");
      zoom.textContent = "Zoom in";
    }

    function toggleZoom(point?: MouseEvent) {
      if (zoom.disabled) return;
      if (stage.hasAttribute("data-zoomed")) {
        fit();
        return;
      }
      // At 2x, offsets from the center of the fitted image double as well.
      const box = image.getBoundingClientRect();
      const dx = point ? point.clientX - box.left - box.width / 2 : 0;
      const dy = point ? point.clientY - box.top - box.height / 2 : 0;
      stage.setAttribute("data-zoomed", "");
      stage.tabIndex = 0;
      zoom.textContent = "Fit to screen";
      stage.scrollTo(
        (stage.scrollWidth - stage.clientWidth) / 2 + dx * 2,
        (stage.scrollHeight - stage.clientHeight) / 2 + dy * 2,
      );
    }

    zoom.addEventListener("click", () => toggleZoom());
    dialog.addEventListener("click", (event) => {
      const target = event.target as Element | null;
      if (target?.closest("button")) return;
      if (
        target === image &&
        isOverArtwork(image, event.clientX, event.clientY)
      )
        return toggleZoom(event);
      dialog.close();
    });

    // `showModal` moves focus into the dialog; put it back where it was so
    // the reader returns to the poster they opened rather than the page top.
    dialog.addEventListener("close", () => {
      fit();
      zoom.disabled = true;
      image.removeAttribute("src");
      opener?.focus();
      opener = null;
    });

    return { dialog, image, caption };
  }

  function open(trigger: HTMLAnchorElement) {
    viewer ??= buildViewer();
    const figure = trigger.closest("figure");
    const source =
      trigger.querySelector<HTMLImageElement>(".poster__image") ??
      figure?.querySelector<HTMLImageElement>(".poster__image");

    viewer.image.src = trigger.href;
    viewer.image.alt = source?.alt ?? "";
    viewer.caption.textContent = trigger.dataset.posterCaption ?? "";

    opener = trigger;
    viewer.dialog.showModal();
  }

  document.addEventListener("click", (event) => {
    const target = event.target as Element | null;
    const trigger = target?.closest<HTMLAnchorElement>("[data-poster-open]");
    if (!trigger) return;
    // Leave modified clicks alone: they are a deliberate request for a tab.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    open(trigger);
  });
}
