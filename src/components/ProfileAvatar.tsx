import React, { memo, useState } from "react";
import { StyleProp, View, ViewStyle } from "react-native";
import { Image } from "expo-image";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from "react-native-svg";
import { AvatarId, presetOf } from "@/lib/avatars";

const BACKGROUNDS: Record<AvatarId, [string, string]> = {
  dragon: ["#ff512f", "#7a0b1e"],
  hero: ["#38bdf8", "#1e3a8a"],
  ninja: ["#f43f5e", "#3b0764"],
  astronaut: ["#4338ca", "#0b1030"],
  wizard: ["#a855f7", "#312e81"],
  pirate: ["#2dd4bf", "#134e4a"],
  robot: ["#fbbf24", "#b45309"],
  alien: ["#1e293b", "#0f766e"],
  knight: ["#94a3b8", "#1e293b"],
  vampire: ["#b91c1c", "#1c0509"],
  detective: ["#d6a56b", "#5b3a1a"],
  cowboy: ["#fdba74", "#c2410c"],
  queen: ["#f9a8d4", "#9d174d"],
  zombie: ["#a3e635", "#365314"],
  spy: ["#64748b", "#020617"],
  ghost: ["#818cf8", "#1e1b4b"],
};

const Eyes = ({ y = 50, dx = 11, r = 4, color = "#1b1b1f" }) => (
  <G>
    <Circle cx={50 - dx} cy={y} r={r} fill={color} />
    <Circle cx={50 + dx} cy={y} r={r} fill={color} />
    <Circle cx={51.3 - dx} cy={y - 1.3} r={r * 0.34} fill="#fff" />
    <Circle cx={51.3 + dx} cy={y - 1.3} r={r * 0.34} fill="#fff" />
  </G>
);

const Smile = ({ y = 62, w = 9, color = "#7a3b22" }) => (
  <Path
    d={`M${50 - w} ${y} Q50 ${y + 8} ${50 + w} ${y}`}
    stroke={color}
    strokeWidth={2.6}
    strokeLinecap="round"
    fill="none"
  />
);

const Shoulders = ({ color }: { color: string }) => (
  <Path d="M12 104 C14 82 32 76 50 76 C68 76 86 82 88 104 Z" fill={color} />
);

const Face = ({ color = "#f2c19a" }) => (
  <G>
    <Rect x={42} y={66} width={16} height={16} rx={6} fill={color} />
    <Ellipse cx={50} cy={50} rx={23} ry={25} fill={color} />
  </G>
);

