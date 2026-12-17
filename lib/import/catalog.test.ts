import { describe, expect, it } from "vitest";
import { DATASET_INFO } from "./catalog";
import { COLUMNS, DATASETS, validateTable } from "./datasets";

describe("DATASET_INFO examples", () => {
  it.each(DATASETS)("%s example (shown in the template's Read me) is a valid row", (dataset) => {
    const values = Object.fromEntries(COLUMNS[dataset].map((c, i) => [c, DATASET_INFO[dataset].example[i] ?? ""]));
    const { rows, errors } = validateTable(dataset, { header: COLUMNS[dataset], records: [{ line: 2, values }] });
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
  });
});
