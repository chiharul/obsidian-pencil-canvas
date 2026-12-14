import { Component, TFile } from "obsidian";
import type PencilCanvasPlugin from "./main";
import { DrawSurface } from "./view";

const DEFAULT_HEIGHT = 480;
const MIN_HEIGHT = 160;

/**
 * A drawing card inside a note (![[drawing.pencil]]): the whole drawing experience — toolbar,
 * pen, highlighter, eraser, brushes, ruler, images, zoom — in a box in the page. Saves to the
 * drawing's own file, so the same drawing open in a tab or another note stays in step.
 */
export class NoteCard extends Component {
  private root!: HTMLElement;
  private surface!: DrawSurface;
  private lastSaved: string | null = null;
  private saveTimer = 0;
  private dirty = false;
  private active = false;

  constructor(private plugin: PencilCanvasPlugin, private containerEl: HTMLElement, private file: TFile) {
    super();
  }

  onload() {
    const el = this.containerEl;
    el.addClass("pc-note-host");
    this.root = el.createDiv("pc-note-card");
    // ![[drawing.pencil|600x400]] sets the size; a single number is the width
    const w = parseInt(el.getAttribute("width") ?? "", 10);
    const h = parseInt(el.getAttribute("height") ?? "", 10);
    if (w > 0) this.root.style.maxWidth = w + "px";
    this.root.style.height = Math.max(MIN_HEIGHT, h > 0 ? h : DEFAULT_HEIGHT) + "px";

    const inner = this.root.createDiv();
    const card = this;
    this.surface = this.addChild(
      new DrawSurface(this.plugin, inner, {
        get file() {
          return card.file;
        },
        save: () => this.queueSave(),
        isActive: () => this.active,
        inline: true,
      })
    );

    // Everything that happens in the card belongs to the drawing, not to the note around it
    // (Live Preview would otherwise move the text cursor onto the embed or start selecting).
    const mine = (e: Event) => e.stopPropagation();
    for (const t of ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "touchstart", "touchmove", "touchend", "keydown", "keyup", "keypress", "beforeinput", "input", "paste", "copy", "cut", "contextmenu", "dragstart"] as const) {
      this.registerDomEvent(this.root, t, mine);
    }
    // Locked until clicked or tapped: a cover over the drawing takes that first tap (so it never
    // draws) and lets swipes scroll the note. A press anywhere outside the card locks it again.
    const cover = this.root.createDiv("pc-note-cover");
    cover.createDiv({ cls: "pc-note-cover-hint", text: "Tap to draw" });
    // only a real tap or click unlocks it: a drag or a pencil stroke across a locked card does nothing
    let down: { x: number; y: number } | null = null;
    this.registerDomEvent(cover, "pointerdown", (e) => (down = { x: e.clientX, y: e.clientY }));
    this.registerDomEvent(cover, "click", (e) => {
      e.preventDefault();
      const moved = down ? Math.hypot(e.clientX - down.x, e.clientY - down.y) : 0;
      down = null;
      if (moved < 10) this.setActive(true);
    });
    this.registerDomEvent(
      document,
      "pointerdown",
      (e) => {
        if (this.active && !this.root.contains(e.target as Node)) this.setActive(false);
      },
      { capture: true }
    );

    this.registerEvent(
      this.plugin.app.vault.on("modify", (f) => {
        if (f === this.file) this.reload();
      })
    );
  }

  private setActive(on: boolean) {
    if (this.active === on) return;
    this.active = on;
    this.root.toggleClass("is-active", on);
    if (on) this.root.querySelector<HTMLElement>(".pc-stage")?.focus({ preventScroll: true });
    else {
      this.surface.closePopover();
      this.flush();
    }
  }

  onunload() {
    this.flush();
  }

  /** Called by Obsidian once the embed is in place. */
  async loadFile() {
    const data = await this.read();
    this.lastSaved = data;
    this.surface.setViewData(data, true);
  }

  private async read() {
    try {
      return await this.plugin.app.vault.read(this.file);
    } catch {
      return "";
    }
  }

  /** The drawing was changed somewhere else (its tab, another note): show the new version. */
  private async reload() {
    const data = await this.read();
    if (data === this.lastSaved || this.dirty) return; // our own save, or newer strokes are about to be written
    this.lastSaved = data;
    this.surface.setViewData(data, false);
  }

  private queueSave() {
    this.dirty = true;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.flush(), 400);
  }

  private flush() {
    window.clearTimeout(this.saveTimer);
    if (!this.dirty) return;
    this.dirty = false;
    const data = this.surface.getViewData();
    if (data === this.lastSaved) return;
    this.lastSaved = data;
    this.plugin.app.vault.modify(this.file, data).catch((e) => console.error("Pencil Canvas: could not save the drawing", e));
  }
}
