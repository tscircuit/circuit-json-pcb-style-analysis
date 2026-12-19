import { expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import type { CircuitJson, PcbTraceRoutePoint } from "circuit-json"
import { analyzePcbStyle } from "../lib"
import { buildAnalysisContext } from "../lib/segments"

const wire = (
  x: number,
  y: number,
  layer: "top" | "bottom" | "inner1" = "top",
  width = 0.2,
  end_width?: number,
): PcbTraceRoutePoint => ({
  route_type: "wire",
  x,
  y,
  width,
  ...(end_width !== undefined ? { end_width } : {}),
  layer,
})

const circuit = (route: PcbTraceRoutePoint[]): CircuitJson => [
  { type: "pcb_trace", pcb_trace_id: "trace_1", route },
]

test("buildAnalysisContext preserves wire-to-via segments even when via layers are reversed", () => {
  const cj = circuit([
    wire(0, 0, "top"),
    { route_type: "via", x: 10, y: 2, from_layer: "bottom", to_layer: "top" },
    wire(20, 4, "bottom"),
  ])

  const ctx = buildAnalysisContext(cj)
  expect(ctx.segments).toHaveLength(2)
  expect(
    ctx.segments.map((s) => [s.startRouteIndex, s.endRouteIndex, s.layer]),
  ).toEqual([
    [0, 1, "top"],
    [1, 2, "bottom"],
  ])

  const { issues } = analyzePcbStyle(cj, {
    issueTypes: ["PcbTraceSegmentOddAngle"],
  })
  expect(issues).toHaveLength(2)

  // A wire on an unrelated layer must still not connect to the via.
  const unrelated = circuit([
    wire(0, 0, "inner1"),
    { route_type: "via", x: 10, y: 2, from_layer: "bottom", to_layer: "top" },
  ])
  expect(buildAnalysisContext(unrelated).segments).toEqual([])
})

test("buildAnalysisContext rejects non-positive or non-finite wire widths even when the other width is positive", () => {
  expect(() =>
    buildAnalysisContext(circuit([wire(0, 0, "top", 0.5, -1), wire(10, 0)])),
  ).toThrow("invalid wire width")

  expect(() =>
    buildAnalysisContext(circuit([wire(0, 0, "top", 0.5, 0), wire(10, 0)])),
  ).toThrow("invalid wire width")

  expect(() =>
    buildAnalysisContext(circuit([wire(0, 0, "top", -0.5, 0.5), wire(10, 0)])),
  ).toThrow("invalid wire width")
})

test("analyzePcbStyle rejects unknown issueTypes instead of silently returning no issues", () => {
  const cj = circuit([wire(0, 0), wire(10, 2)])
  expect(() =>
    analyzePcbStyle(cj, {
      issueTypes: ["PcbTraceUnknown" as never],
    }),
  ).toThrow("Unsupported issueType")
})

test("CLI rejects empty --issue-type string with exit code 2", () => {
  const cli = resolve(import.meta.dir, "../lib/cli.ts")
  const fixture = resolve(
    import.meta.dir,
    "assets/pd-power-supply.circuit.json",
  )
  const result = spawnSync(
    process.execPath,
    [cli, fixture, "--issue-type", ""],
    { encoding: "utf8" },
  )
  expect(result.status).toBe(2)
  expect(result.stdout).toBe("")
  expect(result.stderr).toContain("--issue-type must be odd-angle or staircase")
})
