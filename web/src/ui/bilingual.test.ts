import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { expect, test } from "vitest";
import { languages } from "../core-engine/text";

const src = join(import.meta.dirname, "..");
const files = readdirSync(src, { recursive: true, encoding: "utf8" })
  .map((file) => file.replaceAll("\\", "/"))
  // The dev tools are in English only.
  .filter((file) => /\.tsx?$/.test(file) && !/\.test\.ts$|^ui\/dev\//.test(file))
  .map((file) => ts.createSourceFile(file, readFileSync(join(src, file), "utf8"), ts.ScriptTarget.Latest, true));

/** Names, codes and symbols that read the same in both languages. */
const same = /&\w+;|https:\/\/|\b(XP|LV|Lv|HP|CD7|STR|END|DEX|INT|WIS|PROF|CHA|SOUL|ULT|Co-op|Boss Raid|Cheat Day|Rubric|OpenID|Chronos Wyrm|Focus Garden|Game Hub|Ink Dungeon|LifeOS RPG|LIFEOS RPG|LIFEOS GAME SDK|Health Sync|Rank-Up|Top)\b|Language · Ngôn ngữ/g;
const hasWords = (text: string) => /\p{L}{2,}/u.test(text.replace(same, ""));
const readAloud = new Set(["alt", "aria-label", "aria-roledescription", "aria-valuetext", "label", "placeholder", "title"]);

/** Every text a value can show: `open ? "Close" : "Open"` gives both. */
function texts(node: ts.Node | undefined): string[] {
  if (!node) return [];
  if (ts.isJsxText(node) || ts.isStringLiteralLike(node)) return [node.text];
  if (ts.isTemplateExpression(node)) return [node.head.text, ...node.templateSpans.flatMap((span) => [...texts(span.expression), span.literal.text])];
  if (ts.isConditionalExpression(node)) return [...texts(node.whenTrue), ...texts(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken) return texts(node.right);
    if (operator === ts.SyntaxKind.PlusToken || operator === ts.SyntaxKind.BarBarToken || operator === ts.SyntaxKind.QuestionQuestionToken) {
      return [...texts(node.left), ...texts(node.right)];
    }
    return [];
  }
  if (ts.isParenthesizedExpression(node) || ts.isJsxExpression(node)) return texts(node.expression);
  return [];
}

const at = (node: ts.Node, text: string) => {
  const file = node.getSourceFile();
  return `${file.fileName}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${text.trim()}`;
};
const languageOf = (node: ts.Node) => ts.isPropertyAssignment(node) ? languages.find((lang) => lang === node.name.getText()) : undefined;
const devOnly = (node: ts.Node) => ts.isBinaryExpression(node) && node.left.getText().includes('NODE_ENV === "development"');

test("no screen has a text in one language only", () => {
  const found: string[] = [];
  function visit(node: ts.Node) {
    if (languageOf(node) || devOnly(node)) return;
    const shown = ts.isJsxAttribute(node) ? readAloud.has(node.name.getText()) && node.initializer
      : (ts.isJsxText(node) || (ts.isJsxExpression(node) && !ts.isJsxAttribute(node.parent))) && node;
    if (shown) found.push(...texts(shown).filter(hasWords).map((text) => at(node, text)));
    node.forEachChild(visit);
  }
  files.forEach(visit);
  expect(found, "Move these to the `text` table of their screen, in both languages").toEqual([]);
});

test("each text is in the language it stands under", () => {
  const found: string[] = [];
  function visit(node: ts.Node, lang?: string) {
    lang = languageOf(node) ?? lang;
    if (lang && (ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node))) {
      const vietnamese = /[À-ÖØ-öø-ỹ]/.test(node.text);
      const words = node.text.replace(same, "").match(/\p{L}{2,}/gu)?.length ?? 0;
      if (lang === "en" ? vietnamese : !vietnamese && words > 2) found.push(at(node, `${lang}: ${node.text}`));
    }
    node.forEachChild((child) => visit(child, lang));
  }
  files.forEach((file) => visit(file));
  expect(found, "Translate these, or add a name that stays the same to `same`").toEqual([]);
});
