import Svg, { Circle, Path } from "react-native-svg";
/** The mark: a parent's arc sheltering a smaller one, with a child's point of light beneath. */
export const Mark = ({ size = 56, arc = "#FFFFFF", inner = "#D8EDE4", dot = "#F5C78E", tile = "#315C53" as string | null }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel="ParentOS">
    {tile ? <Path d="M20 0h24a20 20 0 0 1 20 20v24a20 20 0 0 1-20 20H20A20 20 0 0 1 0 44V20A20 20 0 0 1 20 0Z" fill={tile} /> : null}
    <Path d="M13 43V33a19 19 0 0 1 38 0v10" fill="none" stroke={arc} strokeWidth={6.5} strokeLinecap="round" />
    <Path d="M23.5 43v-9a8.5 8.5 0 0 1 17 0v9" fill="none" stroke={inner} strokeWidth={5.5} strokeLinecap="round" />
    <Circle cx={32} cy={44.5} r={4} fill={dot} />
  </Svg>
);
