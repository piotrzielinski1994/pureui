import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  openSearchPanel,
  SearchQuery,
  search,
  setSearchQuery,
} from "@codemirror/search";
import { type Extension, Prec } from "@codemirror/state";
import { type EditorView, keymap, type Panel } from "@codemirror/view";
import { createRoot, type Root } from "react-dom/client";
import {
  FindBar,
  FindBarClose,
  FindBarCount,
  FindBarInput,
  FindBarNext,
  FindBarPrevious,
} from "@/components/find-bar/find-bar";

type EditorFindOptions = { onOpen?: () => void };

function matchStats(view: EditorView): { total: number; active: number } {
  const query = getSearchQuery(view.state);
  if (query.search.length === 0) {
    return { total: 0, active: 0 };
  }
  const cursor = query.getCursor(view.state);
  const head = view.state.selection.main.from;
  let total = 0;
  let active = 0;
  let next = cursor.next();
  while (!next.done) {
    total += 1;
    if (active === 0 && next.value.from >= head) {
      active = total;
    }
    next = cursor.next();
  }
  return { total, active: total > 0 && active === 0 ? total : active };
}

class FindPanel implements Panel {
  readonly dom: HTMLDivElement;
  readonly top = true;
  private readonly view: EditorView;
  private root: Root | null = null;

  constructor(view: EditorView) {
    this.view = view;
    this.dom = document.createElement("div");
    this.dom.className = "cm-pureui-find";
    this.dom.addEventListener("keydown", (event) => event.stopPropagation());
  }

  mount() {
    this.root = createRoot(this.dom);
    this.render();
  }

  update() {
    this.render();
  }

  destroy() {
    const root = this.root;
    this.root = null;
    if (root) {
      queueMicrotask(() => root.unmount());
    }
  }

  private setQuery(text: string) {
    const current = getSearchQuery(this.view.state);
    this.view.dispatch({
      selection: { anchor: this.view.state.selection.main.from },
      effects: setSearchQuery.of(
        new SearchQuery({
          search: text,
          caseSensitive: current.caseSensitive,
          regexp: current.regexp,
          wholeWord: current.wholeWord,
        }),
      ),
    });
    findNext(this.view);
  }

  private render() {
    if (!this.root) {
      return;
    }
    const { total, active } = matchStats(this.view);
    this.root.render(
      <FindBar
        query={getSearchQuery(this.view.state).search}
        onQueryChange={(text) => this.setQuery(text)}
        activeIndex={active}
        total={total}
        onNext={() => findNext(this.view)}
        onPrev={() => findPrevious(this.view)}
        onClose={() => {
          closeSearchPanel(this.view);
          this.view.focus();
        }}
        onSubmit={(backwards) =>
          backwards ? findPrevious(this.view) : findNext(this.view)
        }
      >
        <FindBarInput />
        <FindBarCount />
        <FindBarPrevious />
        <FindBarNext />
        <FindBarClose />
      </FindBar>,
    );
  }
}

function editorFind(
  openKey: string,
  options: EditorFindOptions = {},
): Extension {
  return [
    search({ top: true, createPanel: (view) => new FindPanel(view) }),
    Prec.highest(
      keymap.of([
        {
          key: openKey,
          run: (view) => {
            options.onOpen?.();
            openSearchPanel(view);
            return true;
          },
        },
      ]),
    ),
  ];
}

export type { EditorFindOptions };
export { editorFind };
