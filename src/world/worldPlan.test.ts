import { describe, expect, it } from "vitest";
import raw from "../content/resume.json" with { type: "json" };
import { Resume } from "../content/schema";
import { BARRIER_ARENA, BILLBOARD, BOUNDARY_RADIUS, footprintOf, SIGN_CLEARANCE, FOOTPATH_WIDTH, GYM_ROAD_WIDTH, distToFootpath, RIM, TOTEM_SIZE, WORLD_RADIUS, gatePostColliders, signCollider, SECRET_ROAD_CLEARANCE, boxRadius, exhibitIds, installationColliders, worldPlan, type Box, type Vec3, type WorldPlan } from "./worldPlan";
import { DOOR_X } from "./restaurant";

const resume = Resume.parse(raw);
const plan = worldPlan(resume);

const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const fromCenter = (p: WorldPlan, v: Vec3) => flat(v, p.ring.center);
const allBuildings = (p: WorldPlan) => [...p.towns.flatMap((t) => t.buildings), ...p.workshop];
/** Angle on the ring, θ = 0 at spawn (south), increasing clockwise; matches worldPlan.ringPoint. */
const thetaOf = (p: WorldPlan, v: Vec3) => Math.atan2(-(v[0] - p.ring.center[0]), v[2] - p.ring.center[2]);

function checkNoOverlaps(p: WorldPlan) {
  const boxes = allBuildings(p).map((b) => b.box);
  boxes.forEach((a: Box, i) =>
    boxes.slice(i + 1).forEach((b) => {
      expect(flat(a.center, b.center), `${a.center} vs ${b.center}`).toBeGreaterThan(boxRadius(a) + boxRadius(b) + 1);
    }),
  );
  const roadHalf = p.ring.width / 2;
  for (const b of boxes) {
    // Clear of the road band and of the mountain.
    expect(Math.abs(fromCenter(p, b.center) - p.ring.radius) - boxRadius(b)).toBeGreaterThan(roadHalf);
    expect(fromCenter(p, b.center) - boxRadius(b)).toBeGreaterThan(p.mountain.radius);
  }
}

/** The exhibit a project appears as: its theme's building when it is grouped in one, else its own. */
const exhibitOf = (p: { id: string; theme?: string }) => p.theme ?? p.id;

