import { expect, it } from "vitest";
import { controllerOffset } from "./useControllerData";

it("maps signed controller wear and geometry without scaling", () => {
  const row = { timestamp: "", xWearMm: -0.1, zWearMm: 0, tool_geometry_x_mm: 2, tool_geometry_z_mm: 5 };
  expect(controllerOffset(row, "x")).toEqual({ wear: -0.1, geometry: 2, offset: 1.9 });
  expect(controllerOffset(row, "z")).toEqual({ wear: 0, geometry: 5, offset: 5 });
});
it("supports documented snake-case wear and leaves missing geometry/offset empty", () => {
  expect(controllerOffset({ timestamp: "", tool_wear_x_mm: 0.2 }, "x")).toEqual({ wear: 0.2, geometry: null, offset: null });
  expect(controllerOffset(undefined, "z")).toEqual({ wear: null, geometry: null, offset: null });
});


it("reads documented geometry and keeps valid zero while rejecting missing or invalid fields", () => {
  expect(controllerOffset({ timestamp: "", tool_wear_x_mm: -0.12, tool_geometry_x_mm: 0 }, "x"))
    .toEqual({ wear: -0.12, geometry: 0, offset: -0.12 });
  expect(controllerOffset({ timestamp: "", tool_geometry_z_mm: 5 }, "z"))
    .toEqual({ wear: null, geometry: 5, offset: null });
  expect(controllerOffset({ timestamp: "", zWearMm: -0.004, tool_geometry_z_mm: null }, "z"))
    .toEqual({ wear: -0.004, geometry: null, offset: null });
  expect(controllerOffset({ timestamp: "", zWearMm: 0, tool_geometry_z_mm: Number.NaN }, "z"))
    .toEqual({ wear: 0, geometry: null, offset: null });
});
