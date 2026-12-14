import { Editor, EditorPosition, EditorSuggest, EditorSuggestContext, EditorSuggestTriggerInfo, TFile, setIcon } from "obsidian";
import type PencilCanvasPlugin from "./main";

const KEYWORD = "applepencilcanvas";

/** Typing /applepencilcanvas (or the start of it) in a note offers to insert a drawing card. */
export class InsertDrawingSuggest extends EditorSuggest<string> {
  constructor(private plugin: PencilCanvasPlugin) {
    super(plugin.app);
  }

  onTrigger(cursor: EditorPosition, editor: Editor, _file: TFile | null): EditorSuggestTriggerInfo | null {
    const before = editor.getLine(cursor.line).slice(0, cursor.ch);
    const m = /(?:^|\s)\/([a-z]*)$/i.exec(before);
    if (!m) return null;
    const q = m[1].toLowerCase();
    // at least "/ap", so a plain "/" still opens Obsidian's own slash commands
    if (q.length < 2 || !KEYWORD.startsWith(q)) return null;
    return { start: { line: cursor.line, ch: cursor.ch - q.length - 1 }, end: cursor, query: q };
  }

  getSuggestions(_ctx: EditorSuggestContext): string[] {
    return [KEYWORD];
  }

  renderSuggestion(_value: string, el: HTMLElement) {
    el.addClass("pc-suggest");
    const icon = el.createDiv("pc-suggest-icon");
    setIcon(icon, "pencil");
    const text = el.createDiv();
    text.createDiv({ text: "Apple Pencil canvas" });
    text.createDiv({ cls: "pc-suggest-note", text: "Insert a drawing card here" });
  }

  selectSuggestion(_value: string, _evt: MouseEvent | KeyboardEvent) {
    const ctx = this.context;
    if (!ctx) return;
    this.close();
    this.plugin.insertDrawingCard(ctx.editor, ctx.file, ctx.start, ctx.end);
  }
}