describe("worldPlan: ring valley (real resume.json)", () => {
  it("gives every career, study, place, project, hobby, side job and secret exactly one exhibit", () => {
    const expected = [
      ...resume.career,
      ...resume.career.flatMap((c) => c.places ?? []),
      ...resume.studies,
      ...resume.projects.filter((p) => !p.theme),
      ...(resume.themes ?? []),
      ...resume.hobbies,
      ...(resume.sideJobs ?? []),
      ...(resume.secrets ?? []),
    ]
      .map((e) => e.id)
      .sort();
    expect(plan.placesDropped).toBe(false);
    expect(exhibitIds(plan).sort()).toEqual(expected);
  });

  it("hides secrets well off the road, and places every one of them", () => {
    const secrets = plan.exhibits.filter((e) => e.kind === "secret");
    expect(secrets).toHaveLength(resume.secrets?.length ?? 0);
    for (const s of secrets) {
      const offRoad = Math.abs(fromCenter(plan, s.position) - plan.ring.radius) - plan.ring.width / 2;
      expect(offRoad, `${s.id} is hidden`).toBeGreaterThan(SECRET_ROAD_CLEARANCE);
      expect(flat(s.position, [0, 0, 0])).toBeGreaterThan(plan.plazaRadius + SECRET_ROAD_CLEARANCE);
    }
    // The one tied to Marseille hides near Marseille.
    const marseille = plan.towns.find((t) => t.id === "marseille")!;
    const arm = secrets.find((s) => s.id === "mind-controlled-arm")!;
    expect(Math.abs(thetaOf(plan, arm.position) - marseille.theta)).toBeLessThan(0.6);
  });

  it("gives every building a style that faces the road, and dresses jobs with their places", () => {
    for (const b of allBuildings(plan)) expect(["office", "shop", "cafe", "lab", "garage", "school", "tower", "chapel"]).toContain(b.style);
    const cenareo = plan.towns.find((t) => t.id === "cenareo-city")!;
    expect(cenareo.buildings.length).toBeGreaterThanOrEqual(8); // 2 jobs + 6 places
  });

  it("scatters trees and rocks clear of every path, building, sign, hill and each other", () => {
    const trees = plan.props.filter((p) => p.kind === "tree");
    expect(trees.length).toBeGreaterThan(60);
    const roadHalf = plan.ring.width / 2;
    for (const p of plan.props) {
      expect(Math.abs(fromCenter(plan, p.position) - plan.ring.radius)).toBeGreaterThan(roadHalf + p.size);
      expect(flat(p.position, [0, 0, 0])).toBeGreaterThan(plan.plazaRadius + p.size);
      for (const b of plan.colliders) expect(flat(p.position, b.center)).toBeGreaterThan(boxRadius(b) + p.size);
      for (const e of plan.exhibits) expect(flat(p.position, e.position)).toBeGreaterThan(e.radius + p.size);
      for (const h of plan.hills) expect(flat(p.position, h.center)).toBeGreaterThan(h.radius + p.size);
    }
    plan.props.forEach((a, i) => plan.props.slice(i + 1).forEach((b) => expect(flat(a.position, b.position)).toBeGreaterThan(a.size + b.size)));
  });

  it("varies Cenareo City's screens: totems on some buildings, screens built into others", () => {
    const last = plan.towns.at(-1)!;
    const styles = last.buildings.map((b) => b.dooh);
    expect(styles.every((d) => d !== undefined)).toBe(true);
    expect(new Set(styles).size).toBeGreaterThan(1);
    expect(styles.filter((d) => d === "totem").length).toBeLessThan(styles.length / 2);
    // Other towns have no DOOH dressing.
    for (const t of plan.towns.slice(0, -1)) expect(t.buildings.every((b) => b.dooh === undefined)).toBe(true);
  });

  it("puts DOOH totems elsewhere too, off the road and the trail, and solid", () => {
    expect(plan.totems.length).toBeGreaterThanOrEqual(plan.towns.length + 1);
    for (const t of plan.totems) {
      expect(Math.abs(fromCenter(plan, t.center) - plan.ring.radius)).toBeGreaterThan(plan.ring.width / 2 + 0.5);
      expect(Math.abs(t.center[0]) > plan.trail.width / 2 + 0.5 || t.center[2] > 0).toBe(true);
      expect(plan.colliders).toContain(t);
      for (const b of plan.colliders.filter((c) => !plan.totems.includes(c))) {
        expect(flat(t.center, b.center)).toBeGreaterThan(boxRadius(b) + 0.6);
      }
    }
  });

  it("dresses many workshop buildings with screens (every website's shows its site; set pieces never)", () => {
    const buildings = plan.workshop.filter((b) => b.display === "building");
    const withScreens = buildings.filter((b) => b.dooh !== undefined).length;
    expect(withScreens).toBeGreaterThan(buildings.length / 3);
    for (const b of buildings.filter((b) => b.screenshot)) expect(b.dooh).toBeDefined();
    for (const b of plan.workshop.filter((w) => w.display !== "building")) expect(b.dooh).toBeUndefined();
  });

  it("stands set pieces in for some projects: the snake statue, the life grid (walkable), the book", () => {
    for (const pr of resume.projects.filter((p) => p.display && p.display !== "building")) {
      const b = plan.workshop.find((w) => w.exhibitId === pr.id)!;
      expect(b.display).toBe(pr.display);
      expect(b.box.size).toEqual(footprintOf(pr.display!));
      // The grid is set in the ground: you walk across it. The statue and the book are solid.
      expect(Boolean(b.box.walkable)).toBe(pr.display === "life");
    }
  });

  it("gives every toy a button you can reach: clear of buildings, totems and signs, and a footage button for each video", () => {
    // Footage on a plain building gets the "every screen" button; a set piece's (the shredder) plays in its panel.
    const withVideo = resume.projects.filter((p) => p.video && !p.course && (p.display ?? "building") === "building").map((p) => p.id);
    expect(withVideo.length).toBeGreaterThan(0);
    expect(plan.toys.filter((t) => t.display === "video").map((t) => t.id).sort()).toEqual(withVideo.sort());
    /** How far a ground point sits outside a box's footprint (negative: inside). */
    const outside = (at: Vec3, b: Box) => {
      const [dx, dz] = [at[0] - b.center[0], at[2] - b.center[2]];
      const [c, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
      const [x, z] = [dx * c - dz * sn, dx * sn + dz * c];
      return Math.hypot(Math.max(0, Math.abs(x) - b.size[0] / 2), Math.max(0, Math.abs(z) - b.size[2] / 2)) || -1;
    };
    const solid = [...plan.colliders.filter((b) => !b.walkable), ...plan.exhibits.filter((e) => e.kind !== "secret").map(signCollider)];
    for (const t of plan.toys.filter((t) => t.building)) {
      for (const b of solid) expect(outside(t.button, b), `${t.id}'s button vs box at ${b.center}`).toBeGreaterThan(0.5);
      // Beside its own set piece or building, not the neighbor's.
      const nearest = allBuildings(plan).sort((a, b) => flat(t.button, a.box.center) - flat(t.button, b.box.center))[0]!;
      expect(nearest.exhibitId).toBe(t.id);
    }
  });

  it("stands the gym hall outside the road behind the workshop: a door to walk in by, every station reachable inside", () => {
    const gym = plan.gym!;
    expect(gym).not.toBeNull();
    const [w, , d] = gym.size;
    // Outside the ring road, past the workshop's roadside row, on the workshop's side.
    expect(fromCenter(plan, gym.center) - plan.ring.radius).toBeGreaterThan(plan.ring.width / 2 + 20);
    const workshopThetas = plan.workshop.map((b) => thetaOf(plan, b.box.center));
    expect(thetaOf(plan, gym.center)).toBeLessThan(0);
    expect(thetaOf(plan, gym.center)).toBeGreaterThan(Math.min(...workshopThetas) - 0.5);
    // The door faces the road and nothing solid blocks the way in.
    const local = (at: Vec3): [number, number] => {
      const [dx, dz] = [at[0] - gym.center[0], at[2] - gym.center[2]];
      return [dx * Math.cos(gym.yaw) - dz * Math.sin(gym.yaw), dx * Math.sin(gym.yaw) + dz * Math.cos(gym.yaw)];
    };
    const inBox = (at: Vec3, b: Box, margin = 0) => {
      const [dx, dz] = [at[0] - b.center[0], at[2] - b.center[2]];
      const [c, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
      return Math.abs(dx * c - dz * sn) < b.size[0] / 2 + margin && Math.abs(dx * sn + dz * c) < b.size[2] / 2 + margin;
    };
    const world = (x: number, z: number): Vec3 => [gym.center[0] + x * Math.cos(gym.yaw) + z * Math.sin(gym.yaw), 0, gym.center[2] - x * Math.sin(gym.yaw) + z * Math.cos(gym.yaw)];
    expect(fromCenter(plan, world(0, -d / 2 - 3))).toBeLessThan(fromCenter(plan, world(0, d / 2)));
    for (const z of [-d / 2 - 2, -d / 2, -d / 2 + 2, 0]) for (const x of [-1.2, 0, 1.2]) {
      for (const b of plan.colliders) expect(inBox(world(x, z), b, 0.3), `door lane at ${x},${z}`).toBe(false);
    }
    // A road spur runs from the ring road's edge to the door, clear of everything solid and of trees.
    const spur = gym.road;
    expect(Math.abs(Math.hypot(spur.from[0] - plan.ring.center[0], spur.from[1] - plan.ring.center[2]) - (plan.ring.radius + plan.ring.width / 2 - 0.5))).toBeLessThan(0.01);
    expect(distToFootpath(world(0, -d / 2), spur)).toBeLessThan(0.05);
    for (const b of plan.colliders) expect(distToFootpath(b.center, spur), `solid ${b.center} on the gym road`).toBeGreaterThan(Math.min(b.size[0], b.size[2]) / 2 + 1.5);
    for (const pr of plan.props) expect(distToFootpath(pr.position, spur), `${pr.kind} on the gym road`).toBeGreaterThan(pr.size + GYM_ROAD_WIDTH / 2);
    for (const h of plan.hills) expect(distToFootpath(h.center, spur)).toBeGreaterThan(h.radius);
    // Every station's spot is inside, free to stand on, and not shared.
    const stations = plan.toys.filter((t) => t.id.startsWith("gym"));
    expect(stations.length).toBeGreaterThanOrEqual(10);
    for (const kind of ["squat", "treadmill"]) expect(plan.gym!.stations.filter((st) => st.kind === kind).length).toBeGreaterThanOrEqual(2);
    expect(plan.gym!.stations.filter((st) => st.kind === "bench").length).toBeGreaterThanOrEqual(3);
    expect(plan.gym!.stations.filter((st) => st.kind === "pullup").length).toBeGreaterThanOrEqual(2);
    for (const t of stations) {
      const [x, z] = local(t.button);
      expect(Math.abs(x), t.id).toBeLessThan(w / 2 - 1);
      expect(Math.abs(z), t.id).toBeLessThan(d / 2 - 1);
      for (const b of plan.colliders) expect(inBox(t.button, b, 0.3), `${t.id} stands inside a solid`).toBe(false);
      for (const o of stations.filter((o) => o !== t)) expect(flat(t.button, o.button), `${t.id} vs ${o.id}`).toBeGreaterThan(2.1);
    }
  });

  it("stands the high school game's barrier beside its secret, hidden, with room around it to fight", () => {
    const secrets = (resume.secrets ?? []).filter((sc) => sc.game === "barrier");
    expect(secrets.length).toBeGreaterThan(0);
    for (const sc of secrets) {
      const toy = plan.toys.find((t) => t.id === `${sc.id}-barrier`)!;
      expect(toy.display).toBe("barrier");
      const secret = plan.exhibits.find((e) => e.id === sc.id)!;
      expect(flat(toy.button, secret.position)).toBeCloseTo(5, 5);
      expect(Math.abs(fromCenter(plan, toy.button) - plan.ring.radius)).toBeGreaterThan(plan.ring.width / 2 + SECRET_ROAD_CLEARANCE);
      for (const p of plan.props) expect(flat(p.position, toy.button), `${p.kind} at ${p.position}`).toBeGreaterThan(BARRIER_ARENA - 0.5);
      for (const b of plan.colliders) expect(flat(b.center, toy.button) - boxRadius(b)).toBeGreaterThan(2);
    }
  });

  it("stops at the side jobs on the road just before their town (the burger joint, before Cenareo City)", () => {
    for (const job of resume.sideJobs ?? []) {
      // The burger joint is a walk-in restaurant of its own (plan.restaurant); other side jobs are buildings.
      const stop = plan.restaurant?.id === job.id ? { exhibitId: job.id, box: { center: plan.restaurant.center } } : allBuildings(plan).find((b) => b.exhibitId === job.id)!;
      const town = plan.towns.find((t) => t.buildings.some((b) => b.exhibitId === job.before))!;
      const before = plan.towns[plan.towns.indexOf(town) - 1]!;
      const at = thetaOf(plan, stop.box.center);
      // In the gap: past the previous town's last building, before this town's gate.
      expect(at).toBeGreaterThan(Math.max(...before.buildings.filter((b) => b.exhibitId !== job.id).map((b) => thetaOf(plan, b.box.center))));
      expect(at).toBeLessThan(thetaOf(plan, town.gate.position));
      expect(plan.exhibits.find((e) => e.id === job.id)).toBeDefined();
    }
  });

  it("stands the burger joint as a walk-in restaurant by the road: a door to walk in by, a till each side of the counter, a way to each", () => {
    const r = plan.restaurant!;
    expect(r).not.toBeNull();
    expect(r.choices.map((c) => c.name)).toEqual(["Big Mac", "Whopper"]);
    const [w, , d] = r.size;
    const local = (at: Vec3): [number, number] => {
      const [dx, dz] = [at[0] - r.center[0], at[2] - r.center[2]];
      return [dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw), dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)];
    };
    const world = (x: number, z: number): Vec3 => [r.center[0] + x * Math.cos(r.yaw) + z * Math.sin(r.yaw), 0, r.center[2] - x * Math.sin(r.yaw) + z * Math.cos(r.yaw)];
    const inBox = (at: Vec3, b: Box, margin = 0) => {
      const [dx, dz] = [at[0] - b.center[0], at[2] - b.center[2]];
      const [c, sn] = [Math.cos(b.yaw), Math.sin(b.yaw)];
      return Math.abs(dx * c - dz * sn) < b.size[0] / 2 + margin && Math.abs(dx * sn + dz * c) < b.size[2] / 2 + margin;
    };
    // The door faces the road, and nothing solid is in the way from outside to the counter.
    expect(fromCenter(plan, world(DOOR_X, -d / 2 - 3))).toBeLessThan(fromCenter(plan, world(DOOR_X, d / 2)));
    for (const z of [-d / 2 - 2, -d / 2, -d / 2 + 1, -d / 2 + 2.5]) for (const x of [DOOR_X - 1.2, DOOR_X, DOOR_X + 1.2]) {
      for (const b of plan.colliders) expect(inBox(world(x, z), b, 0.3), `door lane at ${x},${z}`).toBe(false);
    }
    // The exhibit's sign stands in front of the building, not in the doorway.
    const sign = plan.exhibits.find((e) => e.id === r.id)!;
    expect(local(sign.position)[1]).toBeLessThan(-d / 2);
    expect(Math.abs(local(sign.position)[0] - DOOR_X)).toBeGreaterThan(1.5);
    // One till toy per till, inside the room, free to stand on and not shared; and it can be walked to from the door.
    const tills = plan.toys.filter((t) => t.display === "order");
    expect(tills.length).toBe(2);
    expect(tills.map((t) => t.till!.side).sort()).toEqual([0, 1]);
    for (const t of tills) {
      const [x, z] = local(t.button);
      expect(Math.abs(x), t.id).toBeLessThan(w / 2 - 1);
      expect(Math.abs(z), t.id).toBeLessThan(d / 2 - 1);
      for (const b of plan.colliders) expect(inBox(t.button, b, 0.3), `${t.id} stands inside a solid`).toBe(false);
      // A straight walk from just inside the door to the till crosses nothing solid, or a lane of aisle does.
      const inside: [number, number] = [DOOR_X, -d / 2 + 1.5];
      const aisle: [number, number] = [x, 0.9];
      for (const [fx, fz] of [inside, [DOOR_X, 0.9], aisle] as [number, number][]) for (const b of plan.colliders) expect(inBox(world(fx, fz), b, 0.3), `${t.id}: aisle point ${fx},${fz}`).toBe(false);
    }
    expect(flat(tills[0]!.button, tills[1]!.button)).toBeGreaterThan(2.1);
    // Tables to set a tray down at, and a bin: inside, free to stand on, apart from every other button.
    const extras = plan.toys.filter((t) => t.display === "seat" || t.display === "bin");
    expect(extras.filter((t) => t.display === "seat").length).toBeGreaterThanOrEqual(3);
    expect(extras.filter((t) => t.display === "bin").length).toBe(1);
    for (const t of extras) {
      const [x, z] = local(t.button);
      expect(Math.abs(x), t.id).toBeLessThan(w / 2 - 0.6);
      expect(Math.abs(z), t.id).toBeLessThan(d / 2 - 0.6);
      for (const b of plan.colliders) expect(inBox(t.button, b, 0.3), `${t.id} stands inside a solid`).toBe(false);
      for (const o of [...tills, ...extras].filter((o) => o !== t)) expect(flat(t.button, o.button), `${t.id} vs ${o.id}`).toBeGreaterThan(2.1);
    }
    for (const till of r.tills) expect(flat(till.tray, r.center)).toBeLessThan(Math.hypot(w, d) / 2);
  });

  it("places the ring screen and the billboard in Cenareo City, clear of roads and buildings", () => {
    const kinds = plan.installations.map((i) => i.kind).sort();
    expect(kinds).toEqual(["billboard", "ring"]);
    const own = new Set(plan.installations.flatMap(installationColliders).map((b) => JSON.stringify(b)));
    for (const i of plan.installations) {
      const clearance = i.kind === "billboard" ? BILLBOARD.width / 2 : 2;
      expect(Math.abs(fromCenter(plan, i.center) - plan.ring.radius)).toBeGreaterThan(plan.ring.width / 2 + clearance);
      for (const b of plan.colliders.filter((b) => !own.has(JSON.stringify(b)))) {
        expect(flat(i.center, b.center), `${i.kind} vs box at ${b.center}`).toBeGreaterThan(boxRadius(b) + clearance);
      }
      // Near Cenareo City: within its stretch of the ring.
      const cenareo = plan.towns.at(-1)!;
      const nearest = Math.min(...cenareo.buildings.map((b) => flat(i.center, b.box.center)));
      expect(nearest).toBeLessThan(35);
      // Solid where it touches the ground.
      for (const c of installationColliders(i)) expect(plan.colliders).toContainEqual(c);
    }
  });

  it("makes every totem solid, including the ones in front of buildings", () => {
    const buildings = [...plan.towns.flatMap((t) => t.buildings), ...plan.workshop];
    const totemBoxes = plan.colliders.filter((c) => c.size === TOTEM_SIZE || c.size.join() === TOTEM_SIZE.join());
    const withTotem = buildings.filter((b) => b.dooh === "totem").length;
    expect(totemBoxes.length).toBe(plan.totems.length + withTotem);
  });

  it("gives signs and gate posts colliders where they stand", () => {
    for (const e of plan.exhibits.filter((e) => e.kind !== "secret")) {
      const box = signCollider(e);
      expect(flat(box.center, e.position)).toBeCloseTo(0, 5);
      expect(box.size[1]).toBeGreaterThan(2); // up to the board's top: no walking under it
    }
    for (const t of plan.towns) {
      const posts = gatePostColliders(t);
      expect(posts).toHaveLength(2);
      // The posts straddle the gate, far enough apart to walk between.
      expect(flat(posts[0]!.center, posts[1]!.center)).toBeGreaterThan(3);
      expect(flat(posts[0]!.center, t.gate.position) - flat(posts[1]!.center, t.gate.position)).toBeCloseTo(0, 5);
    }
  });

  it("closes the world with a continuous rim of hills too steep to walk or drive up", () => {
    const footprint = (h: (typeof plan.rim)[number]) => h.radius * Math.sqrt(1 - (1 - h.exposed!) ** 2);
    plan.rim.forEach((h, i) => {
      const next = plan.rim[(i + 1) % plan.rim.length]!;
      // Neighbours' footprints overlap: no gap to slip through.
      expect(flat(h.center, next.center)).toBeLessThan(footprint(h) + footprint(next) - 4);
      // Steepest at the foot: the slope where the sphere meets the ground.
      const depth = h.radius * (1 - h.exposed!);
      expect(Math.atan2(footprint(h), depth)).toBeGreaterThan(Math.PI / 4 + 0.1);
      // Beyond the populated valley, with open meadow in between.
      expect(fromCenter(plan, h.center) - footprint(h)).toBeGreaterThan(WORLD_RADIUS + 40);
    });
    // The car's safety reset only triggers past the rim.
    expect(BOUNDARY_RADIUS).toBeGreaterThan(RIM.radius + RIM.hillRadius);
    // Meadow trees stay inside the rim.
    for (const p of plan.props) expect(fromCenter(plan, p.position)).toBeLessThan(RIM.radius - RIM.hillRadius);
  });

  it("puts course projects in their course's town, next to it, and keeps them out of the workshop", () => {
    const courseProjects = resume.projects.filter((p) => p.course);
    expect(courseProjects.length).toBeGreaterThan(0);
    const workshopIds = new Set(plan.workshop.map((b) => b.exhibitId));
    for (const pr of courseProjects) {
      const study = resume.studies.find((st) => st.id === pr.course)!;
      const town = plan.towns.find((t) => t.id === study.townId)!;
      const ids = town.buildings.map((b) => b.exhibitId);
      expect(ids, pr.id).toContain(exhibitOf(pr));
      // After its course (the course's building comes first on the road).
      expect(ids.indexOf(exhibitOf(pr))).toBeGreaterThan(ids.indexOf(study.id));
      expect(workshopIds.has(exhibitOf(pr))).toBe(false);
    }
    // Every project (or its theme) appears exactly once in the world: a theme is one building for all its projects.
    const all = [...plan.workshop, ...plan.towns.flatMap((t) => t.buildings)].map((b) => b.exhibitId);
    for (const pr of resume.projects) expect(all.filter((id) => id === exhibitOf(pr))).toHaveLength(1);
  });

  it("tucks back-row buildings behind the road, each reached by a clear footpath from the road", () => {
    const backRow = [...new Set(resume.projects.filter((p) => p.course || p.offRoad).map(exhibitOf))];
    expect(backRow.length).toBeGreaterThan(0);
    expect(plan.footpaths).toHaveLength(backRow.length);
    const roadEdge = plan.ring.radius + plan.ring.width / 2;
    for (const f of plan.footpaths) {
      // Starts on the road's edge...
      expect(Math.abs(Math.hypot(f.from[0] - plan.ring.center[0], f.from[1] - plan.ring.center[2]) - roadEdge)).toBeLessThan(0.01);
      // ...and nothing solid stands on it.
      for (const b of plan.colliders) expect(distToFootpath(b.center, f)).toBeGreaterThan(boxRadius(b) + FOOTPATH_WIDTH / 2);
      for (const pr of plan.props) expect(distToFootpath(pr.position, f), `${pr.kind} on a footpath`).toBeGreaterThan(pr.size + FOOTPATH_WIDTH / 2);
      for (const h of plan.hills) expect(distToFootpath(h.center, f)).toBeGreaterThan(h.radius);
    }
    // Off-road side projects really are off the road: not on the roadside row.
    for (const pr of resume.projects.filter((p) => p.offRoad)) {
      const b = plan.workshop.find((w) => w.exhibitId === pr.id)!;
      expect(fromCenter(plan, b.box.center) - plan.ring.radius).toBeGreaterThan(20);
    }
  });

  it("runs the career clockwise from spawn in date order (a timeline you can drive)", () => {
    const starts = plan.towns.map((t) => {
      const ids = new Set(t.buildings.map((b) => b.exhibitId));
      return [...resume.career, ...resume.studies].filter((e) => ids.has(e.id)).map((e) => e.start).sort()[0]!;
    });
    expect(starts).toEqual([...starts].sort());
    const thetas = plan.towns.map((t) => t.theta);
    expect(thetas).toEqual([...thetas].sort((a, b) => a - b));
    expect(thetas[0]).toBeGreaterThan(0); // west of spawn...
    expect(thetas.at(-1)!).toBeLessThan(Math.PI * 1.25); // ...and done before the workshop's east arc
    // The latest town sits on the far side of the mountain (a reveal, not a cluster by spawn).
    expect(thetas.at(-1)!).toBeGreaterThan(Math.PI * 0.75);
  });

  it("puts the most recent town last, with the tallest buildings", () => {
    const last = plan.towns.at(-1)!;
    expect(last.buildings.map((b) => b.exhibitId)).toContain("cenareo");
    expect(last.buildings.every((b) => b.tall)).toBe(true);
  });

  it("puts the workshop on the east arc, opposite the career", () => {
    for (const b of plan.workshop) expect(thetaOf(plan, b.box.center)).toBeLessThan(0);
  });

  it("never overlaps buildings with each other, the road or the mountain", () => {
    checkNoOverlaps(plan);
  });

  it("puts every sign beside a building, facing the reading spot on the road (or at the end of its footpath)", () => {
    const roadHalf = plan.ring.width / 2;
    const pathEnds = plan.footpaths.map((f) => f.to);
    for (const e of plan.exhibits) {
      const [fx, fz] = [Math.sin(e.facing), Math.cos(e.facing)];
      const [dx, dz] = [e.approach[0] - e.position[0], e.approach[2] - e.position[2]];
      const len = Math.hypot(dx, dz);
      expect((fx * dx + fz * dz) / len, `${e.id} sign faces its reader`).toBeGreaterThan(0.9);
      expect(len).toBeLessThan(e.radius); // standing at the approach spot shows the prompt
      const backRow = pathEnds.some(([x, z]) => Math.hypot(x - e.approach[0], z - e.approach[2]) < 0.01);
      if (e.zone !== "hobby" && e.kind !== "secret" && !backRow) {
        expect(Math.abs(fromCenter(plan, e.approach) - plan.ring.radius), `${e.id} approach on the road`).toBeLessThan(roadHalf);
      }
      for (const b of plan.colliders) expect(flat(e.position, b.center), `${e.id} not inside a building`).toBeGreaterThan(1);
    }
  });

  it("stands every sign clear of its building's front (awnings used to hide the top of the board)", () => {
    for (const b of allBuildings(plan)) {
      const e = plan.exhibits.find((x) => x.id === b.exhibitId)!;
      // The sign in the building's local frame: how far in front of the road-facing face?
      const [c, sn] = [Math.cos(b.box.yaw), Math.sin(b.box.yaw)];
      const [dx, dz] = [e.position[0] - b.box.center[0], e.position[2] - b.box.center[2]];
      const localZ = dx * sn + dz * c; // inverse of three.js rotation-y
      expect(b.front * localZ - b.box.size[2] / 2, b.exhibitId).toBeGreaterThanOrEqual(SIGN_CLEARANCE - 0.01);
    }
  });

  it("keeps signs far enough apart that prompts never compete", () => {
    plan.exhibits.forEach((a, i) =>
      plan.exhibits.slice(i + 1).forEach((b) => {
        expect(flat(a.position, b.position), `${a.id} vs ${b.id}`).toBeGreaterThan(a.radius + b.radius);
      }),
    );
  });

  it("keeps hills off the road, the plaza, the trail and away from buildings and signs", () => {
    expect(plan.hills.length).toBeGreaterThan(5);
    for (const h of plan.hills) {
      expect(Math.abs(fromCenter(plan, h.center) - plan.ring.radius)).toBeGreaterThan(h.radius + plan.ring.width / 2);
      expect(flat(h.center, [0, 0, 0])).toBeGreaterThan(plan.plazaRadius + h.radius);
      for (const b of plan.colliders) expect(flat(h.center, b.center)).toBeGreaterThan(h.radius + boxRadius(b));
      for (const s of plan.exhibits) expect(flat(h.center, s.position)).toBeGreaterThan(h.radius + s.radius);
    }
  });

  it("keeps everything inside the car's reset radius", () => {
    for (const b of plan.colliders) expect(fromCenter(plan, b.center) + boxRadius(b)).toBeLessThan(plan.worldRadius);
    for (const h of plan.hills) expect(fromCenter(plan, h.center) + h.radius).toBeLessThan(plan.worldRadius);
  });

  it("scales: ten more jobs (with places) still fit, dropping places before anything overlaps", () => {
    const big = structuredClone(resume);
    big.career = [
      ...resume.career,
      ...Array.from({ length: 10 }, (_, i) => ({
        ...resume.career[0]!,
        id: `job-${i}`,
        start: `20${10 + i}-01`,
        places: resume.career[0]!.places?.map((pl) => ({ ...pl, id: `${pl.id}-${i}` })),
      })),
    ];
    const p = worldPlan(big);
    expect(p.placesDropped).toBe(true);
    checkNoOverlaps(p);
    // Course projects are never dropped: they're the only place those projects appear.
    const shown = new Set(p.exhibits.map((e) => e.id));
    for (const pr of resume.projects) expect(shown.has(exhibitOf(pr)), pr.id).toBe(true);
    const careerThetas = p.towns.flatMap((t) => t.buildings.map((b) => thetaOf(p, b.box.center)));
    expect(Math.max(...careerThetas)).toBeLessThan(Math.PI * 1.25);
  });
});
