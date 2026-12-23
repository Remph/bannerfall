import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const code = import.meta.glob<string>('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true });
const files = Object.keys(code).filter((file) => !file.includes('.test.'));

/** The file that `from` ("../../components/Button") means in `path`. */
const resolve = (path: string, from: string) => new URL(`${from}.tsx`, `file:///${path}`).pathname.slice(1);

/**
 * Buttons inside a window that are no answer to it, per file: they act on one line or field, load something
 * again, or lie in a list of settings. A new one here should be a choice, not a slip.
 */
const ownButtons: Record<string, number> = {
  'src/components/LoadError.tsx': 1, // "Try again" where the content failed to load
  'src/components/SeedCode.tsx': 1, // copies the code beside it
  'src/layout/MenuSheet.tsx': 1, // "Log out", the last line of the gear menu
  'src/pages/automation/PlanSheets.tsx': 2, // add a line to the plan
  'src/pages/chat/ChatPanel.tsx': 3, // the chat's own field and list
  'src/pages/reports/SendReportButton.tsx': 1, // "To the guild", a second way to send beside the names
  'src/pages/turn/HostTurnControls.tsx': 3, // the host's tools under the turn's list
  'src/pages/turn/TurnSheet.tsx': 1, // "Ready", as wide as the window like the one on its strip
};

interface Source {
  path: string;
  /** The components declared in the file. */
  components: Map<string, ts.Node>;
  /** Imported name → the file it comes from. */
  imports: Map<string, { path: string; name: string }>;
}

const read = new Map<string, Source | null>();

function source(path: string): Source | null {
  const known = read.get(path);
  if (known !== undefined) {
    return known;
  }
  if (!files.includes(`/${path}`)) {
    read.set(path, null);
    return null;
  }
  const tree = ts.createSourceFile(path, code[`/${path}`] ?? '', ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const result: Source = { path, components: new Map(), imports: new Map() };
  for (const statement of tree.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name !== undefined) {
      result.components.set(statement.name.text, statement);
    }
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const from = statement.moduleSpecifier.text;
      const names = statement.importClause?.namedBindings;
      if (from.startsWith('.') && names !== undefined && ts.isNamedImports(names)) {
        for (const element of names.elements) {
          result.imports.set(element.name.text, {
            path: resolve(path, from),
            name: (element.propertyName ?? element.name).text,
          });
        }
      }
    }
  }
  read.set(path, result);
  return result;
}

function tagOf(node: ts.Node): string | null {
  if (ts.isJsxElement(node)) {
    return node.openingElement.tagName.getText();
  }
  return ts.isJsxSelfClosingElement(node) ? node.tagName.getText() : null;
}

/** Every `Button` under `node` that is not in `WindowButtons`, through the components it draws. */
function strayButtons(node: ts.Node, from: Source, seen: Set<string>, found: Set<ts.Node>): void {
  const tag = tagOf(node);
  if (tag === 'WindowButtons') {
    return;
  }
  if (tag === 'Button') {
    found.add(node);
  } else if (tag !== null && /^[A-Z]/.test(tag)) {
    const imported = from.imports.get(tag);
    const file = imported === undefined ? from : source(imported.path);
    const name = imported?.name ?? tag;
    const component = file?.components.get(name);
    if (file !== null && component !== undefined && !seen.has(`${file.path} ${name}`)) {
      seen.add(`${file.path} ${name}`);
      strayButtons(component, file, seen, found);
    }
  }
  ts.forEachChild(node, (child) => strayButtons(child, from, seen, found));
}

/** The windows of the game: each `<Sheet>`, with the file it stands in. */
function windows(): { file: Source; sheet: ts.Node }[] {
  const all: { file: Source; sheet: ts.Node }[] = [];
  for (const path of files) {
    const file = source(path.slice(1));
    const visit = (node: ts.Node): void => {
      if (tagOf(node) === 'Sheet') {
        all.push({ file: file!, sheet: node });
      }
      ts.forEachChild(node, visit);
    };
    file?.components.forEach(visit);
  }
  return all;
}

describe('windows', () => {
  const all = windows();

  it('are found at all', () => {
    expect(all.length).toBeGreaterThan(25);
  });

  it('have their buttons in the shared row, so that the way out and the answer stand the same everywhere', () => {
    const stray = new Set<ts.Node>();
    for (const { file, sheet } of all) {
      strayButtons(sheet, file, new Set(), stray);
    }
    const perFile: Record<string, number> = {};
    for (const node of stray) {
      const path = node.getSourceFile().fileName;
      perFile[path] = (perFile[path] ?? 0) + 1;
    }
    expect(perFile).toEqual(ownButtons);
  });
});
