import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { FacetValues } from "./facet-values";

const options = Array.from({ length: 9 }, (_, index) => ({
  value: `value-${index}`,
  label: `Option ${index}`,
  count: index + 1,
}));

describe("collapsed facet values", () => {
  test("shows six values and offers the remaining count", () => {
    const html = renderToStaticMarkup(<FacetValues options={options} selected={[]} onToggle={() => {}} />);

    expect(html.match(/<label\b/g)).toHaveLength(6);
    expect(html).toContain("Xem thêm (3)");
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("Option 6");
  });

  test("keeps selections beyond the first six visible and excludes them from the hidden count", () => {
    const html = renderToStaticMarkup(<FacetValues options={options} selected={["value-8"]} onToggle={() => {}} />);

    expect(html.match(/<label\b/g)).toHaveLength(7);
    expect(html).toContain("Option 8");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Xem thêm (2)");
    expect(html).not.toContain("Option 6");
  });

  test("does not offer expansion when every value is already visible", () => {
    const cases: [typeof options, string[]][] = [
      [options.slice(0, 6), []],
      [options, options.map((option) => option.value)],
    ];
    for (const [values, selected] of cases) {
      const html = renderToStaticMarkup(<FacetValues options={values} selected={selected} onToggle={() => {}} />);

      expect(html).not.toContain("Xem thêm");
    }
  });
});
