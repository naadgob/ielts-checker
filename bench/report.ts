import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { criterionIds, type CriterionId } from "@/types/review";
import { overallBand } from "@/server/review/build";
import { BenchError, loadEssays, type Essay } from "./essays";
import { modelKeys, type ModelKey } from "./models";
import { readRows, resultsFile, type Row } from "./rows";
import { buckets, compare, honestError, mean, measure, median, type Checks } from "./stats";
import { plan, variants, type Variant } from "./variants";

type Group = { model: ModelKey; variant: Variant; effort: string; anchors: boolean; rows: Row[] };

export const configName = ({ model, variant, effort, anchors }: Omit<Group, "rows">) =>
  [model, variant, effort, ...(anchors ? ["с примерами"] : [])].join(" · ");

/** Rows made from the essays and prompts as they are now, by configuration. The rest are stale. */
function current(rows: readonly Row[], essays: readonly Essay[], anchors: readonly Essay[]) {
  const groups = new Map<string, Group>();
  const keys = new Map<string, Set<string>>();
  let stale = 0;
  for (const row of rows) {
    const essay = essays.find(item => item.input.id === row.essay);
    let fresh = false;
    if (essay && modelKeys.includes(row.model) && variants.includes(row.variant)) {
      const id = [row.essay, row.model, row.variant, row.effort, row.anchors, row.repeat].join("|");
      let known = keys.get(id);
      if (!known) {
        try {
          known = new Set(plan([essay], anchors, {
            models: [row.model], variants: [row.variant], efforts: [row.effort], anchors: row.anchors, repeat: row.repeat,
          }).map(job => job.key));
        } catch (error) {
          if (!(error instanceof BenchError)) throw error;
          known = new Set(); // The examples of this row are gone.
        }
        keys.set(id, known);
      }
      fresh = known.has(row.key);
    }
    if (!fresh) {
      stale++;
      continue;
    }
    const name = configName(row);
    const group = groups.get(name) ?? { model: row.model, variant: row.variant, effort: row.effort, anchors: row.anchors, rows: [] };
    group.rows.push(row);
    groups.set(name, group);
  }
  return { groups, stale };
}

function checksOf({ variant, rows }: Group) {
  const good = new Map(rows.filter(row => !row.error).map(row => [row.key, row]));
  const slots = new Map<string, Row[]>();
  for (const row of good.values()) {
    const slot = row.essay + "|" + row.repeat;
    slots.set(slot, [...slots.get(slot) ?? [], row]);
  }
  const checks: Checks = new Map();
  for (const parts of slots.values()) {
    const criteria: Partial<Record<CriterionId, number>> = Object.assign({}, ...parts.map(row => row.bands));
    if (variant === "split" && criterionIds.some(id => criteria[id] === undefined)) continue;
    const band = variant === "split"
      ? overallBand(Object.fromEntries(criterionIds.map(id => [id, { band: criteria[id]! }])) as Record<CriterionId, { band: number }>)
      : parts[0]!.band!;
    const essay = parts[0]!.essay;
    checks.set(essay, [...checks.get(essay) ?? [], { band, criteria }]);
  }
  return checks;
}

export function evaluate(essays: readonly Essay[], anchors: readonly Essay[], rows: readonly Row[]) {
  const marked = essays.map(({ input, human }) => ({ id: input.id, task: input.task, human }));
  const { groups, stale } = current(rows, essays, anchors);
  const configs = [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([name, group]) => {
    const checks = checksOf(group);
    const measured = measure(marked, checks);
    const issued = [...checks.values()].reduce((sum, runs) => sum + runs.length, 0);
    const times = group.rows.flatMap(row => row.error || row.ms === null ? [] : [row.ms]);
    const quotes = group.rows.reduce((sum, row) => sum + row.quotes, 0);
    const reasons = new Map<string, number>();
    for (const row of group.rows) if (row.error) reasons.set(row.error, (reasons.get(row.error) ?? 0) + 1);
    return {
      name, ...group, ...measured, checks, issued,
      expected: essays.length * Math.max(...group.rows.map(row => row.repeat)),
      complete: measured.scored === essays.length,
      refused: group.rows.filter(row => row.error).length, reasons,
      quotes, lost: group.rows.reduce((sum, row) => sum + row.lost, 0),
      median: median(times), slowest: times.length ? Math.max(...times) : null,
      // Refused answers are paid for too.
      // Without the tokens of one answer the price is not known.
      price: issued && group.rows.every(row => row.usd !== null)
        ? group.rows.reduce((sum, row) => sum + row.usd!, 0) / issued * 1000 : null,
    };
  });

  const complete = configs.filter(config => config.complete);
  const best = [...complete].sort((a, b) => a.error! - b.error! || (a.price ?? 1e12) - (b.price ?? 1e12))[0];
  const ranked = configs.map(config => ({
    ...config,
    verdict: !config.complete ? "неполный набор" : config === best ? "лучшая"
      : compare(best!.errors, config.errors).worse ? "хуже лучшей" : "не отличить от лучшей",
    versus: config.complete && config !== best ? compare(best!.errors, config.errors) : null,
  }));
  const cheapest = ranked.filter(config => config.price !== null
    && (config.verdict === "лучшая" || config.verdict === "не отличить от лучшей"))
    .sort((a, b) => a.price! - b.price!)[0]?.name;

  const perModel = modelKeys.flatMap(model => {
    const mine = ranked.filter(config => config.model === model);
    if (!mine.length) return [];
    const full = mine.filter(config => config.complete);
    const top = [...full].sort((a, b) => a.error! - b.error!)[0] ?? mine[0]!;
    return [{ model, best: top, honest: honestError(full.map(config => config.errors)) }];
  });

  return { essays: marked, configs: ranked, perModel, cheapest, stale };
}