const ART: Record<AvatarId, React.ReactNode> = {
  dragon: (
    <G>
      <Path d="M27 34 L17 9 L41 26 Z M73 34 L83 9 L59 26 Z" fill="#fde68a" />
      <Path d="M22 58 L8 48 L21 44 Z M78 58 L92 48 L79 44 Z" fill="#15803d" />
      <Path d="M50 22 C70 22 80 36 78 52 C77 64 70 70 68 80 C65 92 35 92 32 80 C30 70 23 64 22 52 C20 36 30 22 50 22 Z" fill="#22c55e" />
      <Path d="M50 16 L56 30 L44 30 Z" fill="#fde68a" />
      <Ellipse cx={50} cy={74} rx={19} ry={13} fill="#86efac" />
      <Path d="M30 41 L45 48 M70 41 L55 48" stroke="#14532d" strokeWidth={4} strokeLinecap="round" />
      <Ellipse cx={38} cy={52} rx={6} ry={7} fill="#fef08a" />
      <Ellipse cx={62} cy={52} rx={6} ry={7} fill="#fef08a" />
      <Ellipse cx={38.5} cy={52} rx={1.9} ry={5.6} fill="#111" />
      <Ellipse cx={61.5} cy={52} rx={1.9} ry={5.6} fill="#111" />
      <Circle cx={43} cy={69} r={2.2} fill="#14532d" />
      <Circle cx={57} cy={69} r={2.2} fill="#14532d" />
      <Path d="M36 78 Q50 86 64 78" stroke="#14532d" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Path d="M40 80 L43 86 L45.5 81.5 Z M60 80 L57 86 L54.5 81.5 Z" fill="#fff" />
    </G>
  ),
  hero: (
    <G>
      <Path d="M14 104 L24 74 L76 74 L86 104 Z" fill="#dc2626" />
      <Shoulders color="#1d4ed8" />
      <Path d="M50 82 L61 89 L50 101 L39 89 Z" fill="#facc15" />
      <Face />
      <Path d="M26 48 C24 24 38 18 52 20 C70 20 77 32 74 48 C70 38 62 36 54 34 C46 38 32 36 26 48 Z" fill="#2b1a12" />
      <Path d="M50 22 C58 24 58 32 52 34 C56 28 50 26 50 22 Z" fill="#4a2d1e" />
      <Path d="M26 45 C34 41 44 43 50 47 C56 43 66 41 74 45 C74 56 66 59 59 58 C54 57 52 54 50 54 C48 54 46 57 41 58 C34 59 26 56 26 45 Z" fill="#dc2626" />
      <Ellipse cx={39} cy={50.5} rx={5} ry={3.6} fill="#fff" />
      <Ellipse cx={61} cy={50.5} rx={5} ry={3.6} fill="#fff" />
      <Smile y={64} />
    </G>
  ),
  ninja: (
    <G>
      <Path d="M70 34 L94 24 L88 36 L96 44 L72 42 Z" fill="#ef4444" />
      <Shoulders color="#0f172a" />
      <Ellipse cx={50} cy={49} rx={27} ry={30} fill="#1e293b" />
      <Path d="M27 46 C34 40 66 40 73 46 C73 57 66 60 50 60 C34 60 27 57 27 46 Z" fill="#f2c19a" />
      <Path d="M24 33 C34 27 66 27 76 33 L77 41 C66 35 34 35 23 41 Z" fill="#ef4444" />
      <Rect x={41} y={29.5} width={18} height={7} rx={2} fill="#cbd5e1" />
      <Path d="M33 45 L44 48 M67 45 L56 48" stroke="#111827" strokeWidth={3} strokeLinecap="round" />
      <Eyes y={52} dx={11} r={3.6} />
    </G>
  ),
  astronaut: (
    <G>
      <Circle cx={18} cy={20} r={1.6} fill="#fff" />
      <Circle cx={84} cy={30} r={1.3} fill="#fff" />
      <Circle cx={76} cy={13} r={1.8} fill="#fde68a" />
      <Shoulders color="#e2e8f0" />
      <Rect x={37} y={84} width={26} height={11} rx={3} fill="#94a3b8" />
      <Circle cx={44} cy={89.5} r={2.4} fill="#ef4444" />
      <Circle cx={52} cy={89.5} r={2.4} fill="#22c55e" />
      <Rect x={16} y={42} width={9} height={18} rx={4} fill="#94a3b8" />
      <Rect x={75} y={42} width={9} height={18} rx={4} fill="#94a3b8" />
      <Circle cx={50} cy={49} r={30} fill="#f8fafc" />
      <Rect x={27} y={33} width={46} height={34} rx={16} fill="#0f172a" />
      <Path d="M34 40 C40 35 52 35 56 37 C46 39 38 44 35 52 C32 48 32 43 34 40 Z" fill="#7dd3fc" opacity={0.8} />
      <Eyes y={52} dx={9} r={3.4} color="#e0f2fe" />
      <Smile y={58} w={5} color="#e0f2fe" />
    </G>
  ),
  wizard: (
    <G>
      <Shoulders color="#4c1d95" />
      <Face color="#f6d3b3" />
      <Path d="M28 56 C28 88 42 99 50 101 C58 99 72 88 72 56 C66 66 58 62 50 62 C42 62 34 66 28 56 Z" fill="#f1f5f9" />
      <Path d="M39 63 C44 59 48 61 50 63 C52 61 56 59 61 63 C57 68 53 67 50 65 C47 67 43 68 39 63 Z" fill="#cbd5e1" />
      <Path d="M18 40 C34 31 66 31 82 40 C66 46 34 46 18 40 Z" fill="#5b21b6" />
      <Path d="M29 37 L57 2 L71 37 C58 41 42 41 29 37 Z" fill="#7c3aed" />
      <Path d="M50 17 L52 22 L57 22.5 L53 26 L54.5 31 L50 28 L45.5 31 L47 26 L43 22.5 L48 22 Z" fill="#fde047" />
      <Eyes y={51} dx={10} r={3.6} />
    </G>
  ),
  pirate: (
    <G>
      <Shoulders color="#7f1d1d" />
      <Path d="M42 78 L50 92 L58 78 Z" fill="#fff" />
      <Face color="#e0a67c" />
      <Path d="M30 60 C32 78 44 80 50 80 C56 80 68 78 70 60 C64 66 58 63 50 63 C42 63 36 66 30 60 Z" fill="#1f130d" />
      <Path d="M12 38 C20 14 38 12 50 12 C62 12 80 14 88 38 C70 30 30 30 12 38 Z" fill="#111827" />
      <Circle cx={50} cy={21} r={5} fill="#fff" />
      <Circle cx={48} cy={20.5} r={1.2} fill="#111" />
      <Circle cx={52} cy={20.5} r={1.2} fill="#111" />
      <Path d="M43 28 L57 24 M43 24 L57 28" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" />
      <Path d="M28 38 L72 52" stroke="#111" strokeWidth={2.4} />
      <Ellipse cx={61} cy={49} rx={7.5} ry={7} fill="#111" />
      <Circle cx={39} cy={50} r={3.8} fill="#111" />
      <Circle cx={40.2} cy={48.8} r={1.3} fill="#fff" />
      <Path d="M43 69 Q50 74 57 69" stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <Circle cx={26} cy={60} r={3} stroke="#facc15" strokeWidth={1.8} fill="none" />
    </G>
  ),
  robot: (
    <G>
      <Rect x={48} y={9} width={4} height={14} fill="#475569" />
      <Circle cx={50} cy={9} r={5} fill="#ef4444" />
      <Shoulders color="#64748b" />
      <Circle cx={50} cy={90} r={6} fill="#22d3ee" />
      <Rect x={15} y={40} width={9} height={18} rx={3} fill="#475569" />
      <Rect x={76} y={40} width={9} height={18} rx={3} fill="#475569" />
      <Rect x={22} y={22} width={56} height={52} rx={13} fill="#cbd5e1" />
      <Rect x={28} y={34} width={44} height={20} rx={10} fill="#0f172a" />
      <Circle cx={40} cy={44} r={5.5} fill="#22d3ee" />
      <Circle cx={60} cy={44} r={5.5} fill="#22d3ee" />
      <Circle cx={41.5} cy={42.5} r={1.8} fill="#fff" />
      <Circle cx={61.5} cy={42.5} r={1.8} fill="#fff" />
      <Rect x={36} y={60} width={28} height={7} rx={2} fill="#475569" />
      <Path d="M43 60 V67 M50 60 V67 M57 60 V67" stroke="#cbd5e1" strokeWidth={1.8} />
    </G>
  ),
  alien: (
    <G>
      <Shoulders color="#334155" />
      <Path d="M50 14 C74 14 84 32 79 50 C75 66 60 82 50 82 C40 82 25 66 21 50 C16 32 26 14 50 14 Z" fill="#4ade80" />
      <Ellipse cx={42} cy={24} rx={10} ry={5} fill="#bbf7d0" opacity={0.6} />
      <Ellipse cx={36} cy={49} rx={11} ry={7.5} fill="#0b1220" transform="rotate(28 36 49)" />
      <Ellipse cx={64} cy={49} rx={11} ry={7.5} fill="#0b1220" transform="rotate(-28 64 49)" />
      <Circle cx={39} cy={46} r={2.4} fill="#fff" />
      <Circle cx={67} cy={46} r={2.4} fill="#fff" />
      <Smile y={69} w={6} color="#14532d" />
    </G>
  ),
  knight: (
    <G>
      <Path d="M46 20 C40 4 60 0 72 10 C64 10 58 14 55 22 Z" fill="#ef4444" />
      <Shoulders color="#64748b" />
      <Path d="M24 48 C24 28 36 18 50 18 C64 18 76 28 76 48 L74 74 C64 82 36 82 26 74 Z" fill="#cbd5e1" />
      <Path d="M50 18 C64 18 76 28 76 48 L74 74 C67 80 58 81 50 81 Z" fill="#94a3b8" />
      <Path d="M28 46 L72 46 L70 55 L54 55 L50 60 L46 55 L30 55 Z" fill="#0f172a" />
      <Circle cx={40} cy={50.5} r={2.2} fill="#fde047" />
      <Circle cx={60} cy={50.5} r={2.2} fill="#fde047" />
      <Path d="M39 65 V74 M46 66 V76 M54 66 V76 M61 65 V74" stroke="#334155" strokeWidth={2.4} strokeLinecap="round" />
      <Rect x={48} y={20} width={4} height={25} rx={2} fill="#facc15" />
    </G>
  ),
  vampire: (
    <G>
      <Path d="M8 104 L18 60 L42 80 L58 80 L82 60 L92 104 Z" fill="#111" />
      <Path d="M22 68 L42 82 L36 98 Z M78 68 L58 82 L64 98 Z" fill="#dc2626" />
      <Path d="M42 82 L58 82 L50 98 Z" fill="#fff" />
      <Face color="#e7e5ee" />
      <Path d="M26 50 C22 26 36 18 50 18 C64 18 78 26 74 50 C72 40 66 34 60 32 L50 43 L40 32 C34 34 28 40 26 50 Z" fill="#111" />
      <Path d="M32 45 L44 48 M68 45 L56 48" stroke="#111" strokeWidth={2.6} strokeLinecap="round" />
      <Eyes y={52} dx={11} r={3.6} color="#b91c1c" />
      <Path d="M40 64 Q50 69 60 64" stroke="#7f1d1d" strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <Path d="M42.5 65 L45 71 L47 66.4 Z M57.5 65 L55 71 L53 66.4 Z" fill="#fff" />
    </G>
  ),
  detective: (
    <G>
      <Shoulders color="#92673a" />
      <Path d="M36 78 L50 92 L64 78 L72 84 L52 104 L48 104 L28 84 Z" fill="#6b4423" />
      <Face />
      <Path d="M36 63 C42 57 47 60 50 62 C53 60 58 57 64 63 C58 69 53 66 50 65 C47 66 42 69 36 63 Z" fill="#4a2d1e" />
      <Path d="M12 39 C30 31 70 31 88 39 C72 46 28 46 12 39 Z" fill="#6b4423" />
      <Path d="M27 36 C27 16 38 14 50 17 C62 14 73 16 73 36 C60 40 40 40 27 36 Z" fill="#92673a" />
      <Path d="M27 31 C40 35 60 35 73 31 L73 36 C60 40 40 40 27 36 Z" fill="#2b1a12" />
      <Eyes y={51} dx={11} r={3.5} />
      <Circle cx={61} cy={51} r={9.5} stroke="#facc15" strokeWidth={2.6} fill="#ffffff44" />
      <Path d="M68 58 L79 72" stroke="#facc15" strokeWidth={3.4} strokeLinecap="round" />
    </G>
  ),
  cowboy: (
    <G>
      <Shoulders color="#1d4ed8" />
      <Face color="#eab38c" />
      <Path d="M27 70 C38 77 62 77 73 70 L66 84 L50 95 L34 84 Z" fill="#dc2626" />
      <Circle cx={42} cy={80} r={1.6} fill="#fff" />
      <Circle cx={52} cy={84} r={1.6} fill="#fff" />
      <Circle cx={60} cy={79} r={1.6} fill="#fff" />
      <Path d="M6 32 C14 42 30 38 50 38 C70 38 86 42 94 32 C92 46 74 46 50 46 C26 46 8 46 6 32 Z" fill="#78350f" />
      <Path d="M28 38 C26 14 36 10 42 14 C46 17 54 17 58 14 C64 10 74 14 72 38 C58 41 42 41 28 38 Z" fill="#92400e" />
      <Path d="M28 33 C42 37 58 37 72 33 L72 38 C58 41 42 41 28 38 Z" fill="#fbbf24" />
      <Eyes y={53} dx={11} r={3.5} />
      <Smile y={62} />
    </G>
  ),
  queen: (
    <G>
      <Path d="M20 86 C16 40 28 22 50 22 C72 22 84 40 80 86 Z" fill="#7c2d12" />
      <Shoulders color="#be185d" />
      <Face color="#f8d2b8" />
      <Path d="M26 50 C26 30 40 27 50 32 C60 27 74 30 74 50 C68 38 58 38 50 36 C42 38 32 38 26 50 Z" fill="#9a3412" />
      <Path d="M28 30 L25 9 L38 19 L50 4 L62 19 L75 9 L72 30 C58 25 42 25 28 30 Z" fill="#facc15" />
      <Circle cx={50} cy={20} r={3.4} fill="#e11d48" />
      <Circle cx={36} cy={23} r={2.3} fill="#38bdf8" />
      <Circle cx={64} cy={23} r={2.3} fill="#38bdf8" />
      <Eyes y={51} dx={10.5} r={3.8} />
      <Path d="M33 47 L30 44 M67 47 L70 44" stroke="#1b1b1f" strokeWidth={1.8} strokeLinecap="round" />
      <Circle cx={33} cy={59} r={3.4} fill="#fb7185" opacity={0.55} />
      <Circle cx={67} cy={59} r={3.4} fill="#fb7185" opacity={0.55} />
      <Path d="M43 62 Q50 71 57 62 Q50 64.5 43 62 Z" fill="#be123c" />
      <Path d="M36 81 Q50 92 64 81" stroke="#fde68a" strokeWidth={3} fill="none" />
    </G>
  ),
  zombie: (
    <G>
      <Shoulders color="#57534e" />
      <Path d="M30 82 L36 92 L42 84 L48 94 L54 84 L62 92 L68 82 Z" fill="#78716c" />
      <Face color="#a8c686" />
      <Path d="M26 44 C24 24 38 17 50 19 C64 17 76 26 74 44 L68 36 L62 42 L56 33 L49 41 L42 33 L36 42 L31 37 Z" fill="#3f3f46" />
      <Circle cx={39} cy={51} r={7} fill="#fef9c3" />
      <Circle cx={61} cy={51} r={5} fill="#fef9c3" />
      <Circle cx={40} cy={52} r={2.2} fill="#111" />
      <Circle cx={60} cy={50} r={1.7} fill="#111" />
      <Path d="M38 65 H62" stroke="#365314" strokeWidth={2.8} strokeLinecap="round" />
      <Path d="M42 62 V68 M48 62 V68 M54 62 V68 M59 62 V68" stroke="#365314" strokeWidth={1.8} />
      <Path d="M57 35 L67 41 M60 41 L64 35" stroke="#7f1d1d" strokeWidth={1.9} strokeLinecap="round" />
    </G>
  ),
  spy: (
    <G>
      <Shoulders color="#0b0b10" />
      <Path d="M38 77 L50 96 L62 77 Z" fill="#fff" />
      <Path d="M42 82 L50 86 L42 90 Z M58 82 L50 86 L58 90 Z" fill="#dc2626" />
      <Face color="#d99c74" />
      <Path d="M27 46 C24 25 38 18 52 19 C68 19 77 30 73 46 C71 38 68 35 62 33 C50 37 36 33 31 38 Z" fill="#18181b" />
      <Path d="M27 46 L73 46 L71 55 C68 60 58 60 54 52 L46 52 C42 60 32 60 29 55 Z" fill="#050507" />
      <Path d="M33 48 L41 48 L36 56 Z M58 48 L66 48 L61 56 Z" fill="#64748b" opacity={0.7} />
      <Path d="M43 66 Q52 70 59 64" stroke="#5b2c16" strokeWidth={2.6} fill="none" strokeLinecap="round" />
    </G>
  ),
  ghost: (
    <G>
      <Circle cx={80} cy={22} r={9} fill="#fef3c7" />
      <Circle cx={76} cy={20} r={8} fill="#6d74d8" />
      <Path d="M22 92 L22 50 C22 28 34 16 50 16 C66 16 78 28 78 50 L78 92 L69 83 L60 92 L50 83 L40 92 L31 83 Z" fill="#f8fafc" />
      <Path d="M64 22 C74 30 78 38 78 50 L78 92 L69 83 L66 86 C72 60 72 38 64 22 Z" fill="#cbd5f5" />
      <Ellipse cx={40} cy={46} rx={5.5} ry={7.5} fill="#1e1b4b" />
      <Ellipse cx={60} cy={46} rx={5.5} ry={7.5} fill="#1e1b4b" />
      <Circle cx={41.8} cy={43} r={2} fill="#fff" />
      <Circle cx={61.8} cy={43} r={2} fill="#fff" />
      <Ellipse cx={50} cy={62} rx={5} ry={6.5} fill="#1e1b4b" />
      <Circle cx={31} cy={56} r={3.6} fill="#fda4af" opacity={0.7} />
      <Circle cx={69} cy={56} r={3.6} fill="#fda4af" opacity={0.7} />
    </G>
  ),
};

type Props = {
  /** "preset:<id>", or the URI of a photo. */
  uri?: string | null;
  size: number;
  style?: StyleProp<ViewStyle>;
};

/** A profile's picture: one of the app's movie characters, or a photo. */
function ProfileAvatar({ uri, size, style }: Props) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const preset = presetOf(uri) ?? (failedUri === uri ? "dragon" : null);
  return (
    <View
      style={[
        { width: size, height: size, borderRadius: size / 2, overflow: "hidden" },
        style,
      ]}
    >
      {preset ? (
        <Svg width="100%" height="100%" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id={`bg-${preset}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={BACKGROUNDS[preset][0]} />
              <Stop offset="1" stopColor={BACKGROUNDS[preset][1]} />
            </LinearGradient>
          </Defs>
          <Rect width={100} height={100} fill={`url(#bg-${preset})`} />
          {ART[preset]}
        </Svg>
      ) : (
        <Image
          source={{ uri: uri! }}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          onError={() => setFailedUri(uri!)}
        />
      )}
    </View>
  );
}

export default memo(ProfileAvatar);
