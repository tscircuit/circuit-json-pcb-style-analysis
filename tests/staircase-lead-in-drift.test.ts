import { expect, test } from "bun:test"
import type { CircuitJson, PcbTraceRoutePoint } from "circuit-json"
import { analyzePcbStyle } from "../lib"

test("StaircaseTraceSolver detects staircases preceded by slightly drifted lead-in steps", () => {
  const headingsDeg = [0, 45, 3, 48, 6, 48, 6, 48, 6]
  const stepLengthMm = 0.4
  let x = 0
  let y = 0
  const route: PcbTraceRoutePoint[] = [
    { route_type: "wire", x, y, width: 0.2, layer: "top" },
  ]
  for (const deg of headingsDeg) {
    const rad = (deg * Math.PI) / 180
    x += stepLengthMm * Math.cos(rad)
    y += stepLengthMm * Math.sin(rad)
    route.push({ route_type: "wire", x, y, width: 0.2, layer: "top" })
  }

  const cj: CircuitJson = [
    {
      type: "pcb_trace",
      pcb_trace_id: "trace_lead_in",
      route,
    },
  ]

  const result = analyzePcbStyle(cj, { issueTypes: ["PcbTraceStaircase"] })
  expect(result.issues).toHaveLength(1)
  const issue = result.issues[0]
  if (issue?.lineItemType !== "PcbTraceStaircase") {
    throw new Error("Expected PcbTraceStaircase issue")
  }
  expect(issue.bendCount).toBe(7)
  expect(issue.startRouteIndex).toBe(1)
  expect(issue.endRouteIndex).toBe(9)
})
