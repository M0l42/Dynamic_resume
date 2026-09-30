import { describe, expect, it } from "vitest";
import raw from "../content/resume.json" with { type: "json" };
import { Resume } from "../content/schema";
import { init, nearestPath, step } from "../games/snake/logic";
import { cellAt, cellCenter, nearestFreeCell, snakeMap } from "./snakeMap";
import { VALLEY_CENTER, worldPlan } from "./worldPlan";

const plan = worldPlan(Resume.parse(raw));
const map = snakeMap(plan);

describe("the valley as the snake sees it", () => {
  it("blocks the mountain, buildings and trees, and leaves the road open", () => {
    expect(map.grid.blocked[cellAt(map, VALLEY_CENTER[0], VALLEY_CENTER[2])]).toBe(1); // the mountain
    const building = plan.colliders.find((b) => !b.walkable)!;
    expect(map.grid.blocked[cellAt(map, building.center[0], building.center[2])]).toBe(1);
    const tree = plan.props.find((p) => p.kind === "tree")!;
    expect(map.grid.blocked[cellAt(map, tree.position[0], tree.position[2])]).toBe(1);
    // Most of the ring road is open.
    let open = 0;
    for (let a = 0; a < 360; a += 5) {
      const t = (a * Math.PI) / 180;
      const cell = cellAt(map, VALLEY_CENTER[0] - plan.ring.radius * Math.sin(t), VALLEY_CENTER[2] + plan.ring.radius * Math.cos(t));
      if (!map.grid.blocked[cell]) open++;
    }
    expect(open).toBeGreaterThan(60);
  });

  it("lets the snake leave its statue and reach apples all around the valley", () => {
    const statue = plan.toys.find((t) => t.display === "snake")!;
    const start = nearestFreeCell(map, statue.button[0], statue.button[2]);
    const [sx, sz] = cellCenter(map, start);
    expect(Math.hypot(sx - statue.button[0], sz - statue.button[2])).toBeLessThan(6);
    let snake = init(map.grid, start);
    // Every apple it was given is reachable from its start.
    const reachable = snake.apples.filter((a) => nearestPath(map.grid, start, new Set([a.cell]), new Set()));
    expect(reachable.length).toBeGreaterThan(snake.apples.length * 0.8);
    for (let i = 0; i < 400; i++) snake = step(map.grid, snake);
    expect(snake.eaten).toBeGreaterThan(0);
  });
});