export type Evaluation = ReturnType<typeof evaluate>;

export const esc = (value: unknown) => String(value)
  .replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

const num = (value: number | null, digits = 2) => value === null ? "–" : value.toFixed(digits);
const money = (value: number | null) => value === null ? "нет данных" : value.toFixed(2);
const signed = (value: number | null) => value === null ? "–" : (value > 0 ? "+" : "") + value.toFixed(2);
const percent = (value: number | null) => value === null ? "–" : Math.round(value * 100) + "%";
const span = (range: [number, number] | null, show = num) => range ? `${show(range[0])} … ${show(range[1])}` : "–";
const seconds = (ms: number | null) => ms === null ? "–" : (ms / 1000).toFixed(1);

/** Cells are escaped here, so nothing from a model or a file name gets in as markup. */
function table(head: string[], rows: (string | { text: string; mark: string })[][]) {
  const cell = (value: (typeof rows)[number][number], i: number) => {
    const tag = i ? "td" : "th scope=\"row\"";
    const end = i ? "td" : "th";
    return typeof value === "string" ? `<${tag}>${esc(value)}</${end}>` : `<${tag} class="${esc(value.mark)}">${esc(value.text)}</${end}>`;
  };
  return `<div class="scroll"><table><thead><tr>${head.map(name => `<th scope="col">${esc(name)}</th>`).join("")}</tr></thead>`
    + `<tbody>${rows.map(row => `<tr>${row.map(cell).join("")}</tr>`).join("")}</tbody></table></div>`;
}

const style = `:root{color-scheme:light dark;--line:#ccc;--soft:#f3f3f3;--bad:#a40000;--good:#0b6b2b}
@media (prefers-color-scheme:dark){:root{--line:#444;--soft:#222;--bad:#ff9b9b;--good:#8fdca8}}
body{font-family:system-ui,sans-serif;line-height:1.45;margin:0 auto;padding:16px;max-width:1200px}
.scroll{overflow-x:auto}table{border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:.9rem}
th,td{border:1px solid var(--line);padding:4px 8px;text-align:right;white-space:nowrap}
th:first-child{text-align:left}thead th{background:var(--soft)}
.exact{color:var(--good);font-weight:700}.big{color:var(--bad);font-weight:700;text-decoration:underline}
.fake{border:4px solid var(--bad);color:var(--bad);font-size:2.5rem;font-weight:800;text-align:center;padding:8px}
.note{background:var(--soft);padding:8px 12px}`;

