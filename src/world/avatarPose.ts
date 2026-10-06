import type { Quaternion, Vector3 } from "three";

/**
 * A pose someone asks of the avatar (a lift at the gym, a hang on the wall, a vault): where its
 * body is, and where its hands and feet go. Whoever poses the avatar fills one in each frame
 * and puts it in `bodies.pose`; world/Avatar eases into it, reaches the limbs to their targets
 * after the animation has played, and eases back out when it's cleared. All in world space.
 */
export type AvatarPose = {
  /** The avatar's origin (its feet when standing upright) and its orientation (front is +Z, up is +Y when standing). */
  origin: Vector3;
  quaternion: Quaternion;
  /** How strongly the hands and feet reach their targets (0 to 1, default 1): a hand lands on a ledge gradually. */
  reachWeight?: number;
  /** Stretches both arms along their length (default 1): the climber's reach, for holds spaced for longer arms than this avatar's. */
  armLength?: number;
  /** The same for the legs (default 1). */
  legLength?: number;
  /** How much bigger than usual the avatar is drawn (the climber is larger, to reach holds spaced for a taller body); default 1. */
  scale?: number;
  /** The pelvis's world position, when it should be somewhere other than the animation puts it (a squat, a hang). */
  pelvis?: Vector3;
  /** The base animation (a frozen frame holds a pose); the default is the idle, frozen. */
  clip?: { name: string; timeScale: number; once?: boolean; /** Jumps the clip to this time (s) each frame it is given: scrubbing, or driving a clip by hand. */ time?: number };
  /** Where the palms go, and the soles (the ground contact; the ankle sits a little above). */
  hands?: { left?: Vector3; right?: Vector3 };
  feet?: { left?: Vector3; right?: Vector3 };
  /** Which way each elbow and knee bends (world directions); by default elbows down and back, knees forward, from the body's own frame. */
  poles?: { handLeft?: Vector3; handRight?: Vector3; footLeft?: Vector3; footRight?: Vector3 };
  /** Bends the spine forward (radians, positive toward the avatar's front); shared between its three spine bones. */
  lean?: number;
  /** Where the camera looks, when it should look somewhere other than at the walker (a pose far from its body). */
  focus?: Vector3;
  /** Holds the walker's body still while posed (a lift, a hang): input is ignored until the pose is cleared. */
  lock?: boolean;
};
