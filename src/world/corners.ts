/**
 * Set-dressing corners (M6), pure layout: a little Philippine neighborhood round the
 * CaZa buildings, and a Teesside corner for Nathan's two years in England (Hartlepool,
 * Peterlee, Middlesbrough; places and food only). Each piece's footprint, in its own
 * frame (+Z is its front), as solid boxes [x, y, z, width, height, depth].
 */
export type DecorKind =
  | "jeepney" | "tricycle" | "parol" | "hoop" | "mango"
  | "phonebox" | "fingerpost" | "parmo" | "terrace" | "mannequin";
export type Corner = "philippines" | "teesside" | "takeaway";
export type Decor = { kind: DecorKind; corner: Corner; position: [number, number, number]; yaw: number };

type LocalBox = [number, number, number, number, number, number];
export const DECOR: Record<DecorKind, { corner: Corner; clearance: number; solid: LocalBox[] }> = {
  jeepney: { corner: "philippines", clearance: 3, solid: [[0, 1.2, 0, 2.1, 2.4, 4.8]] },
  tricycle: { corner: "philippines", clearance: 1.8, solid: [[0, 0.9, 0, 2, 1.8, 2]] },
  parol: { corner: "philippines", clearance: 1, solid: [[0, 2, 0, 0.3, 4, 0.3]] },
  hoop: { corner: "philippines", clearance: 1.5, solid: [[0, 1.75, -0.4, 0.3, 3.5, 0.3]] },
  mango: { corner: "philippines", clearance: 2.4, solid: [[0, 1.5, 0, 0.6, 3, 0.6]] },
  phonebox: { corner: "teesside", clearance: 1.1, solid: [[0, 1.3, 0, 1, 2.6, 1]] },
  fingerpost: { corner: "teesside", clearance: 1.4, solid: [[0, 1.5, 0, 0.3, 3, 0.3]] },
  /** The chicken parmo takeaway stands apart, by the burger joint: a reference to the place, away from the Teesside corner. */
  parmo: { corner: "takeaway", clearance: 2.6, solid: [[0, 1.5, 0, 3, 3, 2.6]] },
  terrace: { corner: "teesside", clearance: 7, solid: [[0, 3, 0, 12.8, 6, 6]] },
  /** From Nathan's photos: a mannequin in a pink wig on a bench, a phone and a can, a parmo box beside it. */
  mannequin: { corner: "teesside", clearance: 1.6, solid: [[0, 0.45, -0.1, 1.8, 0.9, 0.6]] },
};
/** Placed in this order (big pieces first, so they find room), each searching out from its corner's anchor. */
export const DECOR_ORDER: DecorKind[] = ["terrace", "parmo", "phonebox", "fingerpost", "mannequin", "jeepney", "mango", "tricycle", "hoop", "parol", "parol", "parol"];