export function reportHtml(result: Evaluation, fake: boolean, subscription = false) {
  const { essays, configs, perModel, cheapest, stale } = result;
  const verdict = (config: Evaluation["configs"][number]) =>
    config.verdict + (config.name === cheapest ? ", самая дешёвая из неотличимых" : "");
  const sorted = [...configs].sort((a, b) => Number(b.complete) - Number(a.complete) || (a.error ?? 99) - (b.error ?? 99));

  const main = table(
    ["Конфигурация", "Вывод", "Ошибка", "95% интервал", "Разница с лучшей, 95%", "Task 1", "Task 2", "Эссе", "Проверки",
      "Цена 1000 проверок, $"],
    sorted.map(c => [c.name, verdict(c), num(c.error), span(c.interval), span(c.versus?.interval ?? null, signed),
      num(c.task1), num(c.task2), `${c.scored} из ${essays.length}`, `${c.issued} из ${c.expected}`, money(c.price)]));
  const shape = table(
    ["Конфигурация", "Смещение", ...buckets.map(bucket => "Смещение " + bucket.name), "В пределах 0.5", "Точных",
      "Ошибки от 1.0", "После поправки", "Среднее прогонов", "Разброс"],
    sorted.map(c => [c.name, signed(c.bias), ...c.biases.map(signed), percent(c.half), percent(c.exact), percent(c.big),
      num(c.corrected), num(c.averaged), num(c.spread)]));
  const work = table(
    ["Конфигурация", "Отказы (запросы)", "Потерянные цитаты", "Медиана времени, с", "Максимум, с"],
    sorted.map(c => [c.name, String(c.refused), `${c.lost} из ${c.quotes}`, seconds(c.median), seconds(c.slowest)]));
  const models = table(
    ["Модель", "Лучший вариант", "Ошибка", "Честная ошибка после подбора", "Цена 1000 проверок, $"],
    perModel.map(m => [m.model, m.best.name, num(m.best.error), num(m.honest), money(m.best.price)]));

  const byCriterion = sorted.filter(c => c.criteria.length);
  const criteria = byCriterion.length ? "<h2>По критериям</h2><p>Ошибка / смещение.</p>" + table(
    ["Конфигурация", ...criterionIds],
    byCriterion.map(c => [c.name, ...c.criteria.map(item => `${num(item.error)} / ${signed(item.bias)}`)])) : "";

  const perEssay = table(
    ["Эссе", "Task", "Человек", ...perModel.map(m => m.best.name)],
    essays.map(essay => [essay.id, String(essay.task), String(essay.human.band), ...perModel.map(({ best }) => {
      const bands = best.checks.get(essay.id)?.map(check => check.band);
      if (!bands) return "отказ";
      const value = String(+mean(bands)!.toFixed(2));
      const error = best.errors.get(essay.id)!;
      return error === 0 ? { text: "✓ " + value, mark: "exact" } : error >= 1 ? { text: "✗ " + value, mark: "big" } : value;
    })]));

  const reasons = sorted.flatMap(c => [...c.reasons].map(([reason, count]) => [c.name, reason, String(count)]));

  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${fake ? "FAKE DATA. " : ""}Сравнение моделей</title><style>${style}</style></head><body>
${fake ? "<p class=\"fake\">FAKE DATA</p><p>Ответы выдуманы: это проверка стенда, а не моделей.</p>" : ""}
<h1>Сравнение моделей</h1>
${subscription ? "<p class=\"note\">Модели Claude запущены по подписке через <code>claude -p</code>. Цена посчитана по прайсу из числа токенов; "
    + "claude -p добавляет свои служебные токены, поэтому это оценка. Импортированные ответы (GPT) без usage-файлов – без цены.</p>" : ""}
<p class="note"><strong>На ${essays.length} эссе можно только отсеять слабых. Победителя такой набор не доказывает.</strong></p>
<p>Устаревших строк (эссе или промпт изменились), не учтены: ${stale}.</p>
<h2>Модели</h2>${models}
<h2>Конфигурации</h2>${main}
<h2>Смещение и точность</h2>${shape}
<h2>Отказы, цитаты, время</h2>${work}
${criteria}
<h2>Эссе</h2><p>Каждая модель в своём лучшем варианте. ✓ – балл точный, ✗ – ошибка от 1.0.</p>${perEssay}
${reasons.length ? "<h2>Причины отказов</h2>" + table(["Конфигурация", "Причина", "Сколько"], reasons) : ""}
</body></html>
`;
}

export async function writeReport(folder: string, fake: boolean, log: (line: string) => void = console.log, subscription = false) {
  const { essays, anchors } = await loadEssays(folder);
  const rows = readRows(resultsFile(folder, fake, subscription));
  const flag = fake ? " --fake" : subscription ? " --subscription" : "";
  if (!rows.length) throw new BenchError(`No results yet. Run: npm run bench -- --yes${flag}`);
  const result = evaluate(essays, anchors, rows);
  const file = join(folder, "runs", subscription ? "report.subscription.html" : "report.html");
  mkdirSync(join(folder, "runs"), { recursive: true });
  writeFileSync(file, reportHtml(result, fake, subscription));
  if (fake) log("FAKE DATA");
  log(`На ${essays.length} эссе можно только отсеять слабых. Победителя такой набор не доказывает.`);
  for (const c of result.configs) {
    log(`${c.name.padEnd(40)} ошибка ${num(c.error)}  смещение ${signed(c.bias)}  в 0.5: ${percent(c.half)}  `
      + `эссе ${c.scored}/${essays.length}  $${money(c.price)}/1000  ${c.verdict}${c.name === result.cheapest ? ", дешёвая" : ""}`);
  }
  if (result.stale) log(`Устаревших строк: ${result.stale}.`);
  log("Report: " + file);
  return result;
}

if (import.meta.main) {
  const folder = fileURLToPath(new URL("../graded/", import.meta.url));
  await writeReport(folder, process.argv.includes("--fake"), console.log, process.argv.includes("--subscription")).catch(error => {
    console.error(error instanceof BenchError ? error.message : `Failed: ${(error as Error).name}`);
    process.exitCode = 1;
  });
}
