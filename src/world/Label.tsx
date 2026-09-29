import { Text } from "@react-three/drei";
import displayFont from "@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff?url";
import monoFont from "@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff?url";
import type { ComponentProps } from "react";
import { PALETTE } from "./Environment";

/**
 * World text with self-hosted fonts (drei <Text> would otherwise fetch one from a CDN).
 * Zones must be readable by label, not by color alone (D12).
 */
export function Label({ mono = false, ...props }: ComponentProps<typeof Text> & { mono?: boolean }) {
  return (
    <Text
      font={mono ? monoFont : displayFont}
      color={PALETTE.slate}
      anchorX="center"
      anchorY="middle"
      outlineWidth={0}
      {...props}
    />
  );
}
