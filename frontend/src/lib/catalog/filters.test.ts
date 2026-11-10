import { describe, expect, test } from "vitest";
import {
  type CatalogFilters,
  parseFilters,
  toSearchParams,
  toggleValue,
  withFilter,
} from "./filters";

const defaults: CatalogFilters = {
  brands: [],
  specs: {},
  sort: "newest",
  page: 0,
};

describe("catalog filters", () => {
  test("round-trips a full set of filters with comma-separated lists", () => {
    const filters: CatalogFilters = {
      category: "laptop",
      brands: ["apple", "dell"],
      minPrice: 0,
      maxPrice: 30000000,
      q: "máy tính C++",
      specs: { ram: ["8GB", "16GB"], storage: ["512GB"] },
      sort: "price_asc",
      page: 2,
    };
    const params = toSearchParams(filters);

    expect(params.getAll("brand")).toEqual(["apple,dell"]);
    expect(params.getAll("spec.ram")).toEqual(["8GB,16GB"]);
    expect(parseFilters(params)).toEqual(filters);
  });

  test("omits defaults, including the contextual search sort", () => {
    expect(parseFilters(new URLSearchParams())).toEqual(defaults);
    expect(toSearchParams(defaults).toString()).toBe("");
    expect(
      toSearchParams({ ...defaults, q: "iphone", sort: "relevance" }).toString(),
    ).toBe("q=iphone");
    expect(toSearchParams({ ...defaults, q: "iphone" }).get("sort")).toBe("newest");
  });

  test.each(["-1", "abc", "1.5", "Infinity", "9007199254740992"])(
    "resets invalid page %s to zero",
    (page) => {
      expect(parseFilters(new URLSearchParams({ page })).page).toBe(0);
    },
  );

  test("uses a contextual default for unknown sort values", () => {
    expect(parseFilters(new URLSearchParams("sort=unknown")).sort).toBe("newest");
    expect(parseFilters(new URLSearchParams("q=iphone&sort=unknown")).sort).toBe("relevance");
    expect(parseFilters(new URLSearchParams("q=++&sort=unknown")).sort).toBe("newest");
  });

  test.each(["abc", "-1", "Infinity", "", "1.5"])(
    "ignores invalid VND price %s",
    (price) => {
      const filters = parseFilters(new URLSearchParams({ minPrice: price, maxPrice: price }));
      expect(filters.minPrice).toBeUndefined();
      expect(filters.maxPrice).toBeUndefined();
    },
  );

  test("ignores empty values and trims query and list entries", () => {
    expect(
      parseFilters(new URLSearchParams("category=&q=++iphone++&brand=apple,,+dell&spec.ram=,8GB,16GB,&spec.=x&spec.empty=")),
    ).toEqual({
      ...defaults,
      q: "iphone",
      brands: ["apple", "dell"],
      specs: { ram: ["8GB", "16GB"] },
      sort: "relevance",
    });
  });

  test.each<Partial<CatalogFilters>>([
    { category: "laptop" },
    { brands: ["apple"] },
    { minPrice: 1000000 },
    { maxPrice: 20000000 },
    { q: "iphone" },
    { specs: { ram: ["16GB"] } },
    { sort: "price_desc" },
    { page: 9 },
  ])("resets pagination when applying %j without mutating input", (patch) => {
    const original = { ...defaults, page: 4 };
    expect(withFilter(original, patch)).toEqual({ ...original, ...patch, page: 0 });
    expect(original.page).toBe(4);
  });

  test("toggles list membership without mutating the list", () => {
    const brands = ["apple", "dell"];
    expect(toggleValue(brands, "apple")).toEqual(["dell"]);
    expect(toggleValue(brands, "samsung")).toEqual(["apple", "dell", "samsung"]);
    expect(brands).toEqual(["apple", "dell"]);
  });
});
